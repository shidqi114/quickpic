// Troubleshoot's eyes and hands: looks at everything a booth depends on, and runs the fixes.
import { checkClock, clockOffset } from '@/lib/clock';
import { storeOf } from '@/lib/cloud';
import type { Raw } from '@/lib/clean';
import { canonState, fetchPrinterStatus, printTestSheet, restartCamera, resumePrinter, serviceAnswers, type PrinterInfo } from '@/lib/hardware/daemon-client';
import { slowSpots } from '@/lib/perf';
import { problemOf, within } from '@/lib/problem';
import { todaysSessions } from '@/lib/sessions';
import { electron } from './electron';
import { realPrinters } from './firstStart';
import { toBooth, type LocalPairing } from './pairing';
import { flushUnsent, readCachedFields, unsentCount } from './repo';
import { addSheets, dropJobs, failedPrints, paperChanged, sheetsUsed } from './sessionNotes';
import { pendingFields, type BoothConfig, type FieldMap } from './settings';
import type { AutoFix, Check, Report } from './checks';
import { checkHardware, diagnose, repair, type Hardware, type Snapshot } from './troubleshoot';
import type { useUploads } from './useUploads';
import { onlyInMemory, waitingIds } from './waiting';
import { webcamState } from './webcam';

/** What Troubleshoot needs from the running booth. */
export interface BoothNow {
  pairing: LocalPairing;
  config: BoothConfig;
  uploads: Pick<ReturnType<typeof useUploads>, 'retry' | 'failing'>;
  /** Sends the settings changed here and takes over the cloud's. */
  sync: () => Promise<void>;
  updateReady: boolean;
}

const CANON_SEEN = 'quickpic_canon_seen';

function canonSeen(now: boolean): boolean {
  try {
    if (now) localStorage.setItem(CANON_SEEN, '1');
    return localStorage.getItem(CANON_SEEN) !== null;
  } catch {
    return now;
  }
}

type Camera = Pick<Hardware, 'canon' | 'hadCanon' | 'webcam'>;
const NOT_LOOKED: Camera = { canon: 'none', hadCanon: false, webcam: null };

/** Looks at the camera. `tryIt` switches it on for a moment, so not while nobody asked for it. */
async function lookAtCamera({ daemonUrl, preferDslr }: BoothConfig, service: boolean, tryIt: boolean): Promise<Camera> {
  const canon = service && preferDslr ? await canonState(daemonUrl, tryIt) : 'none';
  return { canon, hadCanon: canonSeen(canon === 'ready'), webcam: tryIt && canon !== 'ready' ? await webcamState() : null };
}

/** Looks at the printer and at the service that runs it. */
async function lookAtPrinter({ daemonUrl, printerName, printEnabled: printing, preferDslr: wantsCanon }: BoothConfig, service: boolean): Promise<Omit<Hardware, keyof Camera>> {
  const bridge = electron();
  return {
    desktop: bridge !== undefined,
    canRestart: bridge?.restartHardwareService !== undefined,
    blocked: !service && ((await bridge?.isHardwareServiceBlocked?.()) ?? false),
    service,
    printing,
    printer: service && printing ? (await fetchPrinterStatus(daemonUrl, printerName, 8_000)).state : 'missing',
    wantsCanon,
  };
}

/** The settings the database has for this booth. Null when it doesn't answer. */
async function cloudFields({ boothId }: LocalPairing): Promise<FieldMap | null> {
  try {
    const raw = await within(4_000, storeOf('firestore').get<Raw>(`booths/${boothId}`));
    return (raw && toBooth({ ...raw, id: boothId }).fields) ?? {};
  } catch (err) {
    // Unpaired meanwhile: that is an answer too.
    return problemOf(err) === 'denied' ? {} : null;
  }
}

/** Room left for photos, in MB. */
async function freeMb(): Promise<number | null> {
  const { usage, quota } = (await navigator.storage?.estimate?.().catch(() => null)) ?? {};
  return usage === undefined || quota === undefined ? null : Math.round((quota - usage) / 1_000_000);
}

/** A camera that wakes up faster than this holds nobody up. */
const CAMERA_WAKES_MS = 500;

/**
 * Checks everything at the same time. Never throws. A camera can take seconds to wake up, and more when it hangs:
 * `early` then gets everything else first.
 */
