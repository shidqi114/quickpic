'use client';

/**
 * The hands of the troubleshooter: it gathers a {@link Snapshot} of the booth
 * from the browser, the hardware service and the cloud, and runs the
 * {@link FixId}s that troubleshoot.ts decides on. Everything risky lives here,
 * behind small, well-bounded calls, so the diagnosis engine stays pure.
 *
 * Nothing here throws: a fix reports whether it worked, and a probe that fails
 * is simply reported as unavailable, so the troubleshoot screen never crashes
 * the booth.
 */
import { checkClock, clockOffset, timeNow } from '@/lib/clock';
import { localStore, storeOf } from '@/lib/cloud';
import { electron } from '@/lib/booth/electron';
import { isExpired } from '@/lib/guestGallery';
import { measure } from '@/lib/perf';
import { fetchPrinterStatus } from '@/lib/hardware/daemon-client';
import { flushUnsent, readCachedFields, type BoothDoc, type LocalPairing } from './repo';
import { pendingFields, toFields, type BoothConfig } from './settings';
import { failedPrints, printsSinceReload, resetPrintsSinceReload } from './sessionNotes';
import type { FixId, Snapshot } from './troubleshoot';
import { dropWaiting, waitingIds, waitingSession } from './waiting';

/** Callbacks only the kiosk page can provide, so a fix can reach the running hooks. */
export interface FixActions {
  /** Push and pull booth settings now (the page's settings sync). */
  resync?: () => void | Promise<void>;
  /** Nudge the upload loop to try the waiting sessions again. */
  retryUploads?: () => void;
  /** Install a downloaded app update (restarts the booth). */
  installUpdate?: () => void | Promise<void>;
  /** Leave to the pairing screen. */
  pair?: () => void;
  /** Open the Sessions screen, where owed prints are reprinted. */
  openSessions?: () => void;
}

export interface FixContext {
  pairing: LocalPairing;
  config: BoothConfig;
  booth: BoothDoc | null;
  actions?: FixActions;
}

