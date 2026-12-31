const { app, BrowserWindow, ipcMain, Menu, net, session, shell, systemPreferences, powerMonitor, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');
const crypto = require('crypto');
const { listenForCode } = require('./browser-pairing');
const { changeConfig, isSettingUp, readConfig } = require('./config');
const { whyNot } = require('./internet');
const { parseAppUrl, trustedOrigins, isTrustedUrl, pauses } = require('./policy');
const { stopProgram, tryPort, untilTrue } = require('./program');
const { renderSetupPage } = require('./setup-page');

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

const DEFAULT_PRODUCTION_URL = 'https://quickpic-olive.vercel.app';
const DATA = app.getPath('userData');

/**
 * Somebody is setting up this photobox: the first start after installing, until it is paired and ready. The screen
 * isn't locked yet, so the browser and the computer's own settings can come to the front.
 */
let settingUp = isSettingUp(DATA);

// The booth's page asks for the hardware daemon at port 8000 of this computer. Other programs like that port too, so
// the installed app has its daemon listen where hardly anybody does, and takes the page's questions there.
const PAGE_PORT = 8000;
const DAEMON_PORT = app.isPackaged ? readConfig(DATA).daemonPort || 47813 : PAGE_PORT;
if (DAEMON_PORT !== PAGE_PORT) {
  const given = app.commandLine.getSwitchValue('host-resolver-rules');
  const ours = ['localhost', '127.0.0.1'].map((host) => `MAP ${host}:${PAGE_PORT} 127.0.0.1:${DAEMON_PORT}`);
  app.commandLine.appendSwitch('host-resolver-rules', [given, ...ours].filter(Boolean).join(', '));
}

let mainWindow = null;
let daemonProcess = null;
let quitting = false;
// Pages the window may show and trust; set when the booth loads.
let currentOrigins = trustedOrigins(null, app.isPackaged);
// Proves to the hardware daemon that a request comes from this app, not a web page. Never reaches the page.
const DAEMON_TOKEN = crypto.randomBytes(24).toString('hex');
let setupPageShown = false;

// Updates come from the newest published GitHub release (drafts and
// pre-releases are skipped). They download in the background; the booth
// installs one only between sessions (installUpdate from the page).
let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (err) {
  console.warn('[Electron] electron-updater not available:', err.message);
}
let updateState = { status: 'none', version: app.getVersion() };
const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000;

function updaterBlocked() {
  if (!app.isPackaged || !autoUpdater) return 'Not an installed build';
  if (process.env.PORTABLE_EXECUTABLE_DIR) return 'Portable build';
  if (process.platform !== 'darwin' && process.platform !== 'win32') return 'Unsupported system';
  return null;
}

function setUpdate(next) {
  updateState = next;
  mainWindow?.webContents.send('update-status', updateState);
}

function setupUpdater() {
  if (updaterBlocked()) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on('update-available', (info) => setUpdate({ status: 'available', version: info.version }));
  autoUpdater.on('update-not-available', () => setUpdate({ status: 'none', version: app.getVersion() }));
  autoUpdater.on('download-progress', (p) => setUpdate({ status: 'downloading', version: updateState.version, progress: p.percent }));
  autoUpdater.on('update-downloaded', (info) => setUpdate({ status: 'ready', version: info.version }));
  autoUpdater.on('error', (err) => {
    console.warn('[Electron] Update error:', err?.message);
    setUpdate({ status: 'error', message: err?.message });
  });
  checkForUpdates();
  setInterval(checkForUpdates, UPDATE_EVERY_MS);
}

async function checkForUpdates() {
  const blocked = updaterBlocked();
  if (blocked) return app.isPackaged ? { status: 'error', message: blocked } : { status: 'none', version: app.getVersion() };
  // A download in progress or waiting to install is the answer already.
  if (updateState.status === 'available' || updateState.status === 'downloading' || updateState.status === 'ready') return updateState;
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    setUpdate({ status: 'error', message: err?.message });
  }
  return updateState;
}

// Catch unexpected exceptions to prevent crash/force-close
process.on('uncaughtException', (err) => {
  console.error('[Electron] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Electron] Unhandled Rejection:', reason);
});

const getSavedAppUrl = () => parseAppUrl(readConfig(DATA).appUrl);

function saveAppUrl(url) {
  const appUrl = parseAppUrl(url);
  return appUrl && changeConfig(DATA, { appUrl }) ? appUrl : null;
}

