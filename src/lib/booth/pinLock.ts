/** Wrong-PIN lockout for the booth's PIN pad. Pure; the pad keeps the state in localStorage. */

export interface PinLock {
  fails: number;
  /** Epoch ms until which entry is refused. */
  until: number;
}

export const NO_LOCK: PinLock = { fails: 0, until: 0 };
const FREE_TRIES = 5;
const FIRST_DELAY_S = 30;
const MAX_DELAY_S = 15 * 60;

/** Seconds left on the lock, 0 when free. */
export function lockedFor(lock: PinLock, now = Date.now()): number {
  return lock.until > now ? Math.ceil((lock.until - now) / 1000) : 0;
}

/** Five wrong tries lock the pad for 30 s; each further miss doubles it, up to 15 minutes. */
export function afterMiss(lock: PinLock, now = Date.now()): PinLock {
  const fails = lock.fails + 1;
  if (fails < FREE_TRIES) return { fails, until: 0 };
  const delay = Math.min(FIRST_DELAY_S * 2 ** (fails - FREE_TRIES), MAX_DELAY_S);
  return { fails, until: now + delay * 1000 };
}

const KEY = 'quickpic_pin_lock';

export function readLock(): PinLock {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    return raw && Number.isFinite(raw.fails) && Number.isFinite(raw.until) ? { fails: raw.fails, until: raw.until } : NO_LOCK;
  } catch {
    return NO_LOCK;
  }
}

export function writeLock(lock: PinLock) {
  try {
    if (lock.fails === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(lock));
  } catch {
    /* storage unavailable: the lock lasts until reload */
  }
}
