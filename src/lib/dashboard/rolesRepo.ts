import { withFallback } from '@/lib/cloud';
import { roleDocId, toRole, withBuiltins, type Role } from './roles';

export async function listRoles(ownerId: string): Promise<Role[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('roles', [['ownerId', ownerId]]));
  return withBuiltins(result.map(toRole).filter((r): r is Role => r !== null));
}

export async function saveRole(ownerId: string, role: Role) {
  await withFallback((s) => s.set(`roles/${roleDocId(ownerId, role.id)}`, { ownerId, roleId: role.id, name: role.name, pages: role.pages, createdAt: role.createdAt }));
}

export async function deleteRole(ownerId: string, id: string) {
  if (id === 'staff') {
    // Marked deleted, so the default Staff doesn't come back.
    await withFallback((s) => s.set(`roles/${roleDocId(ownerId, id)}`, { ownerId, roleId: id, name: '', pages: [], createdAt: 1, deleted: true }));
    return;
  }
  await withFallback((s) => s.remove(`roles/${roleDocId(ownerId, id)}`));
}
