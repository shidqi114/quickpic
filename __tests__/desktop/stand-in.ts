// Stands in for the website while a test installs and opens the desktop app: its pages do with the app what the real
// ones do, and say what the app answered. Nothing here clicks or types. Only for a computer that may be thrown away,
// such as GitHub's.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

export const CODE = '1234567890';

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Opens a program like a double click does. */
export const open = (file: string, args: string[] = []) => spawn(file, args, { detached: true, stdio: 'ignore' }).unref();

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

/**
 * @param data Where the app keeps its things.
 * @param whatIsOpen Says which windows are open, for when a test fails.
 */
export function standIn(data: string, whatIsOpen: () => string) {
  const said: Array<{ what: string; value: unknown }> = [];
  const config = path.join(data, 'quickpic-config.json');
  let address = '';

  const server = createServer((req, res) => {
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (part) => (body += part)).on('end', () => {
        said.push(JSON.parse(body));
        console.log('  the app says', body);
        res.end();
      });
      return;
    }
    if (req.url === '/step') return void res.end(String(site.step));
    const found = PAGES[(req.url ?? '').split('?')[0]];
    res.writeHead(found ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(found);
  });

  const site = {
    /** Holds the pages while a test looks at the screen: 1 lets the Owner sign in, 2 ends the first check of the photobox. */
    step: 0,
    async start() {
      await new Promise<void>((done) => server.listen(4141, '127.0.0.1', done));
      address = 'http://127.0.0.1:4141/';
    },
    stop() {
      server.close();
      server.closeAllConnections();
    },
    /** Tells the app that is installed next where its website is. */
    swapIn() {
      mkdirSync(data, { recursive: true });
      writeFileSync(config, JSON.stringify({ appUrl: address }));
    },
    config: () => JSON.parse(readFileSync(config, 'utf8')),

    async until<T>(what: string, look: () => T | Promise<T>, ms = 60_000): Promise<NonNullable<T>> {
      for (const end = Date.now() + ms; Date.now() < end; await wait(250)) {
        const found = await look();
        if (found) return found;
      }
      throw new Error(`Waited ${ms / 1000} s for ${what}. The app said: ${JSON.stringify(said)}. ${whatIsOpen()}`);
    },
    /** What the app answered, once it has. */
    heard: <T,>(what: string, ms?: number) =>
      site.until(`"${what}" from the app`, () => {
        const wrong = said.find((s) => s.what === 'error');
        if (wrong) throw new Error(String(wrong.value));
        return said.find((s) => s.what === what);
      }, ms).then((found) => found.value as T),
    forget: () => void (said.length = 0),
  };
  return site;
}
