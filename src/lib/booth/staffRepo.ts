import { stripUndefined, withFallback } from '@/lib/cloud';
import { ownerDocs } from './ownerDocs';
import { hashPin, normalizeUserId, staffDocId, toStaff, type StaffMember } from './staff';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<StaffMember>('staff', toStaff);

/** Dashboard: a staff member with the PIN the owner can read back. */
export interface StaffEntry extends StaffMember {
  pin: string;
  email: string;
  roleId: string;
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

/** Everyone with a booth PIN record or an owner-side profile, PIN-less users included. */
export async function listStaff(ownerId: string): Promise<StaffEntry[]> {
  const read = async (col: string) => (await withFallback((s) => s.list<Record<string, unknown>>(col, [['ownerId', ownerId]]))).result;
  const [members, pins] = await Promise.all([read('staff'), read('staffPins')]);
  const booth = new Map(docs.parseAll(members).map((m) => [m.userId, m]));
  const profile = new Map(pins.map((p) => [normalizeUserId(String(p.userId ?? '')), p]));
  const ids = new Set([...booth.keys(), ...profile.keys()].filter(Boolean));
  return [...ids]
    .map((userId) => {
      const m = booth.get(userId);
      const p = profile.get(userId);
      return {
        ownerId,
        userId,
        pinHash: m?.pinHash ?? '',
        canBypass: m ? m.canBypass : p?.canBypass === true,
        createdAt: m?.createdAt ?? (Number(p?.createdAt) || 0),
        pin: String(p?.pin ?? ''),
        email: typeof p?.email === 'string' ? p.email : '',
        roleId: typeof p?.roleId === 'string' ? p.roleId : '',
      };
    })
    .sort((a, b) => a.userId.localeCompare(b.userId));
}

/** Booth: Users with a PIN. `reload` reads them again, or gives null when the cloud can't be reached. */
export const useOwnerStaff = (pairing: LocalPairing, idle: boolean) => docs.useLive(pairing, idle);
