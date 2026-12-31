/**
 * The right time, also on a computer whose clock is wrong. On a photobox that is a day off, pairing
 * codes and photos would otherwise look expired, and sales would land on the wrong day.
 */

/** Smaller differences change nothing. */
const SMALL_MS = 60_000;

/** How far this computer's clock runs ahead. */
let ahead = 0;

/** This moment, in milliseconds. */
export const timeNow = () => Date.now() - ahead;

/** How far this computer's clock is off from the server, in milliseconds (0 until a comparison is made). */
export const clockOffset = () => ahead;

/** Compares this computer's clock with the website's, which names the time in every answer. Without one, nothing changes. */
export async function checkClock(): Promise<void> {
  try {
    const res = await fetch('/robots.txt', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    setClock(Date.parse(res.headers.get('date') ?? ''));
  } catch {
    // Offline: the last comparison still counts.
  }
}

/** Takes `right` as this moment. */
export function setClock(right: number) {
  const off = Date.now() - right;
  if (Number.isFinite(off)) ahead = Math.abs(off) > SMALL_MS ? off : 0;
}
