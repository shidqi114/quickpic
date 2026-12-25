/**
 * Bypass log: every time staff use the PIN instead of a payment
 * (a skipped payment or a manual reprint) one entry is written.
 * Pure module: unit tests import it directly.
 */

import { countIn, textIn, timeIn, type RawDoc } from '../clean.ts';
import { timeNow } from '../clock.ts';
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

/** A Bypass's record as anyone may have written it. */
export function toBypass(raw: RawDoc): BypassEntry & { id: string } {
  const entry = {
    id: raw.id,
    boothId: textIn(raw.boothId),
    ownerId: textIn(raw.ownerId),
    outletId: textIn(raw.outletId),
    kind: raw.kind === 'reprint' ? ('reprint' as const) : ('payment' as const),
    amount: countIn(raw.amount),
    at: timeIn(raw.at),
  };
  return { ...entry, ...Object.fromEntries((['sessionId', 'packageId', 'by'] as const).flatMap((key) => (textIn(raw[key]) ? [[key, textIn(raw[key])]] : []))) };
}

export function newBypassId(at = timeNow(), rand = secureRandom) {
  return `byp_${at.toString(36)}_${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

export function makeBypassEntry(
  pairing: { boothId: string; ownerId: string; outletId: string },
  kind: BypassKind,
  amount: number,
  about: Pick<BypassEntry, 'sessionId' | 'packageId' | 'by'>,
  at = timeNow()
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
