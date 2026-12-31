/**
 * A print that a booth owes a guest, because its printer was empty or broken. The guest types a code on a
 * booth that works and gets it there, without staff.
 * Pure module: unit tests import it directly.
 */
import { countIn, textIn, timeIn, type RawDoc } from '../clean.ts';
import type { LocalPairing } from './pairing.ts';
import type { BoothConfig } from './settings.ts';

/** `pickups/{id}`, where `id` is the session's. */
export interface Pickup {
  id: string;
  ownerId: string;
  /** The booth that owes it, or the one where it was collected. */
  boothId: string;
  code: string;
  prints: number;
  /** On all of the Owner's paid booths. A print of a private event stays with its own booth. */
  anywhere: boolean;
  /** Not collected yet. */
  open: boolean;
  /** Last changed. */
  at: number;
  /** The code works until then. */
  until: number;
}

export const CODE_LENGTH = 8;
const DAY = 24 * 3_600_000;
const DAYS = 30;
/** The next guests at a private event have nothing to do with it. */
const EVENT_DAYS = 1;

/** The largest prime with eight digits, so each digit follows from the whole id. */
const PRIME = 99_999_989;

/**
 * The code of a session. It follows from the session's id, so a booth can show it at once, also offline. The
 * other way round doesn't work: billions of ids have the same code.
 */
export function pickupCode(sessionId: string): string {
  let n = 0;
  for (let i = 0; i < sessionId.length; i++) n = (n * 257 + sessionId.charCodeAt(i)) % PRIME;
  return String(n).padStart(CODE_LENGTH, '0');
}

/** In two halves, as people read it out. */
export const spacedCode = (code: string) => `${code.slice(0, CODE_LENGTH / 2)} ${code.slice(CODE_LENGTH / 2)}`.trim();

type Booth = Pick<LocalPairing, 'ownerId' | 'boothId'>;

export function makePickup({ ownerId, boothId }: Booth, config: Pick<BoothConfig, 'mode' | 'retentionDays'>, owed: Pick<Pickup, 'id' | 'prints' | 'open'>, now: number): Pickup {
  const anywhere = config.mode === 'regular';
  const { id, prints, open } = owed;
  // Without its photo there is nothing to print.
  const days = Math.min(anywhere ? DAYS : EVENT_DAYS, config.retentionDays);
  return { id, ownerId, boothId, code: pickupCode(id), prints, anywhere, open, at: now, until: now + days * DAY };
}

export const toPickup = (raw: RawDoc): Pickup => ({
  id: raw.id,
  ownerId: textIn(raw.ownerId),
  boothId: textIn(raw.boothId),
  code: textIn(raw.code),
  prints: countIn(raw.prints),
  anywhere: raw.anywhere === true,
  open: raw.open === true,
  at: timeIn(raw.at),
  until: timeIn(raw.until),
});

/** What a code is worth on this booth. */
export function pickupState(p: Pickup, here: { boothId: string } & Pick<BoothConfig, 'mode'>, now: number): 'ready' | 'used' | 'old' | 'elsewhere' {
  if (!p.open) return 'used';
  if (p.until < now) return 'old';
  return p.boothId === here.boothId || (p.anywhere && here.mode === 'regular') ? 'ready' : 'elsewhere';
}

/** Prints per session. */
type Notes = Record<string, number>;

/**
 * What the cloud has to hear: which prints this booth owes, and which it no longer does. `told` is what the
 * cloud heard last, 0 while this booth is printing one that it took. `printable` leaves out old notes of
 * sessions that are gone.
 */
export function pickupNews(owed: Notes, told: Notes, printable: (id: string) => boolean): Array<Pick<Pickup, 'id' | 'prints' | 'open'>> {
  return [
    ...Object.entries(owed).flatMap(([id, prints]) => (prints > 0 && told[id] !== prints && (id in told || printable(id)) ? [{ id, prints, open: true }] : [])),
    ...Object.entries(told).flatMap(([id, prints]) => (id in owed || prints === 0 ? [] : [{ id, prints, open: false }])),
  ];
}
