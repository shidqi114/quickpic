import { useCallback } from 'react';
import { listStaff } from '@/lib/booth/staffRepo';
import { listInvites, listMembers } from '@/lib/dashboard/memberRepo';
import type { Role } from '@/lib/dashboard/roles';
import { listRoles } from '@/lib/dashboard/rolesRepo';
import { mergeTeam, type TeamUser } from '@/lib/dashboard/team';
import { useLoad, type Loaded } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { useDash } from './DashContext';

export interface Team {
  users: TeamUser[];
  roles: Role[];
}

/** The Owner's Users and Roles, loaded together. */
export function useTeam(): Loaded<Team> {
  const { user, ownerId, manages } = useDash();
  const { uid, email } = user;
  const isOwner = !user.ownerId;
  return useLoad(
    useCallback(async () => {
      const [members, invites, records, roles] = await Promise.all([listMembers(ownerId), listInvites(ownerId), listStaff(ownerId, manages), listRoles(ownerId)]);
      const users = mergeTeam({ owner: isOwner && email ? { uid, email } : null, members, invites, records });
      // Other Roles can't read whose PIN record it is, so one without an account is left out.
      return { roles, users: manages ? users : users.filter((u) => u.status !== 'none') };
    }, [ownerId, isOwner, uid, email, manages])
  );
}

/** A Role's name. Admin and the first Staff role are named in the dashboard's language. */
export function useRoleLabel() {
  const { t } = useDashT();
  return (role: Role) => role.name || (role.id === 'admin' || role.id === 'staff' ? t(`users.${role.id}`) : '');
}
