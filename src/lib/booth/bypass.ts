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
  /** User ID of the PIN that was typed. The booth's own PIN has none. */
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
  about: Pick<BypassEntry, 'sessionId' | 'packageId' | 'by'>,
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
  // Firestore refuses fields that are undefined.
  if (about.sessionId) e.sessionId = about.sessionId;
  if (about.packageId) e.packageId = about.packageId;
  if (about.by) e.by = about.by;
  return e;
}
