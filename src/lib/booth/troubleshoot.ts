/**
 * Self-service troubleshooting for a photobox: it looks at what the booth can
 * see about itself and says, in plain terms, what is wrong and what will fix it
 * — so staff at the venue can put common problems right in a few taps instead of
 * waiting for a technical team.
 *
 * This module is the brain: it turns a {@link Snapshot} of the booth's state
 * into a ranked list of {@link Check}s, each with an optional {@link FixId} the
 * booth knows how to run. It is pure — no browser, Firebase, daemon or React —
 * so unit tests feed it snapshots directly, and the risky parts (gathering the
 * snapshot, running a fix) live in client modules that call into here.
 */
import type { PrinterState } from '../hardware/daemon-client.ts';

/** How a check turned out. `skip` means the check did not apply (e.g. no daemon to ask). */
export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip';

/** The things the booth can try to put right itself. Mapped to real actions in fixes.ts. */
export type FixId =
  | 'recheck' // look again (internet, cloud, printer)
  | 'syncClock' // compare this computer's clock with the server again
  | 'resync' // push and pull booth settings
  | 'retryUploads' // try the waiting photo uploads now
  | 'flushOutbox' // send sales, bypasses and voucher uses kept offline
  | 'restartCamera' // restart the camera session in the hardware service
  | 'restartService' // restart the whole hardware service (camera + printer bridge)
  | 'clearPrintJobs' // clear a stuck print queue
  | 'retryPrints' // reprint the prints the booth still owes
  | 'freeSpace' // drop photos that are already uploaded or expired
  | 'persistStorage' // ask the browser to keep this booth's storage
  | 'installUpdate' // install a downloaded app update (restarts the booth)
  | 'openPairing' // pair this computer with a booth again
  | 'paperReloaded'; // staff changed the paper; reset the prints-left counter

export type CheckId =
  | 'internet'
  | 'cloud'
  | 'clock'
  | 'pairing'
  | 'settings'
  | 'camera'
  | 'service'
  | 'printer'
  | 'paper'
  | 'uploads'
  | 'outbox'
  | 'failedPrints'
  | 'storage'
  | 'pin'
  | 'update';

export interface Check {
  id: CheckId;
  status: CheckStatus;
  /** The fix the booth can run for this, if any. */
  fix?: FixId;
  /** A number the label needs, e.g. how many uploads wait or prints remain. */
  n?: number;
  /** A specific sub-reason the label can key on, e.g. the printer state. */
  tag?: string;
}

/** What the booth can observe about itself right now. Gathered by the client; see snapshot() in fixes.ts. */
export interface Snapshot {
  /** The browser reports a network connection. */
  online: boolean;
  /** Milliseconds this computer's clock is off from the server, if known. */
  clockOffsetMs: number | null;
  /** A booth is paired with this computer. */
  paired: boolean;
  /** This booth's own record could be read from the cloud. Null when there is no cloud (demo). */
  cloudReachable: boolean | null;
  /** Settings changed here that have not reached the cloud yet. */
  settingsPending: number;
  /** Running inside the desktop app, so a hardware service is expected. */
  isElectron: boolean;
  /** The hardware service answered. Null when none is expected (plain browser). */
  serviceReachable: boolean | null;
  /** Printing is turned on for this booth. */
  printEnabled: boolean;
  printer: PrinterState | 'off';
  camera: {
    preferDslr: boolean;
    /** The DSLR is connected. Null when not asked (no service) or not using a DSLR. */
    dslrConnected: boolean | null;
    webcamCount: number;
  };
  /** Finished sessions still waiting to upload. */
  uploadsWaiting: number;
  /** The last upload attempt failed (not merely offline). */
  uploadsStuck: boolean;
  /** Sales, bypasses and voucher uses kept on this computer, not yet in the cloud. */
  outboxWaiting: number;
  /** Prints the booth still owes after a failure. */
  failedPrints: number;
  storage: {
    /** The browser promised to keep this booth's storage. Null when it can't say. */
    persisted: boolean | null;
    /** Share of the storage quota in use, 0–1. Null when the browser can't estimate. */
    usageRatio: number | null;
  };
  /** A PIN or at least one staff member exists, so the staff pad can open. */
  hasPin: boolean;
  /** A prints-per-roll figure staff set, so paper can be predicted. 0 means off. */
  rollSize: number;
  /** Prints made since staff last said they changed the paper. */
  printsSinceReload: number;
  /** A downloaded app update is waiting to install. */
  updateReady: boolean;
}

