import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { autoFixes, CHECK_IDS, isProblem, type AutoFix, type Check, type CheckId } from '../src/lib/booth/checks.ts';
import type { Door } from '../src/lib/booth/electron.ts';
import { checkHardware, diagnose, repair, SelfRepair, DISK_LOW_MB, PAPER_LOW, type Snapshot } from '../src/lib/booth/troubleshoot.ts';
import { checkSays, checkSteps, checkTitle, doorLabel, doorOf, isAutoFix, isStaffFix, problemMessage, staffFixLabel } from '../src/lib/booth/troubleshootText.ts';

/** A booth where everything works. */
const booth = (over: Partial<Snapshot> = {}): Snapshot => ({
  network: true,
  website: true,
  cloud: true,
  desktop: true,
  canRestart: true,
  blocked: false,
  service: true,
  printing: true,
  printer: 'ready',
  wantsCanon: true,
  canon: 'ready',
  hadCanon: true,
  webcam: null,
  rollSize: 700,
  sheetsUsed: 100,
  owedPrints: 0,
  uploads: 0,
  uploadsFailing: false,
  sales: 0,
  settings: 0,
  inMemory: 0,
  freeMb: 50_000,
  clockOff: 0,
  slow: [],
  updateReady: false,
  ...over,
});
const check = (over: Partial<Snapshot>, id: CheckId) => diagnose(booth(over)).find((c) => c.id === id)!;
const problems = (over: Partial<Snapshot>) => diagnose(booth(over)).filter(isProblem).map((c) => c.id);

