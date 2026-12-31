/**
 * Response-time budget for QuickPic, and the tools to meet it.
 *
 * Why this exists: a photobooth is judged in the moment. A guest who taps and
 * waits, or staff fixing a jam between customers, feel every hundred
 * milliseconds. So each interaction has a written target here, and the same
 * numbers are used three ways: to mark spans in the running app, to warn in
 * development when one is overshot, and to check in CI that the budget stays
 * sane. One list, no drift.
 *
 * The tiers come from long-standing limits on how people perceive delay
 * (Nielsen's 0.1 s / 1 s / 10 s thresholds), narrowed by what this app can
 * actually control. A number is the moment the person gets a *useful response*,
 * not the moment all background work finishes: uploads, prints and cloud writes
 * run behind a screen the guest can already use.
 *
 * Pure module: no browser or Firebase imports, so unit tests load it directly
 * and it is safe to import on the server.
 */

/** How a delay feels, which sets the ceiling for a target in that tier. */
export type PerfTier = 'instant' | 'immediate' | 'quick' | 'responsive' | 'patient' | 'background';

/** The ceiling (ms) each tier may not exceed. A target is checked against its own tier. */
export const TIER_CEILING: Record<PerfTier, number> = {
  /** Feels like a direct physical response; below this, no delay is noticed. */
  instant: 100,
  /** Feels immediate; the person keeps their train of thought. */
  immediate: 300,
  /** A short, obvious wait; still part of one action. */
  quick: 1_000,
  /** A noticeable wait that needs a cue (spinner, countdown) but keeps attention. */
  responsive: 2_500,
  /** A long wait the person will tolerate once, with clear progress. */
  patient: 15_000,
  /** Work nobody waits on: it happens behind a screen that is already usable. */
  background: 120_000,
};

export interface Budget {
  /** Target in milliseconds: the response should arrive within this. */
  ms: number;
  tier: PerfTier;
  /** Why this number, in one line. Read by people, checked by tests for presence. */
  why: string;
}

/**
 * The budget, grouped by where the person is. Keys are stable ids used by
 * {@link measure}; renaming one is a deliberate change a test will catch.
 */
export const BUDGET = {
  // --- Kiosk: the guest-facing screens ------------------------------------
  /** Any button must visibly react this fast, however busy the app is. */
  'tap.feedback': { ms: 100, tier: 'instant', why: 'A touch with no visible reaction reads as a dead screen.' },
  /** Moving from one kiosk screen to the next. */
  'screen.transition': { ms: 300, tier: 'immediate', why: 'Screen changes should feel like turning a page, not loading one.' },
  /** App open (or re-pair) to an interactive Welcome screen, once settings are known. */
  'welcome.ready': { ms: 1_500, tier: 'responsive', why: 'The booth waits for settings before Welcome so a session is never free by mistake; keep that wait short.' },
  /** Staff PIN entered to accept/reject (local hash; a stale Users list reload is capped on its own). */
  'pin.verdict': { ms: 400, tier: 'quick', why: 'A PIN is checked against a local hash; only a refresh after a miss may reach the network.' },
  /** Show the simulated QRIS / payment choice after the guest asks to pay. */
  'payment.show': { ms: 1_000, tier: 'quick', why: 'The pay screen is local; nothing should block it from appearing.' },
  /**
   * Fixed hardware latency, not a miss: the daemon fires the Canon shutter about
   * this long after it is asked, so the request goes out this early to land the
   * shot on "0". Here so the capture code and the budget cite one number.
   */
  'capture.shutterLead': { ms: 800, tier: 'quick', why: 'Measured EOS R100 focus-then-release delay inside a running live view.' },
  /** From the countdown hitting "0" to the captured frame on screen (webcam path). */
  'capture.frameShown': { ms: 1_200, tier: 'responsive', why: 'The guest should see the shot they just posed for straight away; the full-size DSLR fetch runs behind the live-view frame.' },
  /** Applying a filter or sticker in the editor preview. */
  'editor.apply': { ms: 100, tier: 'instant', why: 'Editing is direct manipulation; a preview that lags breaks it.' },
  /**
   * The headline guest target: from consent to the QR on screen. The strip is
   * drawn on the booth; uploads and prints start behind the QR.
   */
  'result.qrShown': { ms: 2_500, tier: 'responsive', why: 'The strip is composited locally; the guest should never wait on the network to see their QR.' },
  /** Handing a finished strip to the local print spooler (not the physical print). */
  'print.dispatch': { ms: 2_000, tier: 'responsive', why: 'Queueing a print is a local spool call; the paper takes its own time after.' },

  // --- Kiosk: staff troubleshoot ------------------------------------------
  /** A single diagnostic check returns a verdict. */
  'troubleshoot.check': { ms: 1_500, tier: 'responsive', why: 'Each check is one local or daemon probe; staff are standing at the booth waiting.' },
  /** The whole snapshot of every check. */
  'troubleshoot.scan': { ms: 4_000, tier: 'patient', why: 'Checks run together, bounded by the slowest daemon probe.' },
  /** One tap to fix the common problems, end to end. */
  'troubleshoot.fixCommon': { ms: 15_000, tier: 'patient', why: 'Re-sync, flush uploads and sales, re-check the clock and restart the camera may each touch the network or hardware.' },

  // --- Dashboard ----------------------------------------------------------
  /** Dashboard shell interactive (sign-in or first page frame). */
  'dash.ready': { ms: 2_000, tier: 'responsive', why: 'An operator opening the dashboard on venue Wi-Fi should see it, not a blank tab.' },
  /** A dashboard page's data loaded from Firestore. */
  'dash.pageData': { ms: 3_000, tier: 'patient', why: 'A page reads an owner-scoped slice over the network; indexes keep it from scanning everything.' },
  /** A settings change acknowledged as saved. */
  'dash.save': { ms: 2_000, tier: 'responsive', why: 'A save is one scoped write; the operator should get a clear, prompt confirmation.' },
  /** Queue a remote fix command to a booth from the dashboard. */
  'dash.remoteFix': { ms: 5_000, tier: 'patient', why: 'The dashboard only writes the command; the booth runs it on its next poll.' },

  // --- Website & shared APIs ----------------------------------------------
  /** A public website page becomes interactive. */
  'site.load': { ms: 2_500, tier: 'responsive', why: 'The site is built ahead and reads nothing from Firestore, so it should be fast on a phone.' },
  /** One photo uploaded to Cloudinary through /api/upload. */
  'api.upload': { ms: 8_000, tier: 'background', why: 'Uploads run one file at a time behind the QR; the guest is never blocked on them.' },
  /** A guest opening their gallery link sees their strip. */
  'guest.galleryShown': { ms: 2_500, tier: 'responsive', why: 'The link off the QR should resolve to photos quickly, on a phone, away from the venue.' },
} as const satisfies Record<string, Budget>;

