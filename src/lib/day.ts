// Calendar days where this computer is, written YYYY-MM-DD.
// Pure module: unit tests import it directly.
import { timeNow } from './clock.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** The local day a moment falls on. */
export function dayKey(at: number | Date = timeNow()): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The first moment of a local day, from the day itself or from any moment on it. */
export function startOfDay(at: number | string = timeNow()): number {
  const d = new Date(typeof at === 'string' ? `${at}T00:00:00` : at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** A day moved by `n` days. Counts from noon, so a clock change never skips or repeats a day. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Whether a moment falls inside a range of days, both ends included. An empty end is open. */
export function inDays(at: number, from: string, to: string): boolean {
  const day = dayKey(at);
  return (!from || day >= from) && (!to || day <= to);
}