// Release macOS PTP lock if running
function releaseApplePTPLock() {
  if (process.platform === 'darwin') {
    try {
      execSync('killall PTPCamera', { stdio: 'ignore' });
      console.log('[Electron] Released macOS PTPCamera process');
    } catch {
      // Ignored if PTPCamera wasn't running
    }
  }
}

// Camera access: macOS requires the app itself to be granted camera access (TCC)
// before Chromium's getUserMedia() can see any webcam.
async function ensureMacCameraAccess() {
  if (process.platform !== 'darwin') return 'granted';
  try {
    const status = systemPreferences.getMediaAccessStatus('camera');
    if (status === 'granted') return status;
    if (status === 'not-determined') {
      const granted = await systemPreferences.askForMediaAccess('camera');
      return granted ? 'granted' : 'denied';
    }
    console.warn(`[Electron] Camera access is "${status}". Enable QuickPic in System Settings > Privacy & Security > Camera.`);
    return status;
  } catch (err) {
    console.warn('[Electron] Camera access check failed:', err.message);
    return 'unknown';
  }
}

// Kiosk: auto-grant camera/media permissions so getUserMedia never stalls on a hidden prompt
function setupMediaPermissions() {
  // 'persistent-storage': photos that still wait to be uploaded are never cleared to make room.
  const allowed = new Set(['media', 'mediaKeySystem', 'fullscreen', 'clipboard-sanitized-write', 'persistent-storage']);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(allowed.has(permission) && isTrustedUrl(wc.getURL(), currentOrigins));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) => allowed.has(permission) && (!wc || isTrustedUrl(wc.getURL(), currentOrigins)));
  // Expose all cameras (incl. labels) to enumerateDevices()
  session.defaultSession.setDevicePermissionHandler(() => true);
}

