'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, History, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useRoleLabel } from '@/components/dashboard/RolesDialog';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { ADMIN, searchUsers } from '@/lib/dashboard/team';
import { removeUser } from '@/lib/dashboard/teamRepo';
import { useTeam } from '@/lib/dashboard/useTeam';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const icon = 'w-10 h-10 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface';

export default function UsersPage() {
  const { t } = useDashT();
  const roleLabel = useRoleLabel();
  const { users, roles, ownerId, reload } = useTeam();
  const [tab, setTab] = useState(ADMIN);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState<string[]>([]);

  const found = useMemo(() => searchUsers(users, q), [users, q]);
  const current = roles.some((r) => r.id === tab) ? tab : ADMIN;
  const rows = found.filter((u) => u.role === current);
  const count = (r: string) => users.filter((u) => u.role === r).length;

  return (
    <>
      <PageHeader title={t('nav.users')} />
      <div className="flex items-center gap-2 pt-6">
        <label className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('users.search')} aria-label={t('users.search')} className={`${input} w-full pl-9`} />
        </label>
        <button type="button" onClick={() => void reload()} aria-label={t('users.refresh')} title={t('users.refresh')} className={icon}>
          <RefreshCw className="w-4 h-4" />
        </button>
        <Link href={`${dashboardHref('/users/new')}?role=${current}`} className="ml-auto h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium inline-flex items-center gap-2">
          <Plus className="w-4 h-4" /> {t('users.add')}
        </Link>
      </div>

      <div role="tablist" className="flex gap-6 mt-4 border-b border-paper-line">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={current === r.id}
            onClick={() => setTab(r.id)}
            className={`h-11 inline-flex items-center gap-2 text-[16px] cursor-pointer -mb-px border-b-2 ${current === r.id ? 'border-accent text-ink font-medium' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {roleLabel(r)}
            <span className="min-w-6 h-6 px-2 rounded-full bg-paper-surface text-[13px] grid place-items-center tabular-nums">{count(r.id)}</span>
          </button>
        ))}
      </div>

      <table className="w-full text-left mt-2">
        <thead>
          <tr className="border-b border-paper-line text-[13px] uppercase tracking-wide text-muted">
            <th className="py-3 pr-4 font-medium">{t('staff.userId')}</th>
            <th className="py-3 pr-4 font-medium">{t('staff.pin')}</th>
            <th className="py-3 pr-4 font-medium">{t('staff.bypass')}</th>
            <th />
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
                <td className="py-3">
                  <div className="flex justify-end gap-2">
                    <Link href={dashboardHref(`/users/${u.userId}/history`)} aria-label={t('users.history')} title={t('users.history')} className={icon}>
                      <History className="w-4 h-4" />
                    </Link>
                    <Link href={dashboardHref(`/users/${u.userId}`)} aria-label={t('common.edit')} title={t('common.edit')} className={icon}>
                      <Pencil className="w-4 h-4" />
                    </Link>
                    {!u.isOwner && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(t('users.confirmDelete', { name: u.userId }))) return;
                          await removeUser(ownerId, u);
                          await reload();
                        }}
                        aria-label={t('users.delete')}
                        title={t('users.delete')}
                        className={`${icon} text-negative`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="py-8 text-[15px] text-muted">{t('common.soon')}</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
