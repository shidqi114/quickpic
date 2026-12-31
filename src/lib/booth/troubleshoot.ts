/**
 * What a booth can find wrong with itself, and what it can do about it.
 * fixes.ts looks at the booth and runs the fixes; troubleshootText.ts has the words.
 * Pure module: unit tests import it directly.
 */
import type { PrinterState } from '../hardware/daemon-client.ts';
import type { Spot } from '../perf.ts';

export const CHECK_STATUSES = ['ok', 'warn', 'fail', 'skip'] as const;
/** 'fail': guests notice. 'warn': they will, or something waits. 'skip': this booth doesn't use it. */
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export const CHECK_IDS = ['internet', 'cloud', 'service', 'camera', 'printer', 'paper', 'prints', 'uploads', 'sales', 'settings', 'storage', 'clock', 'speed', 'update'] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** Fixes the booth runs by itself: they lose nothing and need no hands. */
export const AUTO_FIXES = ['restartService', 'restartCamera', 'resumePrinter', 'sync', 'upload', 'send'] as const;
export type AutoFix = (typeof AUTO_FIXES)[number];
export const STAFF_FIXES = ['newPaper', 'openSessions', 'reload', 'install'] as const;
/** What takes a person standing at the booth. */
export type StaffFix = (typeof STAFF_FIXES)[number];

export interface Check {
  id: CheckId;
  status: CheckStatus;
  /** What exactly, such as the state of the printer. */
  tag?: string;
  /** The number that goes with it: sheets left, photos waiting. */
  n?: number;
  fix?: AutoFix | StaffFix;
}

/** 'stuck': it is on the USB cable, but gives no picture. */
export type CanonState = 'ready' | 'stuck' | 'none';
export type WebcamState = 'ready' | 'denied' | 'inUse' | 'none';

export interface Hardware {
  /** In the desktop app, which starts the camera and printer service. */
  desktop: boolean;
  /** The desktop app can start the service again. */
  canRestart: boolean;
  /** The service answers. */
  service: boolean;
  printing: boolean;
  printer: PrinterState;
  /** The booth may use a Canon. */
  wantsCanon: boolean;
  canon: CanonState;
  /** A Canon has worked on this computer before. */
  hadCanon: boolean;
  /** Null when it wasn't tried. */
  webcam: WebcamState | null;
}

export interface Snapshot extends Hardware {
  /** This computer is on a network. */
  network: boolean;
  /** QuickPic's website answers. */
  website: boolean;
  /** The database answers. Null in the demo, which has none. */
  cloud: boolean | null;
  /** 4x6 sheets on a roll, or 0 when nobody counts them. */
  rollSize: number;
  sheetsUsed: number;
  /** Guests of today whose print failed. */
  owedPrints: number;
  /** Sessions with files that aren't online. */
  uploads: number;
  /** The last upload failed. */
  uploadsFailing: boolean;
  /** Sales, Bypasses and voucher uses the cloud doesn't have. */
  sales: number;
  /** Settings changed here that the cloud doesn't have. */
  settings: number;
  /** Sessions this computer couldn't store: they are gone when it is switched off. */
  inMemory: number;
  /** Room left for photos, or null when the browser can't tell. */
  freeMb: number | null;
  /** How far the clock is off, in minutes. */
  clockOff: number;
  /** Where the booth is slow, the worst first. */
  slow: Array<{ spot: Spot; ms: number }>;
  updateReady: boolean;
}

/** About an hour of a busy booth. */
export const PAPER_LOW = 30;
export const DISK_LOW_MB = 300;
/** QuickPic counts with the right time by itself. The computer's own clock only matters once it is this far off. */
export const CLOCK_OFF_MINUTES = 5;

const ok = (id: CheckId, more: Omit<Check, 'id' | 'status'> = {}): Check => ({ id, status: 'ok', ...more });
const skip = (id: CheckId): Check => ({ id, status: 'skip' });

function camera(s: Hardware): Check {
  const id = 'camera';
  const canon = s.wantsCanon && s.service;
  if (canon && s.canon === 'ready') return ok(id);
  // The webcam steps in for a Canon, so guests can go on.
  const status = s.webcam === 'ready' ? 'warn' : 'fail';
  if (canon && s.canon === 'stuck') return { id, status, tag: 'stuck', fix: 'restartCamera' };
  if (canon && s.hadCanon) return { id, status, tag: 'gone' };
  if (s.webcam === 'ready') return ok(id);
  // Whether there is a Canon is not known without the service, which has a line of its own.
  if (!s.webcam || (s.wantsCanon && s.desktop && !s.service)) return skip(id);
  return { id, status: 'fail', tag: s.webcam };
}

/** The checks that need no internet and cost nothing, so the booth can repeat them all day. */
export function checkHardware(s: Hardware): Check[] {
  const service = (): Check => {
    if (s.service) return ok('service');
    // In a browser there is no service to expect, unless the booth has to print.
    if (!s.desktop) return s.printing ? { id: 'service', status: 'fail', tag: 'browser' } : skip('service');
    if (!s.printing && !s.wantsCanon) return skip('service');
    return { id: 'service', status: 'fail', tag: 'down', ...(s.canRestart ? { fix: 'restartService' } : {}) };
  };
  const printer = (): Check => {
    if (!s.printing || !s.service) return skip('printer');
    if (s.printer === 'ready') return ok('printer');
    const fix = ({ stopped: 'resumePrinter', paper: 'newPaper' } as const)[s.printer as string];
    return { id: 'printer', status: 'fail', tag: s.printer, ...(fix ? { fix } : {}) };
  };
  return [service(), camera(s), printer()];
}

