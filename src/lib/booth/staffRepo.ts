import { ownerStore, removeIfAny, type DocData } from '@/lib/cloud';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';
import { normalizeUserId, staffDocId, toStaff, type StaffMember } from './staff';

const docs = ownerDocs<StaffMember>('staff', toStaff);

/** Booth: Users with a PIN. */
export const useOwnerStaff = docs.useDocs;

/** Booth: reads Users with a PIN once more, or gives null when the cloud can't be reached. */
export const readStaff = ({ ownerId, source }: LocalPairing): Promise<StaffMember[] | null> => docs.list(ownerId, source).catch(() => null);

/** A User's booth record together with the details only the Owner and admins can read back. */
export interface StaffEntry extends StaffMember {
  pin: string;
  email: string;
  roleId: string;
}

export async function deleteStaff(ownerId: string, userId: string) {
  const id = staffDocId(ownerId, userId);
  await removeIfAny(`staff/${id}`);
  await removeIfAny(`staffPins/${id}`);
}

/** Everyone with a booth PIN record or a stored PIN, Users without a PIN included. Only the Owner and admins may ask for `details`. */
export async function listStaff(ownerId: string, details: boolean): Promise<StaffEntry[]> {
  const [members, pins] = await Promise.all([
    docs.list(ownerId),
    details ? ownerStore().list<DocData>('staffPins', [['ownerId', ownerId]]) : [],
  ]);
  const booth = new Map(members.map((m) => [m.userId, m]));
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
