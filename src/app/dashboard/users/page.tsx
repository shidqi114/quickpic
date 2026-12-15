'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Pencil, Trash2, UserPlus, Dices, X } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { getCachedUser } from '@/lib/firebase';
import { isEmail, normalizeEmail, type Invite, type Member, type MemberRole } from '@/lib/dashboard/members';
import { listInvites, listMembers, revokeInvite, saveInvite, setMemberRole } from '@/lib/dashboard/memberRepo';
import { deleteStaff, listStaff, saveStaff, type StaffEntry } from '@/lib/booth/staffRepo';
import { normalizeUserId, randomPin, staffProblem } from '@/lib/booth/staff';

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
  const [tab, setTab] = useState<'admin' | 'staff'>('admin');
  const [staff, setStaff] = useState<StaffEntry[]>([]);
  const [editing, setEditing] = useState<{ userId: string; pin: string; canBypass: boolean; isNew: boolean } | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  const [staffError, setStaffError] = useState('');

  const load = useCallback(async (owner: string) => {
    const [m, i] = await Promise.all([listMembers(owner), listInvites(owner)]);
    setMembers(m);
    setInvites(i);
    setStaff(await listStaff(owner));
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

  const saveStaffForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const others = staff.filter((s) => s.userId !== normalizeUserId(editing.userId)).map((s) => ({ userId: s.userId, pin: s.pin }));
    const all = editing.isNew ? staff.map((s) => ({ userId: s.userId, pin: s.pin })) : others;
    const problem = staffProblem(editing.userId, editing.pin, all);
    if (problem) return setStaffError(t(`staff.err.${problem}`));
    const prev = staff.find((s) => s.userId === normalizeUserId(editing.userId));
    await saveStaff(ownerId, editing.userId, editing.pin, editing.canBypass, prev?.createdAt);
    setEditing(null);
    setStaffError('');
    await load(ownerId);
  };

  const tabBtn = (k: 'admin' | 'staff') => (
    <button
      type="button"
      aria-pressed={tab === k}
      onClick={() => setTab(k)}
      className={`h-10 px-5 rounded border text-[15px] cursor-pointer ${tab === k ? 'bg-ink text-paper border-ink' : 'border-paper-control hover:bg-paper-surface'}`}
    >
      {t(`users.${k}`)}
    </button>
  );

  return (
    <>
      <PageHeader title={t('nav.users')} />
      <div className="flex gap-2 pt-6">{tabBtn('admin')}{tabBtn('staff')}</div>

      {tab === 'staff' && (
        <div className="py-6 grid gap-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] text-muted">{staff.length === 0 ? t('staff.fallback') : ''}</p>
            {!editing && (
              <button type="button" onClick={() => setEditing({ userId: '', pin: randomPin(), canBypass: false, isNew: true })} className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4" /> {t('staff.add')}
              </button>
            )}
          </div>
          {editing && (
            <form onSubmit={saveStaffForm} className="grid gap-3 p-4 rounded bg-paper-surface">
              <div className="flex flex-wrap items-end gap-4">
                <label className={label}>
                  {t('staff.userId')}
                  <input autoFocus required value={editing.userId} disabled={!editing.isNew} onChange={(e) => setEditing({ ...editing, userId: e.target.value })} className={`${input} disabled:opacity-60`} />
                </label>
                <label className={label}>
                  {t('staff.pin')}
                  <span className="flex gap-2">
                    <input value={editing.pin} inputMode="numeric" maxLength={6} onChange={(e) => setEditing({ ...editing, pin: e.target.value.replace(/\D/g, '') })} className={`${input} w-32 tabular-nums`} />
                    <button type="button" onClick={() => setEditing({ ...editing, pin: randomPin() })} aria-label={t('staff.random')} title={t('staff.random')} className="w-10 h-10 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper">
                      <Dices className="w-4 h-4" />
                    </button>
                  </span>
                </label>
                <label className="flex items-center gap-2 text-[15px] h-10">
                  <input type="checkbox" checked={editing.canBypass} onChange={(e) => setEditing({ ...editing, canBypass: e.target.checked })} className="w-4 h-4 accent-accent" />
                  {t('staff.bypass')}
                </label>
                <button type="submit" className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[15px] font-medium cursor-pointer">{t('common.save')}</button>
                <button type="button" onClick={() => { setEditing(null); setStaffError(''); }} className={ghost}>{t('common.cancel')}</button>
              </div>
              {staffError && <p role="alert" className="text-[15px] text-negative">{staffError}</p>}
            </form>
          )}
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-paper-line text-[13px] uppercase tracking-wide text-muted">
                <th className="py-2 pr-4 font-medium">{t('staff.userId')}</th>
                <th className="py-2 pr-4 font-medium">{t('staff.pin')}</th>
                <th className="py-2 pr-4 font-medium">{t('staff.bypass')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {staff.map((s) => {
                const open = shown.includes(s.userId);
                return (
                  <tr key={s.userId}>
                    <td className="py-3 pr-4 text-[16px]">{s.userId}</td>
                    <td className="py-3 pr-4 text-[16px] tabular-nums">
                      <span className="inline-flex items-center gap-2">
                        {open ? s.pin || '—' : '••••••'}
                        <button type="button" onClick={() => setShown(open ? shown.filter((x) => x !== s.userId) : [...shown, s.userId])} aria-label={t(open ? 'staff.hide' : 'staff.show')} title={t(open ? 'staff.hide' : 'staff.show')} className="w-8 h-8 rounded grid place-items-center text-muted hover:text-ink cursor-pointer">
                          {open ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[15px]">{s.canBypass ? t('photobox.on') : t('photobox.off')}</td>
                    <td className="py-3">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditing({ userId: s.userId, pin: s.pin, canBypass: s.canBypass, isNew: false })} aria-label={t('common.edit')} title={t('common.edit')} className="w-10 h-10 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(t('staff.confirmDelete', { name: s.userId }))) return;
                            await deleteStaff(ownerId, s.userId);
                            await load(ownerId);
                          }}
                          aria-label={t('photobox.delete')}
                          title={t('photobox.delete')}
                          className="w-10 h-10 rounded border border-paper-control grid place-items-center text-negative cursor-pointer hover:bg-paper-surface"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'admin' && (<>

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
      </>)}
    </>
  );
}
