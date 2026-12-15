'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { getCachedUser } from '@/lib/firebase';
import { isEmail, normalizeEmail, type Invite, type Member, type MemberRole } from '@/lib/dashboard/members';
import { listInvites, listMembers, revokeInvite, saveInvite, setMemberRole } from '@/lib/dashboard/memberRepo';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const ghost = 'h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface';
const label = 'grid gap-1 text-[14px] text-muted';

export default function UsersPage() {
  const { t } = useDashT();
  const [ownerId, setOwnerId] = useState('');
  const [me, setMe] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('staff');
  const [error, setError] = useState('');

  const load = useCallback(async (owner: string) => {
    const [m, i] = await Promise.all([listMembers(owner), listInvites(owner)]);
    setMembers(m);
    setInvites(i);
  }, []);

  useEffect(() => {
    const id = currentOwnerId();
    setOwnerId(id);
    setMe(getCachedUser()?.email ?? '');
    void load(id);
  }, [load]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeEmail(email);
    if (!isEmail(clean)) return setError(t('users.badEmail'));
    if (clean === normalizeEmail(me) || members.some((m) => normalizeEmail(m.email) === clean)) {
      return setError(t('users.taken', { email: clean }));
    }
    await saveInvite({ email: clean, ownerId, role, createdAt: Date.now() });
    setEmail('');
    setError('');
    await load(ownerId);
  };

  const roleSelect = (value: MemberRole, onChange: (r: MemberRole) => void, name: string) => (
    <select aria-label={name} value={value} onChange={(e) => onChange(e.target.value as MemberRole)} className={input}>
      <option value="admin">{t('users.admin')}</option>
      <option value="staff">{t('users.staff')}</option>
    </select>
  );

  return (
    <>
      <PageHeader title={t('nav.users')} />

      <form onSubmit={invite} className="py-6 grid gap-3 border-b border-paper-line">
        <div className="flex flex-wrap items-end gap-4">
          <label className={`${label} flex-1 min-w-[240px] max-w-md`}>
            {t('users.email')}
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </label>
          <label className={label}>
            {t('users.role')}
            {roleSelect(role, setRole, t('users.role'))}
          </label>
          <button type="submit" className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
            <UserPlus className="w-4 h-4" /> {t('users.invite')}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-[15px] text-negative">{error}</p>
        ) : (
          <p className="text-[14px] text-muted">{t('users.hint')}</p>
        )}
      </form>

      <ul className="divide-y divide-paper-line">
        {!getCachedUser()?.ownerId && (
          <li className="py-4 flex items-center gap-4">
            <p className="flex-1 text-[16px] truncate">{me}</p>
            <p className="text-[15px] text-muted">{t('users.owner')}</p>
          </li>
        )}
        {members.map((m) => (
          <li key={m.uid} className="py-4 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <p className="text-[16px] truncate">{m.email}</p>
              {m.displayName !== m.email && <p className="text-[14px] text-muted">{m.displayName}</p>}
            </div>
            {normalizeEmail(m.email) === normalizeEmail(me) ? (
              <p className="text-[15px] text-muted">{t(`users.${m.role}`)}</p>
            ) : (
              <>
                {roleSelect(
                  m.role,
                  async (r) => {
                    await setMemberRole(m.uid, r);
                    await load(ownerId);
                  },
                  `${t('users.role')} ${m.email}`
                )}
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(t('users.confirmRemove', { email: m.email }))) return;
                    await setMemberRole(m.uid, 'removed');
                    await load(ownerId);
                  }}
                  className={ghost}
                >
                  {t('users.remove')}
                </button>
              </>
            )}
          </li>
        ))}
        {invites.map((i) => (
          <li key={i.email} className="py-4 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <p className="text-[16px] truncate">{i.email}</p>
              <p className="text-[14px] text-muted">{t('users.pending')}</p>
            </div>
            <p className="text-[15px] text-muted">{t(`users.${i.role}`)}</p>
            <button
              type="button"
              onClick={async () => {
                await revokeInvite(i.email);
                await load(ownerId);
              }}
              aria-label={`${t('users.revoke')} ${i.email}`}
              title={t('users.revoke')}
              className="w-10 h-10 rounded flex items-center justify-center text-muted hover:text-negative hover:bg-paper-surface cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