export type PerfName = keyof typeof BUDGET;

/** The target in milliseconds for an interaction. */
export const budgetMs = (name: PerfName): number => BUDGET[name].ms;

/** True when `ms` meets the target for `name`. Equal to the target passes. */
export const withinBudget = (name: PerfName, ms: number): boolean => ms <= BUDGET[name].ms;

export interface Span {
  name: PerfName;
  ms: number;
  /** Whether it met its budget. */
  ok: boolean;
  /** When it finished, from the app clock. */
  at: number;
}

/** A measured span and the target it was judged against. */
export interface SpanReport extends Span {
  budget: number;
  tier: PerfTier;
}

const now = (): number => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

/** The last spans measured, newest last, for the troubleshoot perf view. Small on purpose. */
const RING = 40;
const recent: SpanReport[] = [];
type Listener = (span: SpanReport) => void;
const listeners = new Set<Listener>();

/** Records a finished span: keeps it for the perf view, warns in development on a miss, and notifies listeners. */
export function reportSpan(name: PerfName, ms: number): SpanReport {
  const b = BUDGET[name];
  const span: SpanReport = { name, ms: Math.round(ms), ok: ms <= b.ms, at: Date.now(), budget: b.ms, tier: b.tier };
  recent.push(span);
  if (recent.length > RING) recent.shift();
  if (!span.ok && typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
    console.warn(`[perf] ${name} took ${span.ms}ms, over its ${b.ms}ms budget (${b.tier}: ${b.why})`);
  }
  for (const fn of listeners) fn(span);
  return span;
}

/** The spans measured so far this session, oldest first. */
export const recentSpans = (): SpanReport[] => recent.slice();

/** Watches spans as they are measured. Returns an unsubscribe. */
export function onSpan(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Starts a timer; call the returned function when the response is ready to record the span. */
export function startSpan(name: PerfName): () => SpanReport {
  const from = now();
  return () => reportSpan(name, now() - from);
}

/** Times an async response against its budget. The result is returned untouched; a rejection is still recorded. */
export async function measure<T>(name: PerfName, work: () => Promise<T>): Promise<T> {
  const end = startSpan(name);
  try {
    return await work();
  } finally {
    end();
  }
}

/** A plain-language grade for a measured time, for the perf view. */
export function grade(name: PerfName, ms: number): 'good' | 'warn' | 'bad' {
  const target = BUDGET[name].ms;
  if (ms <= target) return 'good';
  return ms <= target * 1.5 ? 'warn' : 'bad';
}
