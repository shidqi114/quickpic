import { ownerStore, type DocData } from '@/lib/cloud';
import { roleDocId, toRole, withBuiltins, type Role } from './roles';

const pathOf = (ownerId: string, id: string) => `roles/${roleDocId(ownerId, id)}`;

export async function listRoles(ownerId: string): Promise<Role[]> {
  const docs = await ownerStore().list<DocData>('roles', [['ownerId', ownerId]]);
  // Only the Owner's own team can save under this name.
  const own = docs.filter((d) => d.id === roleDocId(ownerId, String(d.roleId)));
  return withBuiltins(own.map(toRole).filter((r): r is Role => r !== null));
}

export async function saveRole(ownerId: string, { id, name, pages, createdAt }: Role) {
  await ownerStore().set(pathOf(ownerId, id), { ownerId, roleId: id, name, pages, createdAt });
}

export async function deleteRole(ownerId: string, id: string) {
  // Staff is marked deleted, so the default one doesn't come back.
  if (id === 'staff') await ownerStore().set(pathOf(ownerId, id), { ownerId, roleId: id, name: '', pages: [], createdAt: 1, deleted: true });
  else await ownerStore().remove(pathOf(ownerId, id));
}
