'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dices, Save, SlidersHorizontal } from 'lucide-react';
import { PIN_LENGTH, randomPin } from '@/lib/booth/staff';
import { normalizeEmail } from '@/lib/dashboard/members';
import { STAFF, userProblem, type TeamUser, type UserProblem } from '@/lib/dashboard/team';
import { saveUser, type UserForm } from '@/lib/dashboard/teamRepo';
import type { Loaded } from '@/lib/dashboard/useLoad';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { dashboardHref, usersPath } from '@/lib/routes';
import { DashLink, useDash, useUnsaved } from './DashContext';
import { Field } from './fields';
import { useFeedback } from './Feedback';
import { PageHeader } from './PageHeader';
import { RolesDialog } from './RolesDialog';
import { Check, Ready, ui } from './ui';
import { useRoleLabel, useTeam, type Team } from './useTeam';

/** The page of one User. Without a User ID it adds a new one. */
export function UserEditor({ userId }: { userId?: string }) {
  const { t } = useDashT();
  const { manages } = useDash();
  const team = useTeam();
  // The Role whose list this page was opened from.
  const from = useSearchParams().get('role');
  return (
    <>
      <PageHeader back={usersPath(from)} title={t(userId ? 'users.editTitle' : 'users.add')} />
      <Ready of={team}>
        {(data) => {
          const prev = data.users.find((u) => u.userId === userId);
          if (!manages || (userId && !prev)) return <p className={`mt-6 ${ui.note}`}>{t(manages ? 'users.missing' : 'auth.pageDenied')}</p>;
          return <EditForm team={team} data={data} prev={prev ?? null} from={from} />;
        }}
      </Ready>
    </>
  );
}

function EditForm({ team, data: { users, roles }, prev, from }: { team: Loaded<Team>; data: Team; prev: TeamUser | null; from: string | null }) {
  const { t } = useDashT();
  const { user, ownerId } = useDash();
  const { act } = useFeedback();
  const router = useRouter();
  const roleLabel = useRoleLabel();
  const [start] = useState<UserForm>(() =>
    prev
      ? { userId: prev.userId, email: prev.email, pin: '', role: prev.role, canBypass: prev.canBypass }
      : { userId: '', email: '', pin: randomPin(), role: roles.find((r) => r.id === from)?.id ?? STAFF, canBypass: false }
  );
  const [form, setForm] = useState(start);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  useUnsaved(!saving && (Object.keys(start) as Array<keyof UserForm>).some((k) => form[k] !== start[k]));

  const set = (change: Partial<UserForm>) => setForm((f) => ({ ...f, ...change }));
  // The email of an account that signed up is its sign-in, and nobody changes their own Role.
  const emailLocked = prev?.status === 'owner' || prev?.status === 'active';
  const roleLocked = prev !== null && (prev.isOwner || prev.uid === user.uid);
  const role = roles.find((r) => r.id === form.role)?.id ?? '';

  const problem = userProblem(form, users.filter((u) => u !== prev), roles.map((r) => r.id), { emailLocked });
  const wrong = (texts: Partial<Record<UserProblem, DashKey>>) => {
    const key = checked && problem ? texts[problem] : undefined;
    return key ? t(key, { email: normalizeEmail(form.email) }) : false;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return setChecked(true);
    setSaving(true);
    if (await act(() => saveUser(ownerId, prev, form), t('common.saved'))) router.push(dashboardHref(usersPath(form.role)));
    else setSaving(false);
  };

  return (
    <>
      <form onSubmit={(e) => void save(e)} className="mt-6 grid gap-5 max-w-xl p-6 rounded border border-paper-line">
        <Field autoFocus={!prev} required maxLength={40} label={t('staff.userId')} value={form.userId} problem={wrong({ userId: 'staff.err.userId', userTaken: 'staff.err.userTaken' })} onChange={(v) => set({ userId: v })} />
        <Field
          type="email"
          required={!emailLocked}
          disabled={emailLocked}
          label={t('users.email')}
          value={form.email}
          problem={wrong({ email: 'users.badEmail', emailTaken: 'users.taken' })}
          onChange={(v) => set({ email: v })}
        />
        <div className="flex gap-2 items-start">
          <Field
            className="flex-1"
            inputMode="numeric"
            autoComplete="off"
            maxLength={PIN_LENGTH}
            placeholder={prev?.pin ? '••••••' : ''}
            label={t(prev?.pin ? 'users.newPin' : 'staff.pin')}
            value={form.pin}
            problem={wrong({ pin: 'staff.err.pin', pinTaken: 'staff.err.pinTaken' })}
            onChange={(v) => set({ pin: v.replace(/\D/g, '') })}
          />
          <button type="button" onClick={() => set({ pin: randomPin() })} aria-label={t('staff.random')} title={t('staff.random')} className={`${ui.icon} w-11 h-11 mt-[25px]`}>
            <Dices className="w-4 h-4" />
          </button>
        </div>
        <div className={ui.label}>
          <span className="flex items-center justify-between">
            <label htmlFor="user-role">{t('users.role')}</label>
            <button type="button" onClick={() => setRolesOpen(true)} className="inline-flex items-center gap-1.5 text-ink cursor-pointer hover:text-accent">
              <SlidersHorizontal className="w-4 h-4" /> {t('users.manageRoles')}
            </button>
          </span>
          <select id="user-role" required disabled={roleLocked} value={role} onChange={(e) => set({ role: e.target.value })} className={`${ui.input} w-full disabled:opacity-60`}>
            {!role && <option value="" />}
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
        </div>
        <Check label={t('staff.bypass')} checked={form.canBypass} onChange={(canBypass) => set({ canBypass })} />
        <div className="flex gap-2">
          <DashLink href={dashboardHref(usersPath(from))} className={ui.second}>
            {t('common.cancel')}
          </DashLink>
          <button type="submit" disabled={saving} className={ui.primary}>
            <Save className="w-4 h-4" /> {t('common.save')}
          </button>
        </div>
      </form>
      {rolesOpen && <RolesDialog team={team} data={{ users, roles }} onClose={() => setRolesOpen(false)} />}
    </>
  );
}
