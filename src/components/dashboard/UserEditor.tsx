'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Dices, Save, SlidersHorizontal } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { randomPin } from '@/lib/booth/staff';
import { ADMIN, userProblem, type TeamUser } from '@/lib/dashboard/team';
import { saveUser } from '@/lib/dashboard/teamRepo';
import { normalizeEmail } from '@/lib/dashboard/members';
import { useTeam } from '@/lib/dashboard/useTeam';
import { RolesDialog, useRoleLabel } from './RolesDialog';

const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px] w-full disabled:opacity-60';
const label = 'grid gap-1.5 text-[14px] text-muted';

/** One page for a user: `userId` is the User ID being edited, or "new". */
export function UserEditor({ userId }: { userId: string }) {
  const { t } = useDashT();
  const router = useRouter();
  const roleLabel = useRoleLabel();
  const team = useTeam();
  const isNew = userId === 'new';
  const prev: TeamUser | null = isNew ? null : team.users.find((u) => u.userId === userId) ?? null;

  const [form, setForm] = useState({ userId: '', email: '', pin: '', role: ADMIN, canBypass: false });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);

  useEffect(() => {
    if (!team.ready || loaded) return;
    if (isNew) {
      const want = new URLSearchParams(window.location.search).get('role');
      setForm({ userId: '', email: '', pin: randomPin(), role: want && team.roles.some((r) => r.id === want) ? want : 'staff', canBypass: false });
    } else if (prev) {
      setForm({ userId: prev.userId, email: prev.email, pin: '', role: prev.role, canBypass: prev.canBypass });
    } else {
      return;
    }
    setLoaded(true);
  }, [team.ready, team.roles, loaded, isNew, prev]);

  const back = dashboardHref('/users');
  if (team.ready && !isNew && !prev) {
    return (
      <div className="grid gap-4">
        <Link href={back} className="inline-flex items-center gap-2 text-[15px] text-muted hover:text-ink"><ArrowLeft className="w-4 h-4" />{t('nav.users')}</Link>
        <p className="text-[18px]">{t('users.missing')}</p>
      </div>
    );
  }
  if (!loaded) return null;

  const owner = prev?.isOwner === true;
  const emailLocked = owner || prev?.status === 'active';
  const mine = prev !== null && team.myEmail !== '' && normalizeEmail(prev.email) === normalizeEmail(team.myEmail);
  const set = (p: Partial<typeof form>) => setForm({ ...form, ...p });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const others = team.users.filter((u) => u !== prev);
    const problem = userProblem(form, others, team.roles.map((r) => r.id), { emailLocked });
    if (problem) {
      setError(
        problem === 'emailTaken' ? t('users.taken', { email: normalizeEmail(form.email) })
        : problem === 'email' ? t('users.badEmail')
        : problem === 'role' ? t('users.err.role')
        : t(`staff.err.${problem}`)
      );
      return;
    }
    setSaving(true);
    try {
      await saveUser(team.ownerId, prev, form);
      router.push(back);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-4">
        <Link href={back} className="inline-flex items-center gap-2 text-[15px] text-muted hover:text-ink w-fit"><ArrowLeft className="w-4 h-4" />{t('nav.users')}</Link>
        <h1 className="text-[clamp(26px,2.6vw,36px)] leading-none font-semibold tracking-[-0.02em]">{t(isNew ? 'users.newTitle' : 'users.editTitle')}</h1>
      </div>

      <form onSubmit={submit} className="grid gap-5 max-w-xl p-6 rounded border border-paper-line">
        <label className={label}>
          {t('staff.userId')}
          <input autoFocus required value={form.userId} onChange={(e) => set({ userId: e.target.value })} className={input} />
        </label>
        <label className={label}>
          {t('users.email')}
          <input type="email" required={!emailLocked} disabled={emailLocked} value={form.email} onChange={(e) => set({ email: e.target.value })} className={input} />
        </label>
        <label className={label}>
          {t(isNew ? 'staff.pin' : 'users.newPin')}
          <span className="flex gap-2">
            <input value={form.pin} inputMode="numeric" maxLength={6} placeholder={isNew ? '' : '••••••'} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, '') })} className={`${input} tabular-nums`} />
            <button type="button" onClick={() => set({ pin: randomPin() })} aria-label={t('staff.random')} title={t('staff.random')} className="w-11 h-11 shrink-0 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface">
              <Dices className="w-4 h-4" />
            </button>
          </span>
        </label>
        <div className={label}>
          <span className="flex items-center justify-between">
            <label htmlFor="user-role">{t('users.role')}</label>
            <button type="button" onClick={() => setRolesOpen(true)} className="inline-flex items-center gap-1.5 text-[14px] text-ink cursor-pointer hover:text-accent">
              <SlidersHorizontal className="w-4 h-4" /> {t('users.manageRoles')}
            </button>
          </span>
          <select id="user-role" value={form.role} disabled={owner} onChange={(e) => set({ role: e.target.value })} className={input}>
            {team.roles.map((r) => (
              <option key={r.id} value={r.id}>{roleLabel(r)}</option>
            ))}
          </select>
          {mine && !owner && form.role !== prev?.role && <p className="text-[14px] text-ink">{t('users.selfWarn')}</p>}
        </div>
        <label className="flex items-center gap-3 text-[16px]">
          <input type="checkbox" checked={form.canBypass} onChange={(e) => set({ canBypass: e.target.checked })} className="w-5 h-5 accent-accent" />
          {t('staff.bypass')}
        </label>
        {error && <p role="alert" className="text-[15px] text-negative">{error}</p>}
        <div className="flex gap-2 pt-1">
          <Link href={back} className="h-11 px-5 rounded border border-paper-control text-[16px] inline-flex items-center hover:bg-paper-surface">{t('common.cancel')}</Link>
          <button type="submit" disabled={saving} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2 disabled:opacity-60">
            <Save className="w-4 h-4" /> {t('common.save')}
          </button>
        </div>
      </form>

      {rolesOpen && (
        <RolesDialog
          ownerId={team.ownerId}
          roles={team.roles}
          users={team.users}
          onClose={() => setRolesOpen(false)}
          onChanged={async () => {
            await team.reload();
          }}
        />
      )}
    </div>
  );
}
