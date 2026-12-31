// Installs QuickPic on a real Windows computer the way somebody does who only opens the installer: nothing here clicks
// or types. A stand-in for the website says what the app does. Only for a computer that may be thrown away, such as
// GitHub's: .github/workflows/test-printing.yml runs it there.
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createPlainServer } from 'node:net';
import path from 'node:path';

const HERE = process.platform === 'win32' && process.env.CI === 'true';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const INSTALLER = path.resolve(`dist/QuickPic-Photobooth-Setup-${version}.exe`);
/** The newest version people have. Its installer asked three questions. */
const OLD_INSTALLER = process.env.OLD_INSTALLER ?? '';
const APP = 'QuickPic Photobooth.exe';
const SERVICE = 'quickpic-daemon.exe';
const DATA = path.join(process.env.APPDATA ?? '', 'quickpic');
const PICTURES = path.resolve('dist/pictures');
const CODE = '1234567890';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until<T>(what: string, look: () => T | Promise<T>, ms = 60_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(250)) {
    const found = await look();
    if (found) return found;
  }
  throw new Error(`Waited ${ms / 1000} s for ${what}. ${whatIsOpen()}`);
}

const powershell = (script: string) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
const running = (name: string) => execFileSync('tasklist', ['/FI', `IMAGENAME eq ${name}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).includes(name);
const whatIsOpen = () => `Open windows: ${powershell("(Get-Process | Where-Object MainWindowTitle | ForEach-Object { $_.ProcessName + ' \"' + $_.MainWindowTitle + '\"' }) -join ', '")}`;

/** The programs that a person sees: in the middle of the screen, in two corners, and where the taskbar is. */
function seen(): string[] {
  const names = powershell(`
    $user = Add-Type -PassThru -Name User -Namespace Win -MemberDefinition '
      [DllImport("user32.dll")] public static extern int GetSystemMetrics(int what);
      [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(long point);
      [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);'
    $w = $user::GetSystemMetrics(0); $h = $user::GetSystemMetrics(1)
    foreach ($p in @(($w/2),($h/2)), @(8,8), @(($w-8),8), @(8,($h-8)), @(($w/2),($h-8))) {
      $id = 0
      [void]$user::GetWindowThreadProcessId($user::WindowFromPoint(([long][int]$p[1] -shl 32) -bor [long][int]$p[0]), [ref]$id)
      (Get-Process -Id $id).ProcessName
    }`);
  return names.split(/\s*\r?\n/).map((name) => `${name}.exe`);
}
/** What is in the middle, once it is what it should be. */
const inTheMiddle = (what: string, name: RegExp) =>
  until(what, () => name.exec(seen()[0]), 15_000).catch((err) => {
    throw new Error(`Seen: ${seen()}. ${err}`);
  });

let pictures = 0;
/** What is on the screen, to look at when a test fails. */
function picture(name: string) {
  mkdirSync(PICTURES, { recursive: true });
  const file = path.join(PICTURES, `${++pictures}-${name}.png`);
  try {
    powershell(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); $i.Save('${file}')`);
  } catch (err) {
    console.warn('No picture of the screen:', String(err).slice(0, 200));
  }
}

interface Installed {
  DisplayVersion: string;
  QuietUninstallString: string;
  PSPath: string;
}
/** Windows' own list of installed programs. */
function installed(): Installed[] {
  const found = powershell("ConvertTo-Json @(Get-ItemProperty 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*','HKLM:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*' -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'QuickPic*' | Select-Object DisplayVersion, QuietUninstallString, PSPath)");
  return found ? [JSON.parse(found)].flat() : [];
}
const folderOf = ({ QuietUninstallString }: Installed) => path.dirname(QuietUninstallString.split('"')[1]);

const page = (script: string) => `<!DOCTYPE html><title>Stand-in</title><body><script type="module">
const say = (what, value = true) => fetch('/said', { method: 'POST', body: JSON.stringify({ what, value }) });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const reach = async (n) => { while ((await fetch('/step').then((res) => res.json())) < n) await wait(300); };
const size = () => ({ width: innerWidth, height: innerHeight, screenWidth: screen.width, screenHeight: screen.height });
try { ${script} } catch (err) { say('error', String(err)); }
</script>`;

/**
 * What the real pages do with the app: src/components/ux and src/app/(app)/dashboard/photobox/pair.
 * Older versions of the app know less, so the newer calls may be missing.
 */