/** When the clock is off by more than this, stored times and codes start to look wrong. */
export const CLOCK_WARN_MS = 60_000;
export const CLOCK_FAIL_MS = 5 * 60_000;
/** Storage this full risks a write failing mid-session. */
export const STORAGE_WARN_RATIO = 0.9;
/** Warn staff to have paper ready when fewer than this many prints remain. */
export const PAPER_WARN_PRINTS = 30;

/** Prints left on the roll and whether to warn, from the per-roll figure and prints since the last change. 0 roll size = off. */
export function estimatePaper(rollSize: number, printsSinceReload: number): { remaining: number; status: Extract<CheckStatus, 'ok' | 'warn' | 'fail'> } | null {
  if (!Number.isFinite(rollSize) || rollSize <= 0) return null;
  const remaining = Math.max(0, Math.round(rollSize) - Math.max(0, Math.round(printsSinceReload)));
  const status = remaining <= 0 ? 'fail' : remaining <= PAPER_WARN_PRINTS ? 'warn' : 'ok';
  return { remaining, status };
}

const rank: Record<CheckStatus, number> = { fail: 0, warn: 1, ok: 2, skip: 3 };
/** A stable tie-break so the list reads top-to-bottom in a sensible order. */
const order: CheckId[] = ['internet', 'cloud', 'service', 'pairing', 'camera', 'printer', 'paper', 'clock', 'settings', 'uploads', 'outbox', 'failedPrints', 'storage', 'update', 'pin'];

/**
 * Every check for a booth, worst first. A healthy, fully set-up booth still
 * returns a row per check, all `ok` or `skip`, so staff can see it looked.
 */