describe('what a booth finds wrong', () => {
  test('nothing, when everything works, and it says so for every check', () => {
    const checks = diagnose(booth());
    assert.deepEqual(checks.map((c) => c.id), [...CHECK_IDS]);
    assert.ok(checks.every((c) => c.status === 'ok'));
  });
  test('the worst comes first', () => {
    assert.deepEqual(problems({ freeMb: 10, printer: 'offline', network: false, website: false }), ['internet', 'printer', 'storage']);
  });

  test('a network without the website is a different problem than no network', () => {
    assert.equal(check({ network: false, website: false }, 'internet').tag, 'none');
    assert.equal(check({ website: false }, 'internet').tag, 'blocked');
    // What the browser says about the network can be wrong. The website's answer can't.
    assert.equal(check({ network: false }, 'internet').status, 'ok');
  });
  test('without internet, what waits for it is no problem of its own', () => {
    assert.deepEqual(problems({ network: false, website: false, cloud: false, uploads: 9, uploadsFailing: true, sales: 3, settings: 2 }), ['internet']);
    assert.equal(check({ website: false, sales: 3 }, 'sales').n, 3);
  });
  test('the demo has no database to miss', () => {
    assert.equal(check({ cloud: null }, 'cloud').status, 'skip');
    assert.deepEqual(problems({ cloud: false }), ['cloud']);
  });

  test('a service that is down has one line, not three', () => {
    const down = { service: false, canon: 'none', printer: 'missing', webcam: 'none' } as const;
    assert.deepEqual(problems(down), ['service']);
    assert.equal(check(down, 'service').fix, 'restartService');
  });
  test('a service that the computer stops says so, and is still tried once more', () => {
    const c = check({ service: false, blocked: true, canon: 'none', printer: 'missing' }, 'service');
    assert.deepEqual([c.tag, c.fix], ['blocked', 'restartService']);
  });
  test('an older app can’t restart the service, so staff get the steps', () => {
    const c = check({ service: false, canRestart: false, canon: 'none', printer: 'missing' }, 'service');
    assert.equal(c.fix, undefined);
    assert.ok(checkSteps(c, 'en').length > 0);
  });
  test('a browser has no service, and only misses it for printing', () => {
    const browser = { desktop: false, canRestart: false, service: false, canon: 'none', hadCanon: false, webcam: 'ready', printer: 'missing' } as const;
    assert.equal(check(browser, 'service').tag, 'browser');
    assert.deepEqual(problems({ ...browser, printing: false }), []);
  });

  test('the Canon', () => {
    const gone = { canon: 'none', webcam: 'none' } as const;
    assert.deepEqual(check({ canon: 'stuck', webcam: 'none' }, 'camera'), { id: 'camera', status: 'fail', tag: 'stuck', fix: 'restartCamera' });
    assert.equal(check({ canon: 'stuck', webcam: 'ready' }, 'camera').status, 'warn');
    assert.deepEqual(check(gone, 'camera'), { id: 'camera', status: 'fail', tag: 'gone' });
    // "Prefer DSLR" is on by default, so a booth that never had one must not be told that it is missing.
    assert.equal(check({ ...gone, hadCanon: false }, 'camera').tag, 'none');
    assert.equal(check({ ...gone, hadCanon: false, webcam: 'ready' }, 'camera').status, 'ok');
  });
  test('the webcam', () => {
    for (const webcam of ['denied', 'inUse', 'none'] as const) assert.equal(check({ wantsCanon: false, canon: 'none', webcam }, 'camera').tag, webcam);
    assert.equal(check({ wantsCanon: false, canon: 'none', webcam: 'ready' }, 'camera').status, 'ok');
  });

  test('the printer: only a stopped one starts again by itself', () => {
    assert.equal(check({ printer: 'stopped' }, 'printer').fix, 'resumePrinter');
    assert.equal(check({ printer: 'paper' }, 'printer').fix, 'newPaper');
    assert.equal(check({ printer: 'offline' }, 'printer').fix, undefined);
    assert.equal(check({ printing: false, printer: 'missing' }, 'printer').status, 'skip');
  });
  test('sheets left on the roll, always with the button to start again', () => {
    assert.deepEqual(check({}, 'paper'), { id: 'paper', status: 'ok', tag: 'left', n: 600, fix: 'newPaper' });
    assert.deepEqual(check({ sheetsUsed: 700 - PAPER_LOW }, 'paper'), { id: 'paper', status: 'warn', tag: 'low', n: PAPER_LOW, fix: 'newPaper' });
    // A count can be wrong. Only the printer knows that the paper is out.
    assert.deepEqual(check({ sheetsUsed: 900 }, 'paper'), { id: 'paper', status: 'warn', tag: 'out', n: 0, fix: 'newPaper' });
    assert.equal(check({ rollSize: 0 }, 'paper').status, 'skip');
    assert.equal(check({ printer: 'paper' }, 'paper').status, 'skip');
  });

  test('uploads that are only on their way are fine', () => {
    assert.deepEqual(check({ uploads: 4 }, 'uploads'), { id: 'uploads', status: 'ok', n: 4 });
    assert.deepEqual(check({ uploads: 4, uploadsFailing: true }, 'uploads'), { id: 'uploads', status: 'warn', n: 4, fix: 'upload' });
  });
  test('photos that are only in memory matter more than a full disk', () => {
    assert.deepEqual(check({ inMemory: 2, freeMb: 5 }, 'storage'), { id: 'storage', status: 'fail', tag: 'memory', n: 2 });
    assert.equal(check({ freeMb: DISK_LOW_MB - 1 }, 'storage').tag, 'low');
    assert.equal(check({ freeMb: null }, 'storage').status, 'ok');
  });
  test('clock, speed and a new version', () => {
    assert.deepEqual(problems({ clockOff: 4 }), []);
    assert.deepEqual(problems({ clockOff: 5, slow: [{ spot: 'qr', ms: 4_000 }], updateReady: true }), ['clock', 'speed', 'update']);
    assert.equal(check({ slow: [{ spot: 'qr', ms: 4_000 }] }, 'speed').tag, 'qr');
  });
});

