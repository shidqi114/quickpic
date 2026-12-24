'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { SearchField } from '@/components/dashboard/fields';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, Refresh, ui } from '@/components/dashboard/ui';
import { useRoleLabel, useTeam } from '@/components/dashboard/useTeam';
import { ADMIN, searchUsers, type TeamUser } from '@/lib/dashboard/team';
import { removeUser } from '@/lib/dashboard/teamRepo';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

export default function UsersPage() {
  const { t } = useDashT();
  const { user, ownerId, manages } = useDash();
  const { ask, act } = useFeedback();
  const roleLabel = useRoleLabel();
  const team = useTeam();
  const [tab, setTab] = useState(useSearchParams().get('role') ?? ADMIN);
  const [query, setQuery] = useState('');

  const remove = async (u: TeamUser) => {
    if (!(await ask({ text: t('users.confirmDelete', { name: u.userId }), action: t('common.delete') }))) return;
    if (await act(() => removeUser(ownerId, u))) team.change((d) => ({ ...d, users: d.users.filter((x) => x.userId !== u.userId) }));
  };

  return (
    <>
      <PageHeader title={t('nav.users')}>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField value={query} onChange={setQuery} />
          <Refresh of={team} />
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
                          <th scope="col" className={`${ui.th} hidden sm:table-cell`}>
                            {t('staff.pin')}
                          </th>
                        )}
                        <th scope="col" className={`${ui.th} hidden sm:table-cell`}>
                          {t('staff.bypass')}
                        </th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((u) => (
                        <Row key={u.userId} user={u} manages={manages} onDelete={manages && !u.isOwner && u.uid !== user.uid ? () => void remove(u) : undefined} />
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

/** One User. Nobody deletes the Owner or themselves, so those rows have no `onDelete`. */
function Row({ user, manages, onDelete }: { user: TeamUser; manages: boolean; onDelete?: () => void }) {
  const { t } = useDashT();
  const [open, setOpen] = useState(false);
  const pin = user.pin ? (
    <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
      <span className="w-16">{open ? user.pin : '••••••'}</span>
      <button type="button" onClick={() => setOpen(!open)} aria-label={t(open ? 'staff.hide' : 'staff.show')} title={t(open ? 'staff.hide' : 'staff.show')} className="w-10 h-10 rounded grid place-items-center text-muted hover:text-ink cursor-pointer">
        {open ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </span>
  ) : null;
  const page = (sub = '') => dashboardHref(`/users/${encodeURIComponent(user.userId)}${sub}?role=${user.role}`);
  return (
    <tr className={ui.row}>
      <td className={`${ui.td} pl-0`}>
        <p>{user.userId}</p>
        {user.email ? <p className="text-[14px] text-muted break-all">{user.email}</p> : <p className="text-[14px] text-negative">{t('users.emailNeeded')}</p>}
        {user.status === 'invited' && <p className="text-[14px] text-muted">{t('users.pending')}</p>}
        {/* On phones the other columns stand here, so the buttons stay in view. */}
        {user.canBypass && <p className="text-[14px] text-muted sm:hidden">{t('staff.bypass')}</p>}
        {manages && <div className="sm:hidden">{pin}</div>}
      </td>
      {manages && <td className={`${ui.td} hidden sm:table-cell`}>{pin ?? '—'}</td>}
      <td className={`${ui.td} hidden sm:table-cell`}>{t(user.canBypass ? 'photobox.on' : 'photobox.off')}</td>
      <td className={`${ui.td} max-sm:pr-0`}>
        <div className="flex justify-end gap-2">
          <DashLink href={page('/history')} aria-label={`${t('users.history')} ${user.userId}`} title={t('users.history')} className={ui.icon}>
            <History className="w-4 h-4" />
          </DashLink>
          {manages && (
            <DashLink href={page()} aria-label={`${t('common.edit')} ${user.userId}`} title={t('common.edit')} className={ui.icon}>
              <Pencil className="w-4 h-4" />
            </DashLink>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete} aria-label={`${t('common.delete')} ${user.userId}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
