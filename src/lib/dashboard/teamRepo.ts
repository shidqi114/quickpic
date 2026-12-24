import { ownerStore, removeIfAny, stripUndefined } from '@/lib/cloud';
import { hashPin, normalizeUserId, staffDocId } from '@/lib/booth/staff';
import { deleteStaff } from '@/lib/booth/staffRepo';
import { normalizeEmail } from './members';
import { revokeInvite, saveInvite, setMemberRole } from './memberRepo';
import { deleteRole } from './rolesRepo';
import type { TeamUser } from './team';

export interface UserForm {
  userId: string;
  email: string;
  /** Empty keeps the current PIN. */
  pin: string;
  role: string;
  canBypass: boolean;
}

/** Saves one User: the booth PIN records, the dashboard Role and the invite. `prev` is null for a new User. */
export async function saveUser(ownerId: string, prev: TeamUser | null, f: UserForm) {
  const store = ownerStore();
  const userId = normalizeUserId(f.userId);
  const pin = f.pin || prev?.pin || '';
  const signedUp = prev?.isOwner || prev?.status === 'active';
  const email = signedUp ? prev!.email : normalizeEmail(f.email);
  const role = prev?.isOwner ? 'admin' : f.role;
  const createdAt = prev?.createdAt || Date.now();
  const id = staffDocId(ownerId, userId);

  await store.set(`staffPins/${id}`, stripUndefined({ ownerId, userId, email, roleId: role, pin: pin || undefined, canBypass: f.canBypass, createdAt }));
  if (pin) await store.set(`staff/${id}`, { ownerId, userId, pinHash: await hashPin(ownerId, userId, pin), canBypass: f.canBypass, createdAt });
  else await removeIfAny(`staff/${id}`);
  // The old User ID goes last, so a save that fails halfway never leaves the User without a record.
  if (prev && prev.userId !== userId) await deleteStaff(ownerId, prev.userId);

  if (prev?.isOwner) return;
  if (prev?.status === 'active' && prev.uid) {
    if (prev.role !== role) await setMemberRole(prev.uid, role);
    return;
  }
  // Not signed up yet: the invite carries the Role, and follows an email change.
  await saveInvite({ email, ownerId, role, createdAt: Date.now() });
  if (prev?.status === 'invited' && normalizeEmail(prev.email) !== email) await revokeInvite(prev.email);
}

/** Removes the User from booths and the dashboard. An account that signed up loses access; the sign-in itself stays. */
export async function removeUser(ownerId: string, u: TeamUser) {
  if (u.isOwner) return;
  if (u.status === 'active' && u.uid) await setMemberRole(u.uid, 'removed');
  if (u.email) await revokeInvite(u.email);
  await deleteStaff(ownerId, u.userId);
}

/** Deleting a Role deletes its Users. */
export async function removeRole(ownerId: string, roleId: string, users: TeamUser[]) {
  for (const u of users.filter((x) => x.role === roleId && !x.isOwner)) await removeUser(ownerId, u);
  await deleteRole(ownerId, roleId);
}