describe('words', () => {
  /** Every problem there is. */
  const all: Check[] = [
    { network: false, website: false },
    { website: false },
    { cloud: false },
    { service: false },
    { service: false, desktop: false },
    { canon: 'stuck' },
    { canon: 'none' },
    ...(['denied', 'inUse', 'none'] as const).map((webcam) => ({ wantsCanon: false, webcam })),
    { service: false, blocked: true },
    ...(['paper', 'stopped', 'offline', 'missing', 'driver'] as const).map((printer) => ({ printer })),
    { sheetsUsed: 690 },
    { sheetsUsed: 700 },
    { owedPrints: 1 },
    { uploads: 1, uploadsFailing: true },
    { sales: 1 },
    { settings: 1 },
    { inMemory: 1 },
    { freeMb: 1 },
    { clockOff: 9 },
    ...(['tap', 'photo', 'qr'] as const).map((spot) => ({ slow: [{ spot, ms: 9_000 }] })),
    { updateReady: true },
  ].flatMap((over) => diagnose(booth(over as Partial<Snapshot>)).filter(isProblem));
  // The dashboard says this of a photobox that doesn't answer.
  all.push({ id: 'internet', status: 'fail', tag: 'away' });

  test('say what is wrong in both languages, with the number in place', () => {
    for (const lang of ['en', 'id'] as const) {
      for (const c of all) {
        const says = checkSays(c, lang);
        assert.notEqual(says, checkSays({ id: c.id, status: 'ok' }, lang), `${c.id}.${c.tag} has no words`);
        assert.ok(!says.includes('{n}'));
      }
      for (const id of CHECK_IDS) assert.ok(checkTitle(id, lang));
    }
  });
  test('leave nobody without something to do: steps, or a button', () => {
    for (const c of all) assert.ok(isStaffFix(c.fix) || checkSteps(c, 'en').length > 0, `${c.id}.${c.tag}`);
    for (const c of all) if (isStaffFix(c.fix)) assert.ok(staffFixLabel(c.fix, 'id'));
    for (const c of all) assert.equal(checkSteps(c, 'en').length, checkSteps(c, 'id').length);
  });
  test('send nobody to the staff menu before there is one', () => {
    for (const c of all) for (const lang of ['en', 'id'] as const) assert.ok(!checkSteps(c, lang, false).some((s) => /(di|in) Settings|Exit|menu/.test(s)), `${c.id}.${c.tag}`);
    assert.equal(checkSteps(check({ printer: 'missing' }, 'printer'), 'en').length, 3);
    assert.equal(checkSteps(check({ printer: 'missing' }, 'printer'), 'en', false).length, 2);
  });
  test('open the computer’s own settings only where the steps lead there', () => {
    const doors: Record<string, Door> = Object.fromEntries(all.flatMap((c) => (doorOf(c) ? [[c.tag ? `${c.id}.${c.tag}` : c.id, doorOf(c)!]] : [])));
    for (const door of Object.values(doors)) for (const lang of ['en', 'id'] as const) assert.ok(doorLabel(door, lang));
    assert.deepEqual(doors, { 'internet.none': 'wifi', 'internet.blocked': 'signin', 'camera.denied': 'camera', 'printer.missing': 'printers', 'printer.driver': 'driver', clock: 'clock' });
  });
  test('read well with a number of one', () => {
    // A clock counts from five minutes, and a roll that isn't low from thirty sheets.
    const counted = all.filter((c) => c.n !== undefined && c.id !== 'clock' && c.tag !== 'left');
    assert.ok(counted.length > 5);
    for (const c of counted) assert.doesNotMatch(checkSays({ ...c, n: 1 }, 'en'), /\b1 [a-z]+s\b/, `${c.id}.${c.tag}`);
  });
  test('a good check says so, or what still waits', () => {
    assert.equal(checkSays({ id: 'internet', status: 'ok' }, 'en'), 'Works');
    assert.equal(checkSays({ id: 'uploads', status: 'ok', n: 3 }, 'en'), '3 being sent');
    assert.equal(checkSays(check({}, 'camera'), 'en'), 'Works: Canon');
    assert.equal(checkSays(check({ canon: 'none', hadCanon: false, webcam: 'ready' }, 'camera'), 'id'), 'Berfungsi: webcam');
    assert.equal(checkSays({ id: 'paper', status: 'ok', tag: 'left', n: 600 }, 'id'), 'Sisa sekitar 600 lembar');
  });
  test('a message for whoever stands at the booth has the problems with their steps, and nothing else', () => {
    const text = problemMessage('Mall 1', diagnose(booth({ printer: 'paper', owedPrints: 2 })), 'id');
    const [name, printer, prints, ...rest] = text.split('\n\n');
    assert.equal(name, 'Mall 1');
    assert.match(printer, /^Printer: Kertas atau ribbon printer habis.*\n1\. Buka printer.*\n2\. .*\n3\. /);
    assert.match(prints, /^Cetakan: .*2/);
    assert.deepEqual(rest, []);
  });
  test('a fix is the booth’s or a person’s, never both', () => {
    assert.ok(isAutoFix('sync') && !isStaffFix('sync'));
    assert.ok(isStaffFix('newPaper') && !isAutoFix('newPaper'));
    assert.ok(!isAutoFix(undefined) && !isStaffFix(undefined));
  });
});

