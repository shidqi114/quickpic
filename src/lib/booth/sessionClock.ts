/**
 * Guest session clock: one deadline from the first shot to the QR.
 * It counts on `performance.now()`, which goes on evenly when the computer's own clock is set right.
 * Pure module: unit tests import it directly.
 */

/** Never more than the total: the clock's last tick can be from before the session. */
export function secondsLeft(startedAt: number, totalSeconds: number, now = performance.now()) {
  return Math.min(totalSeconds, Math.max(0, Math.ceil((startedAt + totalSeconds * 1000 - now) / 1000)));
}

export function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Last 30 seconds, or the last fifth of a short session, show as urgent. */
export const isUrgent = (left: number, total: number) => left <= Math.min(30, Math.ceil(total / 5));
