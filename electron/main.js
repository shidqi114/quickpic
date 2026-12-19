const { app, BrowserWindow, ipcMain, Menu, session, systemPreferences, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');
const crypto = require('crypto');
const { parseAppUrl, trustedOrigins, isTrustedUrl, escapeHtml } = require('./policy');

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let daemonProcess = null;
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

// Config file management
function getConfigPath() {
  return path.join(app.getPath('userData'), 'quickpic-config.json');
}

function getSavedAppUrl() {
  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (data.appUrl && typeof data.appUrl === 'string') {
        return parseAppUrl(data.appUrl);
      }
    }
  } catch (e) {
    console.error('[Electron] Error reading config:', e);
  }
  return null;
}

function saveAppUrl(url) {
  try {
    const configPath = getConfigPath();
    const trimmed = parseAppUrl(url);
    if (!trimmed) return null;
    fs.writeFileSync(configPath, JSON.stringify({ appUrl: trimmed }, null, 2), 'utf8');
    return trimmed;
  } catch (e) {
    console.error('[Electron] Error saving config:', e);
    return null;
  }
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
  const allowed = new Set(['media', 'mediaKeySystem', 'fullscreen', 'clipboard-sanitized-write']);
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
    QUICKPIC_DAEMON_TOKEN: DAEMON_TOKEN,
    QUICKPIC_ALLOWED_ORIGINS: [...currentOrigins].join(','),
  };
}

// The daemon takes requests carrying the token; the page itself never sees it.
function setupDaemonAuth() {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['http://localhost:8000/*', 'http://127.0.0.1:8000/*'] },
    (details, callback) => callback({ requestHeaders: { ...details.requestHeaders, 'X-QuickPic-Token': DAEMON_TOKEN } })
  );
}

// Start companion hardware daemon (non-blocking, crash-guarded)
async function startHardwareDaemon() {
  try {
    releaseApplePTPLock();
    const isRunning = await checkUrlRunning('http://127.0.0.1:8000/', 1000);
    if (isRunning) {
      console.log('[Electron] Hardware daemon already running on port 8000');
      return;
    }

    // The packaged app carries the daemon as a standalone program built by
    // hardware-daemon/build-daemon.sh (Python, gphoto2 and the camera drivers
    // included), so the kiosk needs nothing else installed. Without it (dev
    // mode, or a build that has none for this platform) the Python source runs
    // with the machine's own python3.
    const bundledDir = path.join(process.resourcesPath || '', 'hardware-daemon-bin');
    const bundledBin = path.join(bundledDir, process.platform === 'win32' ? 'quickpic-daemon.exe' : 'quickpic-daemon');

    if (app.isPackaged && fs.existsSync(bundledBin)) {
      console.log('[Electron] Starting bundled hardware daemon:', bundledBin);
      daemonProcess = spawn(bundledBin, [], {
        cwd: bundledDir,
        stdio: 'pipe',
        env: daemonEnv()
      });
    } else {
      const daemonDir = app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'hardware-daemon')
        : path.join(__dirname, '../hardware-daemon');

      const appScript = path.join(daemonDir, 'app.py');
      if (!fs.existsSync(appScript)) {
        console.warn('[Electron] Hardware daemon script not found at:', appScript);
        return;
      }

      const pythonBin = process.platform === 'win32' ? 'python' : 'python3';

      daemonProcess = spawn(pythonBin, [appScript], {
        cwd: daemonDir,
        stdio: 'pipe',
        shell: process.platform === 'win32',
        env: daemonEnv()
      });
    }

    daemonProcess.stdout?.on('data', (data) => {
      console.log(`[Daemon STDOUT]: ${data}`);
    });

    daemonProcess.stderr?.on('data', (data) => {
      console.error(`[Daemon STDERR]: ${data}`);
    });

    daemonProcess.on('error', (err) => {
      // Benign fallback if Python is not installed on client machine
      console.warn('[Electron] Python companion not available on this machine (running in standard web mode):', err.message);
    });
  } catch (err) {
    console.warn('[Electron] Hardware daemon initialization skipped:', err.message);
  }
}