// Check if a local HTTP endpoint is running
function checkUrlRunning(url, timeoutMs = 800) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const client = parsed.protocol === 'https:' ? require('https') : require('http');
      const req = client.get(url, { timeout: timeoutMs }, (res) => {
        resolve(res.statusCode >= 200 && res.statusCode < 400);
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

// Is anything listening on host:port? (fast, no HTTP)
function isPortOpen(port, host = 'localhost', timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = require('net').connect({ port, host });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

// In development the Next.js dev server compiles the first page on demand, which can take
// far longer than a quick health check. When something is listening on port 3000, keep
// waiting for it to answer instead of falling back to the production site.
async function waitForLocalDevServer(url, totalMs = 90000) {
  const port = Number(new URL(url).port) || 80;
  if (!(await isPortOpen(port))) return false;
  const deadline = Date.now() + totalMs;
  while (Date.now() < deadline) {
    if (await checkUrlRunning(url, 15000)) return true;
    if (!(await isPortOpen(port))) return false; // dev server went away
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function daemonEnv() {
  return {
    ...process.env,
    PYTHONUNBUFFERED: '1',
    QUICKPIC_PORT: String(DAEMON_PORT),
    QUICKPIC_DAEMON_TOKEN: DAEMON_TOKEN,
    QUICKPIC_ALLOWED_ORIGINS: [...currentOrigins].join(','),
    // The daemon ends itself once this app is gone.
    QUICKPIC_APP_PID: String(process.pid),
  };
}

// The daemon takes requests carrying the token; the page itself never sees it.
function setupDaemonAuth() {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['http://localhost:8000/*', 'http://127.0.0.1:8000/*'] },
    (details, callback) => callback({ requestHeaders: { ...details.requestHeaders, 'X-QuickPic-Token': DAEMON_TOKEN } })
  );
}

/** The status a daemon already on the port answers our token with, or 0 without one. */
function askDaemon() {
  return new Promise((resolve) => {
    const req = require('http').get(`http://127.0.0.1:${DAEMON_PORT}/`, { timeout: 1000, headers: { 'X-QuickPic-Token': DAEMON_TOKEN } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', () => resolve(0));
    req.on('timeout', () => req.destroy());
  });
}

const daemonAnswers = async () => {
  const status = await askDaemon();
  return status >= 200 && status < 400;
};

const daemonPause = pauses();
/** Set while a daemon that stopped waits to be started again. */
let daemonTimer = null;
/** The computer doesn't let the daemon run, or it isn't there: an antivirus program may have taken it away. */
let daemonBlocked = false;

/** Ends a daemon this app has no hold of, such as one left by an app that was killed. Asked politely, it closes the camera first. */
async function endStrayDaemon() {
  for (const command of process.platform === 'win32' ? ['taskkill /F /IM quickpic-daemon.exe'] : ['pkill -x quickpic-daemon', 'pkill -9 -x quickpic-daemon']) {
    try {
      execSync(command, { stdio: 'ignore' });
    } catch {
      return; // It is run by hand, or gone already.
    }
    await new Promise((r) => setTimeout(r, 1500));
    if (!(await isPortOpen(DAEMON_PORT, '127.0.0.1'))) return;
  }
}

/** Takes another port when some program has the daemon's, or Windows keeps it. True when the app starts again for that. */
async function movePort() {
  if (!app.isPackaged || (await tryPort(DAEMON_PORT))) return false;
  const status = await askDaemon();
  if (status === 401 || (status >= 200 && status < 400)) return false; // It is a daemon of ours.
  const daemonPort = await tryPort(0);
  console.warn(`[Electron] Port ${DAEMON_PORT} is taken. Going on with ${daemonPort}`);
  if (!daemonPort || !changeConfig(DATA, { daemonPort })) return false;
  allowQuit = true;
  app.relaunch();
  app.quit();
  return true;
}

// Start companion hardware daemon (non-blocking, crash-guarded)
async function startHardwareDaemon() {
  try {
    clearTimeout(daemonTimer);
    releaseApplePTPLock();
    const status = await askDaemon();
    if (status >= 200 && status < 400) {
      console.log('[Electron] Hardware daemon already running');
      return;
    }
    if (status === 401) {
      // Left by an app that was killed. It wants that app's token and would refuse every print and photo.
      console.warn('[Electron] Stopping an old hardware daemon');
      await endStrayDaemon();
    }

    // The packaged app carries the daemon as a standalone program built by hardware-daemon/build-daemon.sh
    // or .ps1 (Python and the camera drivers included), so the kiosk needs nothing else installed, and its
    // source stays out. In development that source runs with the machine's own Python.
    const windows = process.platform === 'win32';
    const file = app.isPackaged
      ? path.join(process.resourcesPath, 'hardware-daemon-bin', windows ? 'quickpic-daemon.exe' : 'quickpic-daemon')
      : path.join(__dirname, '../hardware-daemon/app.py');
    daemonBlocked = !fs.existsSync(file);
    if (daemonBlocked) return console.warn('[Electron] No hardware daemon at:', file);
    console.log('[Electron] Starting the hardware daemon:', file);
    const options = { cwd: path.dirname(file), stdio: 'pipe', env: daemonEnv() };
    daemonProcess = app.isPackaged ? spawn(file, [], options) : spawn(windows ? 'python' : 'python3', [file], { ...options, shell: windows });

    daemonProcess.stdout?.on('data', (data) => {
      console.log(`[Daemon STDOUT]: ${data}`);
    });

    daemonProcess.stderr?.on('data', (data) => {
      console.error(`[Daemon STDERR]: ${data}`);
    });

    daemonProcess.on('error', (err) => {
      // While developing, there may be no Python on this computer.
      console.warn('[Electron] The hardware daemon did not start:', err.message);
      daemonBlocked = true;
    });

    // A fault in a camera or printer driver can end the daemon. The booth needs it back without anyone near.
    daemonProcess.on('exit', (code) => {
      daemonProcess = null;
      if (quitting) return;
      const pause = daemonPause();
      console.warn(`[Electron] Hardware daemon stopped (${code}). Starting it again in ${pause / 1000} s`);
      daemonTimer = setTimeout(startHardwareDaemon, pause);
    });
  } catch (err) {
    console.warn('[Electron] Hardware daemon initialization skipped:', err.message);
  }
}

async function restartDaemon() {
  console.log('[Electron] Starting the hardware daemon again');
  clearTimeout(daemonTimer);
  const old = daemonProcess;
  daemonProcess = null;
  if (old) {
    old.removeAllListeners('exit');
    await stopProgram(old);
  }
  // Something else on the port that doesn't answer would keep the new one out.
  if (await isPortOpen(DAEMON_PORT, '127.0.0.1')) await endStrayDaemon();
  if (await movePort()) return false;
  await startHardwareDaemon();
  return untilTrue(daemonAnswers, 15_000);
}

let restarting = null;
/** For the booth's Troubleshoot: a daemon that hangs is still running, so nothing else starts it again. True once it answers. */
const restartHardwareService = () => (restarting ??= restartDaemon().finally(() => (restarting = null)));

// The kiosk lives at /booth; a bare origin (dev server or saved URL) opens it there.
function boothUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.pathname === '/' || parsed.pathname === '') parsed.pathname = '/booth';
    return parsed.toString();
  } catch {
    return url;
  }
}

/** How long the website may take to answer. */
const ANSWER_MS = 30_000;
/** Set while the website still has to answer. */
let waiting = null;
/** A script or style of the page that is loading didn't arrive. */
let fileMissing = false;
const pagePause = pauses();

function stopWaiting() {
  clearTimeout(waiting);
  waiting = null;
}

/** This app's own page, for when the website doesn't come: it finds out why, says what to do, and goes on by itself. */
function showSetup({ address = false } = {}) {
  stopWaiting();
  if (!mainWindow) return;
  setupPageShown = true;
  const page = renderSetupPage({ url: getSavedAppUrl() || DEFAULT_PRODUCTION_URL, language: app.getLocale(), locked: KIOSK && !settingUp, address });
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => {});
}

/** Shows a page of ours. What goes wrong is handled in watchPage. */
function openPage(url, patience = ANSWER_MS) {
  stopWaiting();
  waiting = setTimeout(showSetup, patience);
  session.defaultSession.webRequest.onErrorOccurred({ urls: [`${new URL(url).origin}/_next/*`] }, ({ resourceType, error }) => {
    if ((resourceType === 'script' || resourceType === 'stylesheet') && error !== 'net::ERR_ABORTED') fileMissing = true;
  });
  mainWindow.loadURL(url).catch(() => {});
}

/** Nobody stands by to restart a photobooth: a page that didn't come, crashed or hangs starts again by itself. */
function watchPage() {
  const wc = mainWindow.webContents;
  wc.on('did-fail-load', (event, code, reason, url, isMainFrame) => {
    // -3 is a load that was given up for another one.
    if (!isMainFrame || code === -3) return;
    console.warn(`[Electron] Failed to load ${url}: ${reason}`);
    showSetup();
  });
  wc.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) fileMissing = false;
  });
  wc.on('did-navigate', (event, url, status) => {
    if (url.startsWith('data:')) return;
    stopWaiting();
    setupPageShown = false;
    if (status >= 400) showSetup();
  });
  wc.on('did-finish-load', () => {
    if (fileMissing) setTimeout(loadPhotobooth, pagePause());
    fileMissing = false;
  });
  wc.on('render-process-gone', (event, { reason }) => {
    console.warn(`[Electron] The page stopped: ${reason}`);
    setTimeout(loadPhotobooth, pagePause());
  });
  let hung = null;
  mainWindow.on('unresponsive', () => {
    clearTimeout(hung);
    // While developing, a page also hangs at a breakpoint.
    if (KIOSK) hung = setTimeout(() => wc.forcefullyCrashRenderer(), 20_000);
  });
  mainWindow.on('responsive', () => clearTimeout(hung));
}