export function diagnose(s: Snapshot): Check[] {
  const checks: Check[] = [];
  const add = (id: CheckId, status: CheckStatus, extra: Omit<Check, 'id' | 'status'> = {}) => checks.push({ id, status, ...extra });

  // Internet: everything cloud-shaped depends on it.
  add('internet', s.online ? 'ok' : 'fail', s.online ? {} : { fix: 'recheck' });

  // Cloud reachability (only meaningful online, and only with a cloud at all).
  if (s.cloudReachable === null) add('cloud', 'skip');
  else if (!s.online) add('cloud', 'skip');
  else add('cloud', s.cloudReachable ? 'ok' : 'fail', s.cloudReachable ? {} : { fix: 'recheck' });

  // Hardware service (desktop app only).
  if (!s.isElectron || s.serviceReachable === null) add('service', 'skip');
  else add('service', s.serviceReachable ? 'ok' : 'fail', s.serviceReachable ? {} : { fix: 'restartService' });

  // Pairing.
  add('pairing', s.paired ? 'ok' : 'fail', s.paired ? {} : { fix: 'openPairing' });

  // Camera: only worth flagging when the service is actually reachable to ask.
  if (s.serviceReachable === false) {
    add('camera', 'skip');
  } else if (s.camera.preferDslr) {
    if (s.camera.dslrConnected === null) add('camera', 'skip');
    else add('camera', s.camera.dslrConnected ? 'ok' : 'warn', s.camera.dslrConnected ? {} : { fix: 'restartCamera', tag: 'dslr' });
  } else {
    add('camera', s.camera.webcamCount > 0 ? 'ok' : 'warn', s.camera.webcamCount > 0 ? {} : { tag: 'webcam' });
  }

  // Printer.
  if (!s.printEnabled) add('printer', 'skip');
  else if (s.printer === 'ready') add('printer', 'ok');
  else if (s.printer === 'paper') add('printer', 'fail', { tag: 'paper', fix: 'recheck' });
  else if (s.printer === 'stopped') add('printer', 'fail', { tag: 'stopped', fix: 'clearPrintJobs' });
  else if (s.printer === 'offline') add('printer', 'fail', { tag: 'offline', fix: 'restartService' });
  else add('printer', 'fail', { tag: 'missing', fix: 'restartService' }); // 'missing' or 'off' while enabled

  // Paper left (predictive), only when printing and a roll size is set.
  const paper = s.printEnabled ? estimatePaper(s.rollSize, s.printsSinceReload) : null;
  if (!paper) add('paper', 'skip');
  else add('paper', paper.status, { n: paper.remaining, fix: paper.status === 'ok' ? undefined : 'paperReloaded' });

  // Clock.
  if (s.clockOffsetMs === null) add('clock', 'skip');
  else {
    const off = Math.abs(s.clockOffsetMs);
    add('clock', off >= CLOCK_FAIL_MS ? 'fail' : off >= CLOCK_WARN_MS ? 'warn' : 'ok', off >= CLOCK_WARN_MS ? { fix: 'syncClock', n: Math.round(off / 1000) } : {});
  }

  // Settings waiting to sync.
  if (s.settingsPending > 0 && s.online) add('settings', 'warn', { n: s.settingsPending, fix: 'resync' });
  else add('settings', 'ok');

  // Uploads waiting.
  if (s.uploadsWaiting === 0) add('uploads', 'ok');
  else if (s.uploadsStuck) add('uploads', 'warn', { n: s.uploadsWaiting, fix: 'retryUploads' });
  else add('uploads', 'ok', { n: s.uploadsWaiting });

  // Offline sales/bypasses/voucher uses.
  if (s.outboxWaiting > 0 && s.online) add('outbox', 'warn', { n: s.outboxWaiting, fix: 'flushOutbox' });
  else add('outbox', 'ok', s.outboxWaiting > 0 ? { n: s.outboxWaiting } : {});

  // Prints still owed.
  add('failedPrints', s.failedPrints > 0 ? 'warn' : 'ok', s.failedPrints > 0 ? { n: s.failedPrints, fix: 'retryPrints' } : {});

  // Storage pressure.
  const ratio = s.storage.usageRatio;
  if (ratio !== null && ratio >= STORAGE_WARN_RATIO) add('storage', 'warn', { n: Math.round(ratio * 100), fix: 'freeSpace' });
  else if (s.storage.persisted === false) add('storage', 'warn', { tag: 'notPersisted', fix: 'persistStorage' });
  else add('storage', 'ok');

  // App update ready.
  add('update', s.updateReady ? 'warn' : 'ok', s.updateReady ? { fix: 'installUpdate' } : {});

  // No way for staff to get in.
  add('pin', s.hasPin ? 'ok' : 'warn');

  return checks.sort((a, b) => rank[a.status] - rank[b.status] || order.indexOf(a.id) - order.indexOf(b.id));
}

export interface Summary {
  fail: number;
  warn: number;
  ok: number;
  /** The worst status present, ignoring skipped checks. 'ok' when all good. */
  worst: Extract<CheckStatus, 'ok' | 'warn' | 'fail'>;
  /** Nothing needs attention. */
  healthy: boolean;
  /** Fixes the booth could run, in the order "Fix common problems" would. */
  fixable: FixId[];
}

/**
 * Fixes that "Fix common problems" runs by itself, in order. Left out on purpose:
 * installing an update (restarts the booth), pairing (needs a code), and marking
 * paper reloaded (a human changes the paper) — those stay one deliberate tap.
 */
const AUTO_FIXES: FixId[] = ['recheck', 'syncClock', 'resync', 'flushOutbox', 'retryUploads', 'restartService', 'restartCamera', 'clearPrintJobs', 'freeSpace', 'persistStorage'];

/** Whether a fix is safe to run as part of one-tap "Fix common problems". */
export const isAutoFix = (fix: FixId): boolean => AUTO_FIXES.includes(fix);

export function summarize(checks: Check[]): Summary {
  const fail = checks.filter((c) => c.status === 'fail').length;
  const warn = checks.filter((c) => c.status === 'warn').length;
  const ok = checks.filter((c) => c.status === 'ok').length;
  const worst = fail ? 'fail' : warn ? 'warn' : 'ok';
  // Unique fixes, kept in AUTO_FIXES order, only the ones that are safe to automate.
  const wanted = new Set(checks.map((c) => c.fix).filter((f): f is FixId => !!f && isAutoFix(f)));
  const fixable = AUTO_FIXES.filter((f) => wanted.has(f));
  return { fail, warn, ok, worst, healthy: fail === 0 && warn === 0, fixable };
}