// Render connection setup page if no URL is set or site cannot be reached
function renderSetupPage(errorText = null) {
  const savedUrl = escapeHtml(getSavedAppUrl() || 'https://quickpic-olive.vercel.app');
  const errorMessage = errorText ? escapeHtml(errorText) : null;
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>QuickPic Photobooth Setup</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          background: #09090b;
          color: #f4f4f5;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }
        .card {
          background: #18181b;
          border: 1px solid #27272a;
          border-radius: 20px;
          padding: 40px;
          max-width: 520px;
          width: 100%;
          box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);
          text-align: center;
        }
        .logo {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 64px;
          height: 64px;
          background: linear-gradient(135deg, #ec4899, #8b5cf6);
          border-radius: 16px;
          margin-bottom: 24px;
          box-shadow: 0 10px 25px -5px rgba(236,72,153,0.5);
        }
        .logo svg {
          width: 32px;
          height: 32px;
          color: white;
        }
        h1 {
          font-size: 24px;
          font-weight: 800;
          letter-spacing: -0.5px;
          margin-bottom: 8px;
        }
        p {
          color: #a1a1aa;
          font-size: 14px;
          line-height: 1.5;
          margin-bottom: 24px;
        }
        .input-group {
          margin-bottom: 20px;
          text-align: left;
        }
        label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #d4d4d8;
          margin-bottom: 8px;
        }
        input {
          width: 100%;
          padding: 14px 16px;
          background: #09090b;
          border: 1px solid #3f3f46;
          border-radius: 12px;
          color: #fafafa;
          font-size: 15px;
          outline: none;
          transition: border-color 0.2s;
        }
        input:focus {
          border-color: #ec4899;
        }
        .error {
          background: rgba(244,63,94,0.1);
          border: 1px solid rgba(244,63,94,0.3);
          color: #fb7185;
          border-radius: 10px;
          padding: 10px 14px;
          font-size: 13px;
          margin-bottom: 18px;
          text-align: left;
        }
        button {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #ec4899, #db2777);
          color: white;
          border: none;
          border-radius: 12px;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          transition: opacity 0.2s, transform 0.1s;
        }
        button:hover { opacity: 0.95; }
        button:active { transform: scale(0.99); }
        .hint {
          font-size: 12px;
          color: #71717a;
          margin-top: 16px;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
        <h1>QuickPic Photobooth</h1>
        <p>Connect this desktop kiosk to your QuickPic production site to start capturing photos.</p>
        
        ${errorMessage ? `<div class="error">${errorMessage}</div>` : ''}

        <div class="input-group">
          <label>QuickPic Vercel / Web URL</label>
          <input id="urlInput" type="text" placeholder="https://quickpic-olive.vercel.app" value="${savedUrl}" />
        </div>

        <button id="connectBtn" onclick="handleConnect()">Launch Photobooth</button>

        <p class="hint">The Canon DSLR and printer service starts with the app on port 8000.</p>
      </div>

      <script>
        async function handleConnect() {
          const input = document.getElementById('urlInput');
          const btn = document.getElementById('connectBtn');
          const rawUrl = input.value.trim();
          if (!rawUrl) {
            alert('Please enter your QuickPic Vercel or website URL.');
            return;
          }
          btn.innerText = 'Connecting...';
          btn.disabled = true;
          if (window.electronAPI && window.electronAPI.saveAppUrl) {
            const saved = await window.electronAPI.saveAppUrl(rawUrl);
            if (!saved) {
              btn.innerText = 'Launch Photobooth';
              btn.disabled = false;
              alert('Use an https address.');
            }
          }
        }
        // A kiosk that lost its connection keeps trying.
        if (${errorMessage ? 'true' : 'false'} && window.electronAPI && window.electronAPI.retryLoad) setInterval(() => window.electronAPI.retryLoad(), 15000);
        document.getElementById('urlInput').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') handleConnect();
        });
      </script>
    </body>
    </html>
  `;
}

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

function showSetup(errorText) {
  if (!mainWindow) return;
  setupPageShown = true;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(renderSetupPage(errorText))}`);
}