const siteUrl = () => boothUrl(parseAppUrl(process.env.APP_URL || '') || getSavedAppUrl() || DEFAULT_PRODUCTION_URL);

async function loadPhotobooth() {
  if (!mainWindow) return;

  // 1. The local dev server, for development builds only: an installed kiosk never trusts localhost:3000.
  if (!app.isPackaged && (await waitForLocalDevServer('http://localhost:3000'))) {
    console.log('[Electron] Loading local Next.js dev server on http://localhost:3000/booth');
    currentOrigins = trustedOrigins('http://localhost:3000', false);
    // It compiles the page first.
    openPage(boothUrl('http://localhost:3000'), 4 * ANSWER_MS);
    return;
  }

  // 2. The website
  const targetUrl = siteUrl();
  currentOrigins = trustedOrigins(targetUrl, app.isPackaged);

  console.log(`[Electron] Loading photobooth at ${targetUrl}`);
  openPage(targetUrl);
}

// The booth locks the screen: full screen, no menu, no closing. Only the staff
// menu's Exit quits, or holding "Hold to exit" on the two screens that come before a
// staff PIN: this app's own page and the pairing screen. While somebody sets it up, it
// is a normal window. Set QUICKPIC_WINDOWED=1 to work on it in one.
const KIOSK = process.env.QUICKPIC_WINDOWED !== '1';
let allowQuit = false;

