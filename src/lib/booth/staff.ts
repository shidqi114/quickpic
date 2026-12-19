/**
 * Staff members who use the booth's PIN pad. Each has a User ID, a 6-digit PIN
 * that works on every booth of the owner, and a switch for skipping payment.
 * Booths read only a hash of the PIN; the owner's own PIN list is separate.
 * Pure module: unit tests import it directly.
 */

import { secureRandom } from '../random.ts';

export interface StaffMember {
  ownerId: string;
  userId: string;
  pinHash: string;
  canBypass: boolean;
  createdAt: number;
}

export const PIN_LENGTH = 6;

export const normalizeUserId = (raw: string) => raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');

export const isStaffPin = (pin: string) => /^\d{6}$/.test(pin);

/** Doc id per owner, so two owners can both have "rina". */
export const staffDocId = (ownerId: string, userId: string) => `${ownerId}__${normalizeUserId(userId)}`;

export function randomPin(rand: () => number = secureRandom): string {
  return Array.from({ length: PIN_LENGTH }, () => Math.floor(rand() * 10)).join('');
}

export async function hashPin(ownerId: string, userId: string, pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${ownerId}:${normalizeUserId(userId)}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The staff member whose PIN this is, if any. `needBypass` skips members who may not skip payment. */
export async function matchStaff(list: StaffMember[], entry: string, needBypass = false): Promise<StaffMember | null> {
  if (!isStaffPin(entry)) return null;
  for (const m of list) {
    if (needBypass && !m.canBypass) continue;
    if ((await hashPin(m.ownerId, m.userId, entry)) === m.pinHash) return m;
  }
  return null;
}

export function toStaff(raw: Record<string, unknown> & { id: string }): StaffMember | null {
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : '';
  const userId = normalizeUserId(typeof raw.userId === 'string' ? raw.userId : '');
  const pinHash = typeof raw.pinHash === 'string' ? raw.pinHash : '';
  if (!ownerId || !userId || !pinHash) return null;
  return { ownerId, userId, pinHash, canBypass: raw.canBypass === true, createdAt: Number(raw.createdAt) || 0 };
}

/** Why a staff form cannot be saved, or null. PINs must be unique across the owner's staff. */
export function staffProblem(userId: string, pin: string, others: Array<{ userId: string; pin: string }>): 'userId' | 'pin' | 'userTaken' | 'pinTaken' | null {
  const id = normalizeUserId(userId);
  if (id.length < 2) return 'userId';
  if (!isStaffPin(pin)) return 'pin';
  if (others.some((o) => o.userId === id)) return 'userTaken';
  if (others.some((o) => o.pin === pin && o.userId !== id)) return 'pinTaken';
  return null;
}