async function loadPhotobooth() {
  if (!mainWindow) return;

  // 1. The local dev server, for development builds only: an installed kiosk never trusts localhost:3000.
  if (!app.isPackaged && (await waitForLocalDevServer('http://localhost:3000'))) {
    console.log('[Electron] Loading local Next.js dev server on http://localhost:3000/booth');
    currentOrigins = trustedOrigins('http://localhost:3000', false);
    setupPageShown = false;
    mainWindow.loadURL(boothUrl('http://localhost:3000'));
    return;
  }

  // 2. Default to production Vercel URL
  const DEFAULT_PRODUCTION_URL = 'https://quickpic-olive.vercel.app';
  const targetUrl = boothUrl(parseAppUrl(process.env.APP_URL || '') || getSavedAppUrl() || DEFAULT_PRODUCTION_URL);
  currentOrigins = trustedOrigins(targetUrl, app.isPackaged);
  setupPageShown = false;

  console.log(`[Electron] Loading photobooth at ${targetUrl}`);
  mainWindow.loadURL(targetUrl).catch((err) => {
    console.warn(`[Electron] Failed to load ${targetUrl}:`, err);
    showSetup(`Could not connect to ${targetUrl}. Check the internet connection or the address.`);
  });
}

// The booth locks the screen: full screen, no menu, no closing. Only the staff
// menu's Exit quits. Set QUICKPIC_WINDOWED=1 to work on it in a normal window.
const KIOSK = process.env.QUICKPIC_WINDOWED !== '1';
let allowQuit = false;

function lockScreen(lock) {
  if (!KIOSK || !mainWindow) return;
  mainWindow.setKiosk(lock);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    fullscreen: KIOSK,
    kiosk: KIOSK,
    autoHideMenuBar: KIOSK,
    minimizable: !KIOSK,
    fullscreenable: true,
    title: 'QuickPic Photobooth',
    backgroundColor: '#09090b',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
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

  loadPhotobooth();

  mainWindow.on('close', (e) => {
    if (KIOSK && !allowQuit) e.preventDefault();
  });
  // The setup page keeps the screen locked too, so a dropped connection never hands guests the desktop.
  mainWindow.webContents.on('did-finish-load', () => lockScreen(true));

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
          click: () => {
            showSetup();
          }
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
          click: () => {
            showSetup();
          }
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
  if (daemonProcess) {
    try {
      daemonProcess.kill('SIGTERM');
    } catch {}
  }
});

// IPC Handlers: only our own page (or the setup page, for the few calls it needs) may call them.
function handle(channel, fn, fromSetup = false) {
  ipcMain.handle(channel, (event, ...args) => {
    const frame = event.senderFrame;
    const url = frame?.url || '';
    const top = frame && frame === event.sender.mainFrame;
    const ok = top && (isTrustedUrl(url, currentOrigins) || (fromSetup && setupPageShown && url.startsWith('data:text/html')));
    if (!ok) {
      console.warn(`[Electron] Refused ${channel} from ${url.slice(0, 80)}`);
      return null;
    }
    return fn(event, ...args);
  });
}

handle('get-app-version', () => app.getVersion());
handle('get-app-url', () => getSavedAppUrl(), true);
handle('save-app-url', (event, url) => {
  const saved = saveAppUrl(url);
  if (saved && mainWindow) {
    loadPhotobooth();
  }
  return saved;
}, true);
handle('retry-load', () => {
  if (setupPageShown) loadPhotobooth();
}, true);
handle('reset-app-url', () => {
  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
  } catch {}
  showSetup();
});
handle('toggle-fullscreen', () => {
  if (!mainWindow) return false;
  if (!KIOSK) mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
});
handle('quit-app', () => {
  allowQuit = true;
  app.quit();
});
handle('check-for-update', () => checkForUpdates());
handle('install-update', () => {
  if (updateState.status !== 'ready' || updaterBlocked()) return false;
  // Silent on Windows, and the app starts again once installed.
  allowQuit = true;
  setImmediate(() => autoUpdater.quitAndInstall(true, true));
  return true;
});
handle('get-camera-status', async () => ({
  permission: await ensureMacCameraAccess()
}));
handle('kill-ptp-camera', () => {
  releaseApplePTPLock();
  return true;
});
