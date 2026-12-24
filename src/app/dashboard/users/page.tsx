'use client';

import { useState } from 'react';
import { Eye, EyeOff, History, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import { useRoleLabel, useTeam } from '@/components/dashboard/useTeam';
import { ADMIN, searchUsers, type TeamUser } from '@/lib/dashboard/team';
import { removeUser } from '@/lib/dashboard/teamRepo';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

export default function UsersPage() {
  const { t } = useDashT();
  const { ownerId, role } = useDash();
  const { ask, act } = useFeedback();
  const roleLabel = useRoleLabel();
  const team = useTeam();
  const [tab, setTab] = useState(ADMIN);
  const [query, setQuery] = useState('');
  // PINs, invites and Roles can only be changed by the Owner and admins.
  const manages = role === 'owner' || role === 'admin';

  const remove = async (u: TeamUser) => {
    if (!(await ask({ text: t('users.confirmDelete', { name: u.userId }), action: t('common.delete') }))) return;
    if (await act(() => removeUser(ownerId, u))) team.change((d) => ({ ...d, users: d.users.filter((x) => x.userId !== u.userId) }));
  };

  return (
    <>
      <PageHeader title={t('nav.users')}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('photobox.search')} aria-label={t('photobox.search')} className={`${ui.input} pl-9 w-56`} />
          </label>
          <button type="button" onClick={team.reload} disabled={team.busy} aria-label={t('common.refresh')} title={t('common.refresh')} className={`${ui.icon} w-11 h-11`}>
            <RefreshCw className={`w-4 h-4 ${team.busy ? 'animate-spin' : ''}`} />
          </button>
          {manages && (
            <DashLink href={dashboardHref(`/users/new?role=${tab}`)} className={ui.primary}>
              <Plus className="w-4 h-4" /> {t('users.add')}
            </DashLink>
          )}
        </div>
      </PageHeader>

      <Ready of={team}>
        {({ users, roles }) => {
          const found = searchUsers(users, query);
          const current = roles.some((r) => r.id === tab) ? tab : ADMIN;
          const rows = found.filter((u) => u.role === current);
          return (
            <>
              <div className="flex gap-6 mt-4 border-b border-paper-line overflow-x-auto">
                {roles.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={current === r.id}
                    onClick={() => setTab(r.id)}
                    className={`h-11 inline-flex items-center gap-2 text-[16px] whitespace-nowrap cursor-pointer border-b-2 ${current === r.id ? 'border-accent font-medium' : 'border-transparent text-muted hover:text-ink'}`}
                  >
                    {roleLabel(r)}
                    <span className="min-w-6 h-6 px-2 rounded-full bg-paper-surface text-[13px] grid place-items-center tabular-nums">{found.filter((u) => u.role === r.id).length}</span>
                  </button>
                ))}
              </div>
              {rows.length === 0 ? (
                <p className={`mt-6 ${ui.note}`}>{t(query.trim() ? 'common.noMatch' : 'users.none')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[16px]">
                    <thead>
                      <tr>
                        <th scope="col" className={`${ui.th} pl-0`}>
                          {t('staff.userId')}
                        </th>
                        {manages && (
                          <th scope="col" className={ui.th}>
                            {t('staff.pin')}
                          </th>
                        )}
                        <th scope="col" className={ui.th}>
                          {t('staff.bypass')}
                        </th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((u) => (
                        <Row key={u.userId} user={u} manages={manages} onDelete={() => void remove(u)} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </Ready>
    </>
  );
}

function Row({ user, manages, onDelete }: { user: TeamUser; manages: boolean; onDelete: () => void }) {
  const { t } = useDashT();
  const [open, setOpen] = useState(false);
  const page = dashboardHref(`/users/${encodeURIComponent(user.userId)}`);
  return (
    <tr className={ui.row}>
      <td className={`${ui.td} pl-0`}>
        <p>{user.userId}</p>
        {user.email ? <p className="text-[14px] text-muted">{user.email}</p> : <p className="text-[14px] text-negative">{t('users.emailNeeded')}</p>}
        {user.status === 'invited' && <p className="text-[14px] text-muted">{t('users.pending')}</p>}
      </td>
      {manages && (
        <td className={`${ui.td} tabular-nums whitespace-nowrap`}>
          {user.pin ? (
            <span className="inline-flex items-center gap-1">
              <span className="w-16">{open ? user.pin : '••••••'}</span>
              <button type="button" onClick={() => setOpen(!open)} aria-label={t(open ? 'staff.hide' : 'staff.show')} title={t(open ? 'staff.hide' : 'staff.show')} className="w-10 h-10 rounded grid place-items-center text-muted hover:text-ink cursor-pointer">
                {open ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </span>
          ) : (
            '—'
          )}
        </td>
      )}
      <td className={ui.td}>{t(user.canBypass ? 'photobox.on' : 'photobox.off')}</td>
      <td className={ui.td}>
        <div className="flex justify-end gap-2">
          <DashLink href={`${page}/history`} aria-label={`${t('users.history')} ${user.userId}`} title={t('users.history')} className={ui.icon}>
            <History className="w-4 h-4" />
          </DashLink>
          {manages && (
            <DashLink href={page} aria-label={`${t('common.edit')} ${user.userId}`} title={t('common.edit')} className={ui.icon}>
              <Pencil className="w-4 h-4" />
            </DashLink>
          )}
          {manages && !user.isOwner && (
            <button type="button" onClick={onDelete} aria-label={`${t('common.delete')} ${user.userId}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
