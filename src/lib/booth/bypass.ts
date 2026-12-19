/**
 * Bypass log: every time staff use the PIN instead of a payment
 * (a skipped payment or a manual reprint) one entry is written.
 * Pure module: unit tests import it directly.
 */

import { secureRandom } from '../random.ts';

export type BypassKind = 'payment' | 'reprint';

export interface BypassEntry {
  boothId: string;
  ownerId: string;
  outletId: string;
  kind: BypassKind;
  /** What the guest would have paid, in rupiah. */
  amount: number;
  sessionId?: string;
  packageId?: string;
  /** Who was signed in on the booth, when anyone was. */
  by?: string;
  at: number;
}

export function newBypassId(at = Date.now(), rand = secureRandom) {
  return `byp_${at.toString(36)}_${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

export function makeBypassEntry(
  pairing: { boothId: string; ownerId: string; outletId: string },
  kind: BypassKind,
  amount: number,
  ref?: string | { sessionId?: string; packageId?: string },
  at = Date.now()
): BypassEntry {
  const e: BypassEntry = {
    boothId: pairing.boothId,
    ownerId: pairing.ownerId,
    outletId: pairing.outletId,
    kind,
    amount: Math.max(0, Math.round(amount)),
    at,
  };
  const r = typeof ref === 'string' ? { sessionId: ref } : ref ?? {};
  if (r.sessionId) e.sessionId = r.sessionId;
  if (r.packageId) e.packageId = r.packageId;
  return e;
}

/** Reprint flow guard: a manual reprint needs the right PIN. */
export function canManualReprint(entered: string, pin: string) {
  return entered.length > 0 && entered === pin;
}
