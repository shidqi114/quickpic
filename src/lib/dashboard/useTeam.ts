'use client';

import { useCallback, useEffect, useState } from 'react';
import { currentOwnerId } from '@/lib/owner';
import { getCachedUser } from '@/lib/firebase';
import { listStaff } from '@/lib/booth/staffRepo';
import { listInvites, listMembers } from './memberRepo';
import { listRoles } from './rolesRepo';
import { mergeTeam, type TeamUser } from './team';
import type { Role } from './roles';

/** The owner's users and roles, loaded together. */
export function useTeam() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [ready, setReady] = useState(false);
  const [ownerId, setOwnerId] = useState('');
  const [myEmail, setMyEmail] = useState('');

  const load = useCallback(async () => {
    const owner = currentOwnerId();
    const me = getCachedUser();
    const [members, invites, records, rs] = await Promise.all([listMembers(owner), listInvites(owner), listStaff(owner), listRoles(owner)]);
    setOwnerId(owner);
    setMyEmail(me?.email ?? '');
    setRoles(rs);
    setUsers(
      mergeTeam({
        owner: !me?.ownerId && me?.email ? { uid: me.uid, email: me.email } : null,
        members,
        invites,
        records: records.map((r) => ({ userId: r.userId, email: r.email, roleId: r.roleId, pin: r.pin, canBypass: r.canBypass, createdAt: r.createdAt })),
      })
    );
    setReady(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { users, roles, ready, ownerId, myEmail, reload: load };
}