function paper(s: Snapshot): Check {
  // Once the printer says that it is empty, the count has nothing to add.
  if (!s.printing || s.rollSize <= 0 || s.printer === 'paper') return skip('paper');
  const n = Math.max(0, s.rollSize - s.sheetsUsed);
  // Only a count: whether the paper is really out, the printer says.
  return { id: 'paper', status: n > PAPER_LOW ? 'ok' : 'warn', tag: n === 0 ? 'out' : n > PAPER_LOW ? 'left' : 'low', n, fix: 'newPaper' };
}

function storage(s: Snapshot): Check {
  if (s.inMemory > 0) return { id: 'storage', status: 'fail', tag: 'memory', n: s.inMemory };
  if (s.freeMb !== null && s.freeMb < DISK_LOW_MB) return { id: 'storage', status: 'warn', tag: 'low', n: s.freeMb };
  return ok('storage');
}

const RANK: Record<CheckStatus, number> = { fail: 0, warn: 1, ok: 2, skip: 3 };

/** Every check, the worst first. */
export function diagnose(s: Snapshot): Check[] {
  /** What waits for the internet is no problem of its own while there is none. */
  const waiting = (id: CheckId, n: number, fix: AutoFix, stuck = true): Check => (n > 0 && stuck && s.website ? { id, status: 'warn', n, fix } : ok(id, n > 0 ? { n } : {}));
  const checks: Check[] = [
    s.website ? ok('internet') : { id: 'internet', status: 'fail', tag: s.network ? 'blocked' : 'none' },
    s.cloud === null || !s.website ? skip('cloud') : s.cloud ? ok('cloud') : { id: 'cloud', status: 'warn' },
    ...checkHardware(s),
    paper(s),
    s.owedPrints > 0 ? { id: 'prints', status: 'warn', n: s.owedPrints, fix: 'openSessions' } : s.printing ? ok('prints') : skip('prints'),
    waiting('uploads', s.uploads, 'upload', s.uploadsFailing),
    waiting('sales', s.sales, 'send'),
    waiting('settings', s.settings, 'sync'),
    storage(s),
    s.clockOff >= CLOCK_OFF_MINUTES ? { id: 'clock', status: 'warn', n: s.clockOff } : ok('clock'),
    s.slow.length ? { id: 'speed', status: 'warn', tag: s.slow[0].spot, n: s.slow[0].ms, fix: 'reload' } : ok('speed'),
    s.updateReady ? { id: 'update', status: 'warn', fix: 'install' } : s.desktop ? ok('update') : skip('update'),
  ];
  return checks.sort((a, b) => RANK[a.status] - RANK[b.status] || CHECK_IDS.indexOf(a.id) - CHECK_IDS.indexOf(b.id));
}

export const isProblem = (c: Check) => c.status === 'fail' || c.status === 'warn';

/** What the booth can do by itself about these problems, each fix once. */
export function autoFixes(checks: Check[]): AutoFix[] {
  const wanted = checks.filter(isProblem).map((c) => c.fix);
  return AUTO_FIXES.filter((f) => wanted.includes(f));
}

export interface Report {
  checks: Check[];
  /** Problems that are gone now. */
  fixed: CheckId[];
  /** Everything that was tried. A problem that is still there takes a person. */
  tried: AutoFix[];
}

/**
 * Looks, tries every fix that may help, and looks again, until there is nothing new to try. Each fix
 * runs at most once. The camera and printer can't say anything before their service does, so it goes first.
 */
export async function repair(look: () => Promise<Check[]>, run: (fix: AutoFix) => Promise<unknown>): Promise<Report> {
  const tried: AutoFix[] = [];
  const problems = new Set<CheckId>();
  for (;;) {
    const checks = await look();
    const fixes = autoFixes(checks).filter((f) => !tried.includes(f));
    if (!fixes.length) {
      return { checks, tried, fixed: checks.filter((c) => problems.has(c.id) && !isProblem(c)).map((c) => c.id) };
    }
    checks.filter(isProblem).forEach((c) => problems.add(c.id));
    const now: AutoFix[] = fixes[0] === 'restartService' ? ['restartService'] : fixes;
    tried.push(...now);
    await Promise.all(now.map((f) => run(f).catch((err) => console.warn('Fix failed:', f, err))));
  }
}

/** A problem may pass by itself at first. After that the booth tries less and less often: some take a person. */
const WAITS_MINUTES = [1, 2, 5, 15];

/** Decides when a booth that nobody looks after tries a fix. */
export class SelfRepair {
  private readonly known = new Map<AutoFix, { tries: number; since: number }>();

  /** The fixes whose turn it is, out of all that are needed now. One that isn't needed any more starts over. */
  due(needed: AutoFix[], now: number): AutoFix[] {
    for (const fix of [...this.known.keys()]) if (!needed.includes(fix)) this.known.delete(fix);
    return needed.filter((fix) => {
      const seen = this.known.get(fix);
      const wait = WAITS_MINUTES[Math.min(seen?.tries ?? 0, WAITS_MINUTES.length - 1)] * 60_000;
      // A timer can be a little early.
      const turn = seen !== undefined && now - seen.since >= wait - 5_000;
      if (!seen || turn) this.known.set(fix, { tries: seen ? seen.tries + 1 : 0, since: now });
      return turn;
    });
  }
}
