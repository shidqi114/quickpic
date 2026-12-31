/**
 * Which waiting session is sent next, and when. One pause counts for all of them: while the website
 * is out of reach, a hundred waiting sessions must not each try on their own.
 * Pure module: unit tests import it directly.
 */
const FIRST_PAUSE_MS = 5_000;
const LONGEST_PAUSE_MS = 5 * 60_000;

export class UploadPlan {
  /** Failed tries per session since the app started. */
  private readonly tries = new Map<string, number>();
  private readonly finished = new Set<string>();
  /** Failures in a row, whichever session they were. */
  private failures = 0;
  private pausedUntil = 0;
  private rushed = '';

  /** A guest stands in front of the booth: this session goes before the others, and at once. */
  rush(id: string) {
    this.rushed = id;
    this.pausedUntil = 0;
  }

  /** Staff want to know now whether it works again. */
  tryNow() {
    this.pausedUntil = 0;
  }

  /** The last try failed. */
  get failing() {
    return this.failures > 0;
  }

  /** The next session of `waiting`, or null when there is none or it is too early. One that keeps failing goes after the others. */
  next(waiting: string[], now: number): string | null {
    if (now < this.pausedUntil) return null;
    const left = waiting.filter((id) => !this.finished.has(id));
    if (left.includes(this.rushed)) return this.rushed;
    return left.reduce<string | null>((best, id) => (best === null || this.triesOf(id) < this.triesOf(best) ? id : best), null);
  }

  /** Counts also when the browser fails to drop its copy, so the session doesn't come up again. */
  done(id: string) {
    this.finished.add(id);
    this.failures = 0;
  }

  failed(id: string, now: number) {
    this.tries.set(id, this.triesOf(id) + 1);
    if (this.rushed === id) this.rushed = '';
    this.failures += 1;
    this.pausedUntil = now + Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** (this.failures - 1));
  }

  private triesOf = (id: string) => this.tries.get(id) ?? 0;
}