function lockScreen(lock) {
  if (!KIOSK || !mainWindow) return;
  if (mainWindow.isKiosk() !== lock) mainWindow.setKiosk(lock);
  // Windows lets no program take the front by itself, so the browser or the taskbar could stay over a full screen.
  if (process.platform === 'win32') mainWindow.setAlwaysOnTop(lock, 'screen-saver');
}

/** Shows the window over the browser or settings that were in front. */
function comeForward() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  // On Windows a window can only come forward by itself through this.
  mainWindow.setAlwaysOnTop(true);
  mainWindow.show();
  app.focus({ steal: true });
  mainWindow.focus();
  mainWindow.setAlwaysOnTop(false);
}

function createWindow() {
  const locked = KIOSK && !settingUp;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    fullscreen: locked,
    kiosk: locked,
    autoHideMenuBar: KIOSK,
    minimizable: !KIOSK,
    fullscreenable: true,
    title: 'QuickPic Photobooth',
    backgroundColor: '#1a4be0',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // No developer tools on a locked kiosk: nobody can open a console to read the app or its state.
      devTools: !KIOSK,
      // The booth page talks to the local daemon on port 8000, which sets no CORS headers for it.
      // Only our own site can load here (see the navigation guard), and the daemon wants our token.
      webSecurity: false
    }
  });

  // The window shows our own site and nothing else: no other page, no pop-ups.
  const wc = mainWindow.webContents;
  const guard = (event, url) => {
    if (!isTrustedUrl(url, currentOrigins)) event.preventDefault();
  };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (KIOSK && settingUp) mainWindow.maximize();
  watchPage();
  loadPhotobooth();

  mainWindow.on('close', (e) => {
    if (KIOSK && !settingUp && !allowQuit) e.preventDefault();
  });
  // The app's own page keeps the screen locked too, so a dropped connection never hands guests the desktop.
  mainWindow.webContents.on('did-finish-load', () => lockScreen(!settingUp));
  // Somebody comes back from the computer's settings (see open-door), and stays.
  mainWindow.on('focus', () => setTimeout(() => mainWindow?.isFocused() && lockScreen(!settingUp), 1_000));

  // A reloaded page learns of an update found earlier.
  mainWindow.webContents.on('did-finish-load', () => {
    if (updateState.status !== 'none') mainWindow?.webContents.send('update-status', updateState);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupApplicationMenu() {
  const template = [
    ...(process.platform === 'darwin' ? [{
      label: 'QuickPic',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        {
          label: 'Change Photobooth URL...',
          accelerator: 'CmdOrCtrl+,',
          click: () => showSetup({ address: true })
        },
        { type: 'separator' },
        { role: 'quit' }
      ]
    }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Change Photobooth URL...',
          accelerator: 'CmdOrCtrl+,',
          click: () => showSetup({ address: true })
        },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// App lifecycle
app.whenReady().then(async () => {
  if (KIOSK) Menu.setApplicationMenu(null);
  else setupApplicationMenu();
  setupMediaPermissions();
  setupDaemonAuth();
  await ensureMacCameraAccess();
  // A computer shutting down must not be held up by the lock.
  powerMonitor.on('shutdown', () => {
    allowQuit = true;
  });
  // A photobooth's screen never goes dark between guests.
  powerSaveBlocker.start('prevent-display-sleep');
  // Before there is a window: nobody sees that the app starts again.
  if (await movePort()) return;
  createWindow(); // Create window IMMEDIATELY to prevent Windows closing on launch
  startHardwareDaemon().catch((err) => {
    console.warn('[Electron] Background daemon launch error:', err);
  });
  setupUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  quitting = true;
  if (daemonProcess) {
    try {
      daemonProcess.kill('SIGTERM');
    } catch {}
  }
});

// IPC Handlers. Each takes calls from the photobooth's page ('booth') or this app's own page ('setup').
function handle(channel, from, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    const frame = event.senderFrame;
    const url = frame?.url || '';
    const top = frame && frame === event.sender.mainFrame;
    const page = setupPageShown && url.startsWith('data:text/html') ? 'setup' : isTrustedUrl(url, currentOrigins) ? 'booth' : '';
    if (!top || !from.includes(page)) {
      console.warn(`[Electron] Refused ${channel} from ${url.slice(0, 80)}`);
      return null;
    }
    return fn(event, ...args);
  });
}

handle('get-app-version', ['booth'], () => app.getVersion());
handle('save-app-url', ['setup'], (event, url) => {
  const saved = saveAppUrl(url);
  if (saved && mainWindow) {
    loadPhotobooth();
  }
  return saved;
});
/** Goes on once the website answers. Until then it says why not, and the page stays: someone may be holding the way out. */
handle('retry-load', ['setup'], async () => {
  const problem = await net.fetch(siteUrl(), { method: 'HEAD', signal: AbortSignal.timeout(10_000) }).then((res) => (res.ok ? null : `status ${res.status}`), String);
  if (problem) return whyNot(siteUrl(), problem);
  if (setupPageShown && !waiting) loadPhotobooth();
  return null;
});

/**
 * What the pages may open in front of the app. A Wi-Fi with a sign-in page shows it in place of any page without
 * encryption. Ours always has it, so `signin` is the page that the computer's own system uses for this.
 */
const DOORS = {
  signin: { win32: 'http://www.msftconnecttest.com/redirect', darwin: 'http://captive.apple.com/' },
  wifi: { win32: 'ms-settings:network-wifi', darwin: 'x-apple.systempreferences:com.apple.wifi-settings-extension' },
  clock: { win32: 'ms-settings:dateandtime', darwin: 'x-apple.systempreferences:com.apple.Date-Time-Settings.extension' },
  camera: { win32: 'ms-settings:privacy-webcam', darwin: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera' },
  printers: { win32: 'ms-settings:printers', darwin: 'x-apple.systempreferences:com.apple.Print-Scan-Settings.extension' },
};
/** Our own page with the printer makers' drivers. They move their downloads now and then, and an installed app can't. */
const driverPage = () => new URL(/^(id|in)\b/.test(app.getLocale()) ? '/id/bantuan#driver' : '/help#driver', getSavedAppUrl() || DEFAULT_PRODUCTION_URL).href;
handle('open-door', ['booth', 'setup'], async (event, name) => {
  const url = name === 'driver' ? driverPage() : Object.hasOwn(DOORS, name) ? DOORS[name][process.platform] : null;
  if (!url) return false;
  // Behind a locked screen nobody could see it.
  lockScreen(false);
  return shell.openExternal(url).then(() => true, () => false);
});

/** Set while the app listens for the dashboard in this computer's browser. */
let listening = null;
let browserOpened = false;
/**
 * Pairs this computer through its own browser, while it is being set up. Gives the pairing code once the dashboard
 * has brought it. The browser opens by itself once, and `again` when somebody asks for it.
 */
handle('pair-here', ['booth'], async (event, again) => {
  if (!settingUp) return null;
  listening ??= listenForCode(new URL(event.senderFrame.url).origin);
  const { url, code } = await listening;
  if (again || !browserOpened) {
    browserOpened = true;
    await shell.openExternal(url).catch((err) => console.warn('[Electron] No browser:', err.message));
  }
  const found = await code;
  listening = null;
  if (found) comeForward();
  return found;
});
handle('setting-up', ['booth'], () => settingUp);
/** The photobox is paired and ready for guests: from here on its screen is locked. */
handle('setup-done', ['booth'], () => {
  if (!settingUp) return;
  settingUp = false;
  changeConfig(DATA, { settingUp });
  // It may have been paired with a phone, or by typing the code.
  listening?.then(({ close }) => close(), () => {});
  comeForward();
  lockScreen(true);
});
handle('toggle-fullscreen', ['booth'], () => {
  if (!mainWindow) return false;
  if (!KIOSK) mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
});
handle('quit-app', ['booth', 'setup'], () => {
  allowQuit = true;
  app.quit();
});
handle('restart-hardware-service', ['booth'], () => restartHardwareService());
handle('hardware-service-blocked', ['booth'], () => daemonBlocked);
handle('check-for-update', ['booth'], () => checkForUpdates());
handle('install-update', ['booth'], () => {
  if (updateState.status !== 'ready' || updaterBlocked()) return false;
  // Silent on Windows, and the app starts again once installed.
  allowQuit = true;
  setImmediate(() => autoUpdater.quitAndInstall(true, true));
  return true;
});