export async function look(booth: BoothNow, early?: (checks: Check[]) => void): Promise<Check[]> {
  const { pairing, config, uploads } = booth;
  const { boothId } = pairing;
  const demo = storeOf('firestore').kind === 'local';
  // One that hangs would keep the questions about camera and printer waiting as well.
  const service = serviceAnswers(config.daemonUrl);
  const camera = service.then((answers) => lookAtCamera(config, answers, true));
  const [printer, website, fields, waiting, sales, free] = await Promise.all([
    service.then((answers) => lookAtPrinter(config, answers)),
    checkClock(4_000),
    demo ? null : cloudFields(pairing),
    waitingIds(),
    unsentCount(pairing).catch(() => 0),
    freeMb(),
  ]);
  const owed = failedPrints();
  const now: Omit<Snapshot, keyof Camera> = {
    ...printer,
    network: navigator.onLine,
    website,
    cloud: demo ? null : fields !== null,
    rollSize: config.rollSize,
    sheetsUsed: sheetsUsed(boothId),
    // Only what staff can still print again.
    owedPrints: todaysSessions().filter((s) => s.id in owed).length,
    uploads: waiting.length,
    uploadsFailing: uploads.failing(),
    sales,
    settings: fields ? Object.keys(pendingFields(readCachedFields(boothId), fields)).length : 0,
    inMemory: onlyInMemory(),
    freeMb: free,
    clockOff: Math.round(Math.abs(clockOffset()) / 60_000),
    slow: slowSpots(),
    updateReady: booth.updateReady,
  };
  const timer = setTimeout(() => early?.(diagnose({ ...now, ...NOT_LOOKED })), CAMERA_WAKES_MS);
  const seen = await camera;
  clearTimeout(timer);
  return diagnose({ ...now, ...seen });
}

/** Waits until nothing is left to send, or until it takes too long. */
async function sendSales(pairing: LocalPairing) {
  await flushUnsent(pairing);
  for (let i = 0; i < 12 && (await unsentCount(pairing)) > 0; i++) await new Promise((r) => setTimeout(r, 500));
}

/** Runs one fix. Whether it helped shows at the next look. */
export async function runFix(fix: AutoFix, { pairing, config, uploads, sync }: BoothNow): Promise<void> {
  switch (fix) {
    case 'restartService':
      await electron()?.restartHardwareService?.();
      return;
    case 'restartCamera':
      return restartCamera(config.daemonUrl);
    case 'resumePrinter': {
      // What waits in the queue belongs to guests. It only goes when it stops the printer again, and is owed to them then.
      if ((await resumePrinter(config.daemonUrl, config.printerName)).state !== 'stopped') return;
      dropJobs((await resumePrinter(config.daemonUrl, config.printerName, true)).dropped);
      return;
    }
    case 'sync':
      return sync();
    case 'upload':
      return within(8_000, uploads.retry()).catch(() => {});
    case 'send':
      return sendSales(pairing);
  }
}

/** Fixes what the booth can fix by itself. `booth` is asked each time: things change meanwhile. */
export const fixAll = (booth: () => BoothNow): Promise<Report> => repair(() => look(booth()), (fix) => runFix(fix, booth()));

/**
 * Starts the camera and printer service again, and then the screens. Answers false when that would do harm:
 * photos that are only in memory would be lost, and without the website the screens wouldn't come back.
 */
export async function restartBooth(): Promise<boolean> {
  if (onlyInMemory() > 0 || !(await checkClock(4_000))) return false;
  await electron()?.restartHardwareService?.().catch(() => {});
  location.reload();
  return true;
}

/** The service of an app that was just installed takes a while: the computer first looks it over. */
export async function untilService({ config }: BoothNow): Promise<void> {
  for (let i = 0; i < 40 && !(await serviceAnswers(config.daemonUrl)); i++) {
    if (await electron()?.isHardwareServiceBlocked?.()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/**
 * A photobox that was just installed: fixes what it can. `printing` is whether to expect a printer. When it finds no
 * photo printer, it answers with the other ones on this computer.
 */
export async function lookAtNew(booth: () => BoothNow, printing: boolean): Promise<{ checks: Check[]; tried: AutoFix[]; printers: PrinterInfo[] }> {
  const { checks, tried } = await fixAll(() => {
    const now = booth();
    return { ...now, config: { ...now.config, printEnabled: printing } };
  });
  const { daemonUrl, printerName } = booth().config;
  const unknown = checks.some((c) => c.id === 'printer' && c.tag === 'missing');
  return { checks, tried, printers: unknown ? realPrinters((await fetchPrinterStatus(daemonUrl, printerName)).printers) : [] };
}

/** Staff put in new paper. A printer that still says it is empty prints a test sheet: many only look again when they print. */
export async function newPaper({ pairing, config }: BoothNow): Promise<void> {
  paperChanged(pairing.boothId);
  if ((await fetchPrinterStatus(config.daemonUrl, config.printerName)).state === 'ready') return;
  await resumePrinter(config.daemonUrl, config.printerName).catch(() => {});
  const test = await printTestSheet(config.daemonUrl, config.printerName);
  if (test.ok) addSheets(pairing.boothId, test.sheets);
}

/** What the camera and printer say, without switching anything on. */
export async function hardwareChecks({ config }: BoothNow): Promise<Check[]> {
  const service = await serviceAnswers(config.daemonUrl);
  const [camera, printer] = await Promise.all([lookAtCamera(config, service, false), lookAtPrinter(config, service)]);
  return checkHardware({ ...printer, ...camera });
}

/** Runs a fix while nobody looks after the booth. Waiting prints are never dropped here: that takes someone who can print them again. */
export async function runQuietly(fix: AutoFix, booth: BoothNow): Promise<void> {
  if (fix === 'resumePrinter') await resumePrinter(booth.config.daemonUrl, booth.config.printerName);
  else await runFix(fix, booth);
}