const race = <T>(ms: number, work: Promise<T>, fallback: T): Promise<T> =>
  Promise.race([work.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

/** Quietly asks the hardware service if it is alive. Returns null when none is expected. */
async function pingService(daemonUrl: string, expected: boolean): Promise<boolean | null> {
  if (!expected) return null;
  try {
    const res = await fetch(`${daemonUrl}/`, { signal: AbortSignal.timeout(3_000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Whether the connected Canon reports itself ready. Null when not asked. */
async function dslrConnected(daemonUrl: string, ask: boolean): Promise<boolean | null> {
  if (!ask) return null;
  try {
    const res = await fetch(`${daemonUrl}/camera/status`, { signal: AbortSignal.timeout(4_000) });
    const data = res.ok ? await res.json() : null;
    return Boolean(data?.connected);
  } catch {
    return null;
  }
}

async function countWebcams(): Promise<number> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'videoinput').length;
  } catch {
    return 0;
  }
}

async function storageState(): Promise<Snapshot['storage']> {
  const s = navigator.storage;
  let persisted: boolean | null = null;
  let usageRatio: number | null = null;
  try {
    if (s?.persisted) persisted = await s.persisted();
    if (s?.estimate) {
      const { usage, quota } = await s.estimate();
      if (typeof usage === 'number' && typeof quota === 'number' && quota > 0) usageRatio = usage / quota;
    }
  } catch {
    /* the browser won't say; leave unknown */
  }
  return { persisted, usageRatio };
}

async function outboxWaiting(ownerId: string): Promise<number> {
  const local = localStore();
  const cols = ['transactions', 'bypassLog', 'voucherUses'] as const;
  let n = 0;
  for (const col of cols) {
    const rows = await local.list(col, [['ownerId', ownerId]]).catch(() => []);
    n += rows.length;
  }
  return n;
}

/** Whether this booth's own record can still be read from the cloud. Null in the demo (no cloud). */
async function cloudReachable(boothId: string, online: boolean): Promise<boolean | null> {
  const store = storeOf('firestore');
  if (store.kind === 'local') return null;
  if (!online) return null;
  return race(4_000, store.get(`booths/${boothId}`).then(() => true), false);
}

/** What the troubleshoot screen passes to the kiosk page only it knows. */
export interface LiveState {
  uploadsStuck: boolean;
  updateReady: boolean;
  hasStaff: boolean;
}

/** Looks the booth over and returns a snapshot the diagnosis engine can read. */
export async function snapshot(ctx: FixContext, live: LiveState): Promise<Snapshot> {
  const { pairing, config, booth } = ctx;
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  const isElectron = !!electron();
  const { daemonUrl } = config;

  // A fresh clock comparison, so the clock check means something.
  await checkClock().catch(() => {});

  const [service, dslr, webcamCount, storage, outbox, cloud] = await Promise.all([
    pingService(daemonUrl, isElectron),
    dslrConnected(daemonUrl, config.preferDslr && isElectron),
    countWebcams(),
    storageState(),
    outboxWaiting(pairing.ownerId),
    cloudReachable(pairing.boothId, online),
  ]);

  const printer = config.printEnabled ? (await fetchPrinterStatus(daemonUrl, config.printerName)).state : ('off' as const);
  const pending = booth ? Object.keys(pendingFields(readCachedFields(pairing.boothId), toFields(booth.fields))).length : 0;

  return {
    online,
    clockOffsetMs: online ? clockOffset() : null,
    paired: true,
    cloudReachable: cloud,
    settingsPending: pending,
    isElectron,
    serviceReachable: service,
    printEnabled: config.printEnabled,
    printer,
    camera: { preferDslr: config.preferDslr, dslrConnected: dslr, webcamCount },
    uploadsWaiting: (await waitingIds()).length,
    uploadsStuck: live.uploadsStuck,
    outboxWaiting: outbox,
    failedPrints: Object.keys(failedPrints()).length,
    storage,
    hasPin: config.pin !== '' || live.hasStaff,
    rollSize: config.rollSize,
    printsSinceReload: printsSinceReload(pairing.boothId),
    updateReady: live.updateReady,
  };
}

/** Gathers a snapshot under the troubleshoot.scan response-time budget. */
export const scan = (ctx: FixContext, live: LiveState): Promise<Snapshot> => measure('troubleshoot.scan', () => snapshot(ctx, live));

export interface FixOutcome {
  ok: boolean;
  /** When a fix can't be done here (needs the desktop app, or a human), why. */
  reason?: 'needsApp' | 'offline' | 'unreachable' | 'manual';
}

const ok: FixOutcome = { ok: true };

/** POSTs to the local hardware service, returning whether it accepted. Never throws. */
async function tellService(daemonUrl: string, path: string): Promise<boolean> {
  try {
    const res = await fetch(`${daemonUrl}${path}`, { method: 'POST', signal: AbortSignal.timeout(8_000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Drops photos the booth no longer needs to keep: sessions already past their online life. */
async function freeSpace(): Promise<FixOutcome> {
  const now = timeNow();
  for (const id of await waitingIds()) {
    const session = await waitingSession(id).catch(() => undefined);
    // Only let go of what can no longer be uploaded anyway; never lose photos still on their way.
    if (session && isExpired(session, now)) await dropWaiting(id);
  }
  return ok;
}

/** Runs one fix. Safe to call for any {@link FixId}; the result says whether it took effect. */
export async function runFix(fix: FixId, ctx: FixContext): Promise<FixOutcome> {
  const { config, pairing, actions } = ctx;
  const bridge = electron();
  switch (fix) {
    case 'recheck':
      await checkClock().catch(() => {});
      return ok;
    case 'syncClock':
      await checkClock().catch(() => {});
      return navigator.onLine ? ok : { ok: false, reason: 'offline' };
    case 'resync':
      await actions?.resync?.();
      return ok;
    case 'retryUploads':
      actions?.retryUploads?.();
      return ok;
    case 'flushOutbox':
      await flushUnsent(pairing).catch(() => {});
      return ok;
    case 'restartCamera':
      return (await tellService(config.daemonUrl, '/camera/restart')) ? ok : { ok: false, reason: 'unreachable' };
    case 'restartService':
      if (bridge?.restartHardwareService) return { ok: await bridge.restartHardwareService().then(() => true).catch(() => false) };
      // No desktop shell to respawn the service: restarting the camera session is the best we can do here.
      return (await tellService(config.daemonUrl, '/camera/restart')) ? ok : { ok: false, reason: 'needsApp' };
    case 'clearPrintJobs':
      return (await tellService(config.daemonUrl, `/printer/clear?printer=${encodeURIComponent(config.printerName)}`)) ? ok : { ok: false, reason: 'unreachable' };
    case 'freeSpace':
      return freeSpace();
    case 'persistStorage':
      return { ok: await (navigator.storage?.persist?.() ?? Promise.resolve(false)).catch(() => false) };
    case 'paperReloaded':
      resetPrintsSinceReload(pairing.boothId);
      return ok;
    case 'installUpdate':
      await actions?.installUpdate?.();
      return ok;
    case 'retryPrints':
      actions?.openSessions?.();
      return { ok: true, reason: 'manual' };
    case 'openPairing':
      actions?.pair?.();
      return { ok: true, reason: 'manual' };
    default:
      return { ok: false };
  }
}

/** Runs the safe set of fixes for a snapshot, in order, and returns which ran. Under the fix-common budget. */
export function fixCommon(fixes: FixId[], ctx: FixContext): Promise<FixOutcome[]> {
  return measure('troubleshoot.fixCommon', async () => {
    const out: FixOutcome[] = [];
    for (const fix of fixes) out.push(await runFix(fix, ctx));
    return out;
  });
}
