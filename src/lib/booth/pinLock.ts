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

/** A lock never lasts longer than the longest one, also when the computer's clock was set back meanwhile. */
export const shortened = (lock: PinLock, now = Date.now()): PinLock => (lock.until > now + MAX_DELAY_S * 1000 ? { ...lock, until: now + MAX_DELAY_S * 1000 } : lock);

/** `key` for a pad with a lock of its own. */
export function readLock(key = KEY): PinLock {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (!raw || !Number.isFinite(raw.fails) || !Number.isFinite(raw.until)) return NO_LOCK;
    const lock = shortened({ fails: raw.fails, until: raw.until });
    if (lock.until !== raw.until) writeLock(lock, key);
    return lock;
  } catch {
    return NO_LOCK;
  }
}

export function writeLock(lock: PinLock, key = KEY) {
  try {
    if (lock.fails === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(lock));
  } catch {
    /* storage unavailable: the lock lasts until reload */
  }
}
