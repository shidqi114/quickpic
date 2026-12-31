/**
 * How fast QuickPic has to answer, and how fast it does on this device.
 * docs/response-times.md has the reasons, what was measured, and how to measure again.
 * Pure module: unit tests import it directly. Only `watchTaps` and `painted` need a browser.
 */

export interface Target {
  /** Milliseconds from the moment someone does something until they see the answer. */
  ms: number;
  /** Why not slower, and why it need not be faster. */
  why: string;
}

export const TARGETS = {
  // A guest at the booth
  tap: { ms: 100, why: 'A tenth of a second still feels like the finger did it. Anything slower gets a second tap.' },
  screen: { ms: 300, why: 'Turning a page. Everything is on the booth already, so there is nothing to load.' },
  start: { ms: 2_000, why: 'After a restart guests may be waiting. Two seconds still look like starting, not like a fault.' },
  photo: { ms: 500, why: 'The guest has just posed and looks for the picture. The flash on the screen lasts half a second.' },
  qr: { ms: 1_500, why: 'The guest is done and wants the photos. Only the strip still has to be drawn, never wait for printer or internet.' },
  print: { ms: 2_000, why: 'The paper itself takes 8 to 15 seconds, so the booth must add next to nothing.' },
  printAnswer: { ms: 10_000, why: 'A failed print has to be on the screen while the guest is still scanning the QR code.' },
  online: { ms: 10_000, why: 'About the time it takes to open a phone, scan the code and wait for the page.' },
  // Staff at the booth
  pin: { ms: 400, why: 'The PIN is compared on the booth. Staff open the menu with guests in line.' },
  check: { ms: 3_000, why: 'Staff stand at a booth that has a problem. Everything is checked at once, and a camera that hangs keeps no other answer waiting.' },
  fix: { ms: 20_000, why: 'Starting the camera and printer service again takes most of it, and beats any phone call.' },
  // The dashboard
  page: { ms: 2_500, why: 'Opening the dashboard on venue Wi-Fi, with the numbers in it.' },
  turn: { ms: 1_000, why: 'From one dashboard page to the next without losing the thought.' },
  save: { ms: 1_000, why: 'Long enough for one write to the cloud, short enough to wait for the tick.' },
  remote: { ms: 15_000, why: 'A booth that is free checks itself and answers. The question and the answer both go through the cloud.' },
  // Phones
  gallery: { ms: 2_500, why: 'A guest on mobile data who has just scanned the code. Google calls a page good up to here.' },
  site: { ms: 2_500, why: 'A visitor on mobile data. Google calls a page good up to here.' },
} as const satisfies Record<string, Target>;

export type Spot = keyof typeof TARGETS;

/** Readings kept for each spot. */
const KEEP = 60;
const readings = new Map<Spot, number[]>();

/** Keeps one reading. */
export function note(spot: Spot, ms: number) {
  if (Number.isFinite(ms) && ms >= 0) readings.set(spot, [...(readings.get(spot) ?? []), Math.round(ms)].slice(-KEEP));
}

/** Starts now. Call the answer once the person sees something. */
export function stopwatch(spot: Spot): () => void {
  const from = performance.now();
  return () => note(spot, performance.now() - from);
}

/** What three out of four readings stayed under, and how many there are. */
export function typical(spot: Spot): { ms: number; count: number } | null {
  const sorted = [...(readings.get(spot) ?? [])].sort((a, b) => a - b);
  return sorted.length ? { ms: sorted[Math.ceil(sorted.length * 0.75) - 1], count: sorted.length } : null;
}

/** What a booth measures of itself, and the fewest readings that say something. */
const WATCHED = { tap: 20, photo: 4, qr: 2 } as const satisfies Partial<Record<Spot, number>>;

/** Slower than this many times its target, and guests notice. */
const SLOW = 2;

/** Where this booth is slow, the worst first. Empty while all is well, or too little was measured. */
export function slowSpots(): Array<{ spot: Spot; ms: number }> {
  return (Object.keys(WATCHED) as Array<keyof typeof WATCHED>)
    .flatMap((spot) => {
      const now = typical(spot);
      return now && now.count >= WATCHED[spot] && now.ms > TARGETS[spot].ms * SLOW ? [{ spot, ms: now.ms }] : [];
    })
    .sort((a, b) => b.ms / TARGETS[b.spot].ms - a.ms / TARGETS[a.spot].ms);
}

/** Forgets what was measured. */
export const forgetReadings = () => readings.clear();

/** Calls `done` once the browser has shown what was changed just now. */
export const painted = (done: () => void) => requestAnimationFrame(() => setTimeout(done));

/** Times every tap from the finger to the next picture on the screen. Browsers that can't tell are left alone. */
export function watchTaps(): () => void {
  try {
    const observer = new PerformanceObserver((list) => {
      // One tap is several events: down, up and click. The slowest is what the person felt.
      const taps = new Map<number, number>();
      for (const e of list.getEntries() as Array<PerformanceEntry & { interactionId?: number }>) {
        if (e.interactionId) taps.set(e.interactionId, Math.max(taps.get(e.interactionId) ?? 0, e.duration));
      }
      taps.forEach((ms) => note('tap', ms));
    });
    observer.observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
    return () => observer.disconnect();
  } catch {
    return () => {};
  }
}
