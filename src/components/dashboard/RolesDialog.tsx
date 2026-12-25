'use client';

import React, { useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { timeNow } from '@/lib/clock';
import { NAV } from '@/lib/dashboard/access';
import { newRoleId, roleProblem, type Role } from '@/lib/dashboard/roles';
import { saveRole } from '@/lib/dashboard/rolesRepo';
import { ADMIN, STAFF } from '@/lib/dashboard/team';
import { removeRole } from '@/lib/dashboard/teamRepo';
import type { Loaded } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { useDash } from './DashContext';
import { Field } from './fields';
import { useFeedback } from './Feedback';
import { Check, Dialog, ui } from './ui';
import { useRoleLabel, type Team } from './useTeam';

const EMPTY = { name: '', pages: [] };
const sameChoice = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Add, change and delete Roles. Admin is built in and locked. */
export function RolesDialog({ team, data: { roles, users }, onClose }: { team: Loaded<Team>; data: Team; onClose: () => void }) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { ask, act } = useFeedback();
  const label = useRoleLabel();
  /** The Role on the right, with its name as it reads on screen. */
  const named = (r: Role): Role => ({ ...r, name: label(r) });
  const [draft, setDraft] = useState<Role>(() => named(roles[1] ?? roles[0]));

  const saved = roles.find((r) => r.id === draft.id);
  const before = saved ? named(saved) : EMPTY;
  const locked = draft.id === ADMIN;
  const dirty = draft.name !== before.name || !sameChoice(draft.pages, before.pages);

  const leave = async (then: () => void) => {
    if (!dirty || (await ask({ text: t('common.unsaved'), action: t('common.leave') }))) then();
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    const createdAt = saved ? saved.createdAt : timeNow();
    // Left at its own name, Staff keeps following the dashboard's language.
    const role: Role = { id: draft.id, name: draft.id === STAFF && name === t('users.staff') ? '' : name, pages: draft.pages, createdAt };
    await act(async () => {
      await saveRole(ownerId, role);
      team.change((d) => ({ ...d, roles: saved ? d.roles.map((r) => (r.id === role.id ? role : r)) : [...d.roles, role] }));
      setDraft(named(role));
    }, t('common.saved'));
  };

  const remove = async () => {
    const gone = users.filter((u) => u.role === draft.id && !u.isOwner).map((u) => u.userId);
    const text = gone.length ? t('roles.confirm', { role: before.name, names: gone.join(', ') }) : t('roles.confirmEmpty', { role: before.name });
    if (!(await ask({ text, action: t('common.delete') }))) return;
    const done = await act(() => removeRole(ownerId, draft.id, users));
    // Some of its Users may be gone already.
    if (!done) return team.reload();
    team.change((d) => ({ roles: d.roles.filter((r) => r.id !== draft.id), users: d.users.filter((u) => !gone.includes(u.userId)) }));
    setDraft(named(roles[0]));
  };

  return (
    <Dialog shape="wide" title={t('roles.title')} onClose={() => void leave(onClose)}>
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <div className="grid content-start gap-1">
          {(saved ? roles : [...roles, draft]).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => r.id !== draft.id && void leave(() => setDraft(named(r)))}
              aria-pressed={r.id === draft.id}
              className={`h-10 px-3 rounded-xl text-left text-[15px] cursor-pointer inline-flex items-center gap-2 min-w-0 ${r.id === draft.id ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
            >
              <span className="truncate flex-1">{label(r) || t('roles.new')}</span>
              {r.id === ADMIN && <Lock className="w-3.5 h-3.5 shrink-0" />}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void leave(() => setDraft({ id: newRoleId(), createdAt: 0, ...EMPTY }))}
            className="h-10 px-3 rounded-xl text-left text-[15px] cursor-pointer inline-flex items-center gap-2 text-muted hover:text-ink hover:bg-paper-surface"
          >
            <Plus className="w-4 h-4" /> {t('roles.new')}
          </button>
        </div>
        <form key={draft.id} onSubmit={(e) => void save(e)} className="grid content-start gap-5">
          <Field
            autoFocus={!saved}
            required
            pattern=".*\S.*"
            maxLength={40}
            disabled={locked}
            label={t('roles.name')}
            value={draft.name}
            problem={roleProblem(draft.name, roles.filter((r) => r.id !== draft.id).map(label)) === 'nameTaken' && t('roles.err.nameTaken')}
            onChange={(name) => setDraft({ ...draft, name })}
          />
          <fieldset disabled={locked}>
            <legend className="text-[14px] font-medium text-muted">{t('roles.pages')}</legend>
            <div className="grid sm:grid-cols-2 gap-x-6">
              {NAV.map(({ key }) => (
                <Check
                  key={key}
                  label={t(`nav.${key}`)}
                  checked={draft.pages.includes(key)}
                  onChange={(on) => setDraft({ ...draft, pages: on ? [...draft.pages, key] : draft.pages.filter((p) => p !== key) })}
                />
              ))}
            </div>
          </fieldset>
          {!locked && (
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!dirty} className={ui.primary}>
                {t('common.save')}
              </button>
              {saved && (
                <button type="button" onClick={() => void remove()} className={`${ui.second} text-negative`}>
                  {t('roles.delete')}
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </Dialog>
  );
}