const PAGES: Record<string, string> = {
  '/booth': page(`
    const app = window.electronAPI;
    say('version', await app.getAppVersion());
    const settingUp = (await app.isSettingUp?.()) ?? null;
    say('settingUp', settingUp);
    say('kept', localStorage.getItem('kept'));
    localStorage.setItem('kept', 'yes');
    if (settingUp) {
      say('open', size());
      say('code', await app.pairHere());
    }
    const blocked = async () => (await app.isHardwareServiceBlocked?.()) ?? false;
    let printer = null;
    for (let i = 0; i < 90 && !printer && !(await blocked()); i++) {
      printer = await fetch('http://localhost:8000/printer/status').then((res) => (res.ok ? res.json() : null), () => null);
      if (!printer) await wait(1000);
    }
    say('blocked', await blocked());
    say('printer', printer);
    if (printer) say('camera', await fetch('http://localhost:8000/camera/status').then((res) => res.json()));
    await reach(2);
    await app.setupDone?.();
    await wait(2500);
    say('locked', { ...size(), full: await app.toggleFullScreen(), settingUp: (await app.isSettingUp?.()) ?? null });`),
  '/dashboard/photobox/pair': page(`
    const asked = new URLSearchParams(location.hash.slice(1));
    await say('dashboard', { from: document.referrer, port: asked.get('port') });
    await reach(1);
    location.replace('http://127.0.0.1:' + asked.get('port') + '/code?code=${CODE}&state=' + asked.get('state'));`),
  '/dashboard/photobox': page(`say('backInTheDashboard');`),
};

const said: Array<{ what: string; value: unknown }> = [];
const heard = <T,>(what: string, ms?: number) =>
  until(`"${what}" from the app, which said: ${JSON.stringify(said)}`, () => {
    const wrong = said.find((s) => s.what === 'error');
    if (wrong) throw new Error(String(wrong.value));
    return said.find((s) => s.what === what);
  }, ms).then((found) => found.value as T);

let site: Server;
let address = '';
/** Holds the pages while a test looks at the screen: 1 lets the Owner sign in, 2 ends the first check of the photobox. */
let step = 0;

/** Tells the app that is installed next where its website is. */
function swapInStandIn(more: object = {}) {
  mkdirSync(DATA, { recursive: true });
  writeFileSync(path.join(DATA, 'quickpic-config.json'), JSON.stringify({ appUrl: address, ...more }));
}
const config = () => JSON.parse(readFileSync(path.join(DATA, 'quickpic-config.json'), 'utf8'));

function close() {
  for (const name of [APP, SERVICE])
    if (running(name)) execFileSync('taskkill', ['/F', '/IM', name], { stdio: 'ignore' });
}
/** Opens a program like a double click does. */
const open = (file: string, args: string[] = []) => spawn(file, args, { detached: true, stdio: 'ignore' }).unref();

