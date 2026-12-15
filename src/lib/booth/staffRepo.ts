import { stripUndefined, withFallback } from '@/lib/cloud';
import { ownerDocs } from './ownerDocs';
import { hashPin, normalizeUserId, staffDocId, toStaff, type StaffMember } from './staff';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<StaffMember>('staff', toStaff);

/** Dashboard: a staff member with the PIN the owner can read back. */
export interface StaffEntry extends StaffMember {
  pin: string;
}

/** Saves the booth-readable record (hash only) and the owner-only record (the PIN). */
export async function saveStaff(ownerId: string, userId: string, pin: string, canBypass: boolean, createdAt = Date.now()) {
  const id = staffDocId(ownerId, userId);
  const uid = normalizeUserId(userId);
  const pinHash = await hashPin(ownerId, uid, pin);
  await withFallback((s) => s.set(`staff/${id}`, stripUndefined({ ownerId, userId: uid, pinHash, canBypass, createdAt })));
  await withFallback((s) => s.set(`staffPins/${id}`, { ownerId, userId: uid, pin }));
}

export async function deleteStaff(ownerId: string, userId: string) {
  const id = staffDocId(ownerId, userId);
  await withFallback((s) => s.remove(`staff/${id}`));
  await withFallback((s) => s.remove(`staffPins/${id}`));
}

export async function listStaff(ownerId: string): Promise<StaffEntry[]> {
  const read = async (col: string) => (await withFallback((s) => s.list<Record<string, unknown>>(col, [['ownerId', ownerId]]))).result;
  const [members, pins] = await Promise.all([read('staff'), read('staffPins')]);
  const pinOf = new Map(pins.map((p) => [String(p.userId), String(p.pin ?? '')]));
  return docs
    .parseAll(members)
    .map((m) => ({ ...m, pin: pinOf.get(m.userId) ?? '' }))
    .sort((a, b) => a.userId.localeCompare(b.userId));
}

export const useOwnerStaff = (pairing: LocalPairing, idle: boolean) => docs.useDocs(pairing, idle);