describe('fixing', () => {
  /** A booth whose problems go away with the right fix. */
  const pretend = (state: Partial<Snapshot>, heals: Partial<Record<AutoFix, Partial<Snapshot>>>) => {
    const ran: AutoFix[] = [];
    let now = booth(state);
    return {
      ran,
      look: async () => diagnose(now),
      run: async (fix: AutoFix) => {
        ran.push(fix);
        now = { ...now, ...heals[fix] };
      },
    };
  };

  test('the service goes first, then what it uncovers', async () => {
    const b = pretend(
      { service: false, canon: 'none', printer: 'missing', sales: 2 },
      { restartService: { service: true, canon: 'ready', printer: 'stopped' }, resumePrinter: { printer: 'ready' }, send: { sales: 0 } }
    );
    const report = await repair(b.look, b.run);
    assert.deepEqual(b.ran, ['restartService', 'resumePrinter', 'send']);
    assert.deepEqual(report.fixed.sort(), ['printer', 'sales', 'service']);
    assert.ok(!report.checks.some(isProblem));
  });
  test('each fix runs once, and what is left is still a problem', async () => {
    const b = pretend({ canon: 'stuck', webcam: 'none' }, {});
    const report = await repair(b.look, b.run);
    assert.deepEqual(b.ran, ['restartCamera']);
    assert.deepEqual(report.tried, ['restartCamera']);
    assert.deepEqual(report.fixed, []);
    assert.deepEqual(report.checks.filter(isProblem).map((c) => c.id), ['camera']);
  });
  test('a fix that breaks off doesn’t stop the others', async () => {
    const b = pretend({ printer: 'stopped', settings: 1 }, { sync: { settings: 0 } });
    const report = await repair(b.look, async (fix) => (fix === 'resumePrinter' ? Promise.reject(new Error('gone')) : b.run(fix)));
    assert.deepEqual(report.fixed, ['settings']);
  });
  test('nothing that needs a person, or stops the booth, runs by itself', async () => {
    const b = pretend({ printer: 'paper', sheetsUsed: 700, owedPrints: 2, slow: [{ spot: 'tap', ms: 900 }], updateReady: true }, {});
    assert.deepEqual((await repair(b.look, b.run)).tried, []);
  });
});

describe('a booth nobody looks after', () => {
  const minute = 60_000;
  test('gives a problem a minute to pass, then tries less and less often', () => {
    const plan = new SelfRepair();
    const turns: number[] = [];
    for (let m = 0; m <= 60; m++) if (plan.due(['restartCamera'], m * minute).length) turns.push(m);
    assert.deepEqual(turns, [1, 3, 8, 23, 38, 53]);
  });
  test('starts over once the problem was gone', () => {
    const plan = new SelfRepair();
    plan.due(['restartCamera'], 0);
    assert.deepEqual(plan.due(['restartCamera'], minute), ['restartCamera']);
    assert.deepEqual(plan.due([], 2 * minute), []);
    assert.deepEqual(plan.due(['restartCamera'], 3 * minute), []);
    assert.deepEqual(plan.due(['restartCamera'], 4 * minute), ['restartCamera']);
  });
  test('only looks at the camera and the printer', () => {
    const { service, canon, printer, webcam, ...rest } = booth();
    assert.deepEqual(autoFixes(checkHardware({ ...rest, service, webcam, canon: 'stuck', printer: 'stopped' })), ['restartCamera', 'resumePrinter']);
    assert.deepEqual(autoFixes(checkHardware({ ...rest, service, webcam, canon, printer })), []);
  });
});