async function removePrograms() {
  close();
  for (const program of installed()) {
    const [, file, args] = /^"([^"]+)"(.*)$/.exec(program.QuietUninstallString)!;
    open(file, args.trim().split(' '));
    await until('the app to be removed', () => !installed().some((p) => p.PSPath === program.PSPath) && !existsSync(path.join(folderOf(program), APP)));
  }
  await wait(1000);
}
async function removeAll() {
  await removePrograms();
  rmSync(DATA, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}

describe('on a real Windows computer', { skip: !HERE && 'only on a Windows computer of CI', concurrency: 1 }, () => {
  before(async () => {
    site = createServer((req, res) => {
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (part) => (body += part)).on('end', () => {
          said.push(JSON.parse(body));
          console.log('  the app says', body);
          res.end();
        });
        return;
      }
      if (req.url === '/step') return void res.end(String(step));
      const found = PAGES[(req.url ?? '').split('?')[0]];
      res.writeHead(found ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(found);
    });
    await new Promise<void>((done) => site.listen(4141, '127.0.0.1', done));
    address = 'http://127.0.0.1:4141/';
    await removeAll();
  });
  afterEach(async (t) => {
    picture(t.name.replace(/\W+/g, '-').slice(0, 40));
    said.length = 0;
    close();
    await wait(1500);
  });
  after(() => {
    site.close();
    site.closeAllConnections();
  });

  it('opening the installer is all it takes: the photobox is paired and its screen locked', async () => {
    swapInStandIn();
    const start = Date.now();
    open(INSTALLER);
    assert.equal(await heard('settingUp', 180_000), true);
    console.log(`  installed and open after ${Math.round((Date.now() - start) / 1000)} s`);
    assert.equal(await heard('version'), version);

    // While somebody sets it up, it is a normal window: the browser has to come to the front.
    const before = await heard<{ height: number; screenHeight: number }>('open');
    assert.ok(before.height < before.screenHeight, JSON.stringify(before));

    // The computer's own browser goes to the dashboard and comes back with the code.
    const dashboard = await heard<{ from: string; port: string }>('dashboard', 90_000);
    assert.equal(dashboard.from, `http://127.0.0.1:${dashboard.port}/`);
    // Whoever still has to sign in there has to see it. The photobox comes to the front again after that.
    await inTheMiddle('a browser to sign in with', /^(msedge|chrome|firefox)\.exe$/);
    picture('signing-in');
    step = 1;
    assert.equal(await heard('code'), CODE);
    await heard('backInTheDashboard');
    await inTheMiddle('the photobox again', new RegExp(`^${APP}$`));
    picture('checking');
    step = 2;

    // The page asks at port 8000, and reaches the service that listens elsewhere.
    const printer = await heard<{ state: string; printers: unknown[] }>('printer', 120_000);
    assert.equal(printer.state, 'missing');
    assert.ok(printer.printers.length > 0, 'Windows always has a printer that writes a PDF');
    assert.equal(await heard('blocked'), false);
    assert.equal(((await heard('camera')) as { connected: boolean }).connected, false);

    const locked = await heard<Record<string, unknown>>('locked');
    assert.deepEqual([locked.full, locked.settingUp, locked.width, locked.height], [true, false, locked.screenWidth, locked.screenHeight]);
    assert.equal(config().settingUp, false);
    assert.deepEqual(seen(), Array(5).fill(APP));
    console.log(`  ready for guests after ${Math.round((Date.now() - start) / 1000)} s, with no click`);
    assert.equal(installed().length, 1);
  });

  it('opening it again while the photobox runs closes that by itself, and keeps what it has', async () => {
    const [program] = installed();
    open(path.join(folderOf(program), APP));
    await heard('locked', 120_000);
    said.length = 0;
    open(INSTALLER);
    // It isn't being set up any more: it goes straight on.
    assert.equal(await heard('settingUp', 180_000), false);
    assert.equal(await heard('kept'), 'yes');
    assert.equal(((await heard('locked', 120_000)) as { full: boolean }).full, true);
    assert.equal(installed().length, 1);
  });

  it('gives way when another program has its port', async () => {
    const other = createPlainServer().listen(47813, '127.0.0.1');
    try {
      open(path.join(folderOf(installed()[0]), APP));
      assert.ok(await heard('printer', 150_000));
      assert.notEqual(config().daemonPort ?? 47813, 47813);
    } finally {
      other.close();
    }
  });

  it('says so when the computer took its service away', async () => {
    const service = path.join(folderOf(installed()[0]), 'resources/hardware-daemon-bin', SERVICE);
    renameSync(service, `${service}.gone`);
    try {
      open(path.join(folderOf(installed()[0]), APP));
      assert.equal(await heard('blocked', 120_000), true);
      assert.equal((await heard('printer')) ?? null, null);
    } finally {
      close();
      renameSync(`${service}.gone`, service);
    }
  });

  it('leaves nothing behind when it is removed', async () => {
    const folder = folderOf(installed()[0]);
    await removePrograms();
    assert.equal(existsSync(path.join(folder, APP)), false);
    assert.equal(existsSync(path.join(DATA, 'Local Storage')), false);
  });

  describe('where people have the released version', { skip: !OLD_INSTALLER && 'OLD_INSTALLER is not set' }, () => {
    /** A photobox that runs the released version. */
    async function released(whom: 'currentuser' | 'allusers') {
      await removeAll();
      swapInStandIn();
      open(OLD_INSTALLER, ['/S', `/${whom}`]);
      const old = await until('the released version', () => installed()[0], 180_000);
      await until('all of its files', () => existsSync(path.join(folderOf(old), APP)) && !running(path.basename(OLD_INSTALLER)), 120_000);
      open(path.join(folderOf(old), APP));
      assert.equal(await heard('version', 120_000), old.DisplayVersion);
      await heard('locked', 150_000);
      await wait(6000); // Chromium writes what a page keeps some seconds later.
      said.length = 0;
    }
    /** It was a working photobox before, so it isn't set up again, and it still knows what it knew. */
    async function goesOn() {
      assert.equal(await heard('version', 180_000), version);
      assert.equal(await heard('settingUp'), false);
      assert.equal(await heard('kept'), 'yes');
      await until('the released version to be gone', () => installed().length === 1);
      assert.equal(installed()[0].DisplayVersion, version);
      assert.equal(((await heard('locked', 150_000)) as { full: boolean }).full, true);
    }

    for (const whom of ['currentuser', 'allusers'] as const)
      it(`takes its place when somebody opens the installer (${whom})`, async () => {
        await released(whom);
        open(INSTALLER);
        await goesOn();
      });

    it('takes its place when the app updates itself', async () => {
      await released('currentuser');
      // What electron-updater does between two sessions: it starts the installer, and the app closes.
      open(INSTALLER, ['--updated', '/S', '--force-run']);
      close();
      await goesOn();
    });
  });
});
