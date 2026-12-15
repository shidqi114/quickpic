'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Search } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { getCachedUser } from '@/lib/firebase';
import { listInvites, listMembers } from '@/lib/dashboard/memberRepo';
import { listStaff } from '@/lib/booth/staffRepo';
import { ADMIN, STAFF, mergeTeam, searchUsers, type TeamUser } from '@/lib/dashboard/team';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const ROLES = [ADMIN, STAFF];

export default function UsersPage() {
  const { t } = useDashT();
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [tab, setTab] = useState(ADMIN);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState<string[]>([]);

  const load = useCallback(async () => {
    const ownerId = currentOwnerId();
    const me = getCachedUser();
    const [members, invites, records] = await Promise.all([listMembers(ownerId), listInvites(ownerId), listStaff(ownerId)]);
    const isOwner = !me?.ownerId;
    setUsers(
      mergeTeam({
        owner: isOwner && me?.email ? { uid: me.uid, email: me.email } : null,
        members,
        invites,
        records: records.map((r) => ({ userId: r.userId, email: r.email, roleId: r.roleId, pin: r.pin, canBypass: r.canBypass, createdAt: r.createdAt })),
      })
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const found = useMemo(() => searchUsers(users, q), [users, q]);
  const rows = found.filter((u) => u.role === tab);
  const count = (r: string) => users.filter((u) => u.role === r).length;

  return (
    <>
      <PageHeader title={t('nav.users')} />
      <div className="flex items-center gap-2 pt-6">
        <label className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('users.search')} aria-label={t('users.search')} className={`${input} w-full pl-9`} />
        </label>
        <button type="button" onClick={() => void load()} aria-label={t('users.refresh')} title={t('users.refresh')} className="w-10 h-10 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div role="tablist" className="flex gap-6 mt-4 border-b border-paper-line">
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={tab === r}
            onClick={() => setTab(r)}
            className={`h-11 inline-flex items-center gap-2 text-[16px] cursor-pointer -mb-px border-b-2 ${tab === r ? 'border-accent text-ink font-medium' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t(`users.${r}`)}
            <span className="min-w-6 h-6 px-2 rounded-full bg-paper-surface text-[13px] grid place-items-center tabular-nums">{count(r)}</span>
          </button>
        ))}
      </div>

      <table className="w-full text-left mt-2">
        <thead>
          <tr className="border-b border-paper-line text-[13px] uppercase tracking-wide text-muted">
            <th className="py-3 pr-4 font-medium">{t('staff.userId')}</th>
            <th className="py-3 pr-4 font-medium">{t('staff.pin')}</th>
            <th className="py-3 pr-4 font-medium">{t('staff.bypass')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-paper-line">
          {rows.map((u) => {
            const open = shown.includes(u.userId);
            return (
              <tr key={u.userId}>
                <td className="py-3 pr-4 text-[16px]">
                  {u.userId}
                  {!u.email && <span className="block text-[14px] text-negative">{t('users.emailNeeded')}</span>}
                  {u.status === 'invited' && <span className="block text-[14px] text-muted">{t('users.pending')}</span>}
                </td>
                <td className="py-3 pr-4 text-[16px] tabular-nums">
                  {u.pin ? (
                    <span className="inline-flex items-center gap-2">
                      {open ? u.pin : '••••••'}
                      <button type="button" onClick={() => setShown(open ? shown.filter((x) => x !== u.userId) : [...shown, u.userId])} aria-label={t(open ? 'staff.hide' : 'staff.show')} title={t(open ? 'staff.hide' : 'staff.show')} className="w-8 h-8 rounded grid place-items-center text-muted hover:text-ink cursor-pointer">
                        {open ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="py-3 pr-4 text-[15px]">{u.canBypass ? t('photobox.on') : t('photobox.off')}</td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={3} className="py-8 text-[15px] text-muted">{t('common.soon')}</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
