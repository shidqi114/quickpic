// Opens QuickPic on a real Mac the way somebody does who drags it from the .dmg to the Applications. macOS' own question
// about an app it doesn't know can't be tried: only a file from the internet gets it. Only for a computer that may be
// thrown away, such as GitHub's: .github/workflows/test-printing.yml runs it there, and lets the app use the camera.
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { CODE, open, standIn, wait } from './stand-in.ts';

const HERE = process.platform === 'darwin' && process.env.CI === 'true';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const DISK = path.resolve(`dist/QuickPic-Photobooth-${version}-arm64.dmg`);
/** The newest version people have. */
const OLD_DISK = process.env.OLD_DISK ?? '';
const NAME = 'QuickPic Photobooth';
const APP = `/Applications/${NAME}.app`;
const DATA = path.join(homedir(), 'Library/Application Support/quickpic');
const PICTURES = path.resolve('dist/pictures');

const run = (file: string, args: string[]) => execFileSync(file, args, { encoding: 'utf8' });

interface Seen {
  owner: string;
  layer: number;
  X: number;
  Y: number;
  Width: number;
  Height: number;
}
/** The windows on the screen, the one in front first. */
const windows = (): Seen[] =>
  JSON.parse(run('osascript', ['-l', 'JavaScript', '-e', `
    ObjC.import('CoreGraphics');
    JSON.stringify(ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1, 0)))
      .filter((w) => w.kCGWindowAlpha > 0)
      .map((w) => ({ owner: w.kCGWindowOwnerName, layer: w.kCGWindowLayer, ...w.kCGWindowBounds })));`]));

const site = standIn(DATA, () => `Windows: ${JSON.stringify(windows())}`);
const { heard, until } = site;
/** Waits until a program's window is over all others. */
const inFront = (owner: string) => until(`${owner} in front`, () => windows().find((w) => w.layer === 0)?.owner === owner, 15_000);

let pictures = 0;
/** What is on the screen, to look at when a test fails. */
function picture(name: string) {
  mkdirSync(PICTURES, { recursive: true });
  try {
    run('screencapture', ['-x', path.join(PICTURES, `${++pictures}-${name}.png`)]);
  } catch (err) {
    console.warn('No picture of the screen:', String(err).slice(0, 200));
  }
}

/** Copies the app out of a .dmg, as dragging it onto the folder beside it does. */
function install(disk: string) {
  const folder = mkdtempSync(path.join(tmpdir(), 'quickpic-'));
  run('hdiutil', ['attach', disk, '-nobrowse', '-readonly', '-mountpoint', folder]);
  try {
    assert.deepEqual(readdirSync(folder).filter((name) => !name.startsWith('.')).sort(), ['Applications', `${NAME}.app`]);
    rmSync(APP, { recursive: true, force: true });
    run('ditto', [path.join(folder, `${NAME}.app`), APP]);
  } finally {
    run('hdiutil', ['detach', folder, '-force']);
  }
}
const start = () => open('open', [APP]);

async function close() {
  await wait(6000); // Chromium writes what a page keeps some seconds later.
  try {
    // Its hardware service runs from the same folder.
    run('pkill', ['-9', '-f', `${APP}/`]);
  } catch {
    // It isn't running.
  }
  await wait(1500);
}

describe('on a real Mac', { skip: !HERE && 'only on a Mac of CI', concurrency: 1 }, () => {
  before(site.start);
  afterEach(async (t) => {
    picture(t.name.replace(/\W+/g, '-').slice(0, 40));
    await close();
    site.forget();
  });
  after(site.stop);

  it('opening the app is all it takes: the photobox is paired and its screen locked', async () => {
    install(DISK);
    site.swapIn();
    const begin = Date.now();
    start();
    assert.equal(await heard('settingUp', 120_000), true);
    console.log(`  open after ${Math.round((Date.now() - begin) / 1000)} s`);
    assert.equal(await heard('version'), version);

    // While somebody sets it up, it is a normal window: the browser has to come to the front.
    const before = await heard<{ height: number; screenHeight: number }>('open');
    assert.ok(before.height < before.screenHeight, JSON.stringify(before));

    // The computer's own browser goes to the dashboard and comes back with the code.
    const dashboard = await heard<{ from: string; port: string }>('dashboard', 90_000);
    assert.equal(dashboard.from, `http://127.0.0.1:${dashboard.port}/`);
    await inFront('Safari');
    picture('signing-in');
    site.step = 1;
    assert.equal(await heard('code'), CODE);
    await heard('backInTheDashboard');
    await inFront(NAME);
    picture('checking');
    site.step = 2;

    // The page asks at port 8000, and reaches the service that listens elsewhere.
    assert.equal((await heard<{ state: string }>('printer', 120_000)).state, 'missing');
    assert.equal(await heard('blocked'), false);
    assert.equal((await heard<{ connected: boolean }>('camera')).connected, false);

    const locked = await heard<Record<string, unknown>>('locked');
    assert.deepEqual([locked.full, locked.settingUp, locked.width, locked.height], [true, false, locked.screenWidth, locked.screenHeight]);
    assert.equal(site.config().settingUp, false);
    await inFront(NAME);
    console.log(`  ready for guests after ${Math.round((Date.now() - begin) / 1000)} s, with no click`);
  });

  it('goes straight on when it is opened again', async () => {
    start();
    assert.equal(await heard('settingUp', 120_000), false);
    assert.equal(await heard('kept'), 'yes');
    assert.equal((await heard<{ full: boolean }>('locked', 120_000)).full, true);
  });

  it('takes the place of the released version', { skip: !OLD_DISK && 'OLD_DISK is not set' }, async () => {
    rmSync(DATA, { recursive: true, force: true });
    site.swapIn();
    install(OLD_DISK);
    start();
    assert.notEqual(await heard('version', 120_000), version);
    await heard('locked', 150_000);
    await close();
    site.forget();

    // It was a working photobox before, so it isn't set up again, and it still knows what it knew.
    install(DISK);
    start();
    assert.equal(await heard('version', 120_000), version);
    assert.equal(await heard('settingUp'), false);
    assert.equal(await heard('kept'), 'yes');
    assert.equal((await heard<{ full: boolean }>('locked', 150_000)).full, true);
  });
});
