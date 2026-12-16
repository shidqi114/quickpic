'use client';

import React, { useState } from 'react';
import { Lock, Plus, X } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import { NAV, type NavKey } from '@/lib/dashboard/access';
import { newRoleId, roleProblem, type Role } from '@/lib/dashboard/roles';
import { saveRole } from '@/lib/dashboard/rolesRepo';
import { removeRole } from '@/lib/dashboard/teamRepo';
import type { TeamUser } from '@/lib/dashboard/team';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';

export const useRoleLabel = () => {
  const { t } = useDashT();
  return (r: Role) => r.name || t(`users.${r.id}`);
};

/** Add, edit and delete roles over the user being edited. Admin is built in and locked. */
export function RolesDialog({ ownerId, roles, users, onClose, onChanged }: { ownerId: string; roles: Role[]; users: TeamUser[]; onClose: () => void; onChanged: () => Promise<void> }) {
  const { t } = useDashT();
  const label = useRoleLabel();
  const [id, setId] = useState(roles[1]?.id ?? 'admin');
  const [draft, setDraft] = useState<Role | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const list = draft && !roles.some((r) => r.id === draft.id) ? [...roles, draft] : roles;
  const current = draft?.id === id ? draft : roles.find((r) => r.id === id) ?? roles[0];
  const locked = current.id === 'admin';
  const named = (r: Role) => r.id === 'staff' && !r.name ? t('users.staff') : label(r);
  const affected = users.filter((u) => u.role === current.id && !u.isOwner);

  const edit = (patch: Partial<Role>) => setDraft({ ...current, ...patch });
  const pick = (r: Role) => {
    setId(r.id);
    setDraft(null);
    setError('');
    setConfirming(false);
  };

  const save = async () => {
    const problem = roleProblem(named(current), list.filter((r) => r.id !== current.id).map(named));
    if (problem) return setError(t(`roles.err.${problem}`));
    await saveRole(ownerId, current);
    setDraft(null);
    setError('');
    await onChanged();
  };

  const add = () => {
    const r: Role = { id: newRoleId(), name: '', pages: [], createdAt: Date.now() };
    setDraft(r);
    setId(r.id);
    setError('');
    setConfirming(false);
  };

  const remove = async () => {
    await removeRole(ownerId, current.id, users);
    setConfirming(false);
    setDraft(null);
    setId('admin');
    await onChanged();
  };

  const toggle = (k: NavKey) => edit({ pages: current.pages.includes(k) ? current.pages.filter((p) => p !== k) : [...current.pages, k] });

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t('roles.title')}>
      <div className="bg-paper rounded w-full max-w-3xl max-h-[88vh] overflow-hidden grid grid-rows-[auto_1fr]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-paper-line">
          <h2 className="text-[20px] font-semibold">{t('roles.title')}</h2>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="w-10 h-10 rounded grid place-items-center cursor-pointer hover:bg-paper-surface">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid md:grid-cols-[220px_1fr] min-h-0">
          <div className="border-b md:border-b-0 md:border-r border-paper-line p-3 grid content-start gap-1 overflow-y-auto">
            {list.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => pick(r)}
                aria-current={r.id === current.id}
                className={`h-10 px-3 rounded text-left text-[15px] cursor-pointer inline-flex items-center gap-2 ${r.id === current.id ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
              >
                <span className="truncate flex-1">{named(r) || t('roles.new')}</span>
                {r.id === 'admin' && <Lock className="w-3.5 h-3.5 shrink-0" />}
              </button>
            ))}
            <button type="button" onClick={add} className="h-10 px-3 rounded text-left text-[15px] cursor-pointer inline-flex items-center gap-2 text-muted hover:text-ink hover:bg-paper-surface">
              <Plus className="w-4 h-4" /> {t('roles.new')}
            </button>
          </div>
          <div className="p-6 grid content-start gap-5 overflow-y-auto">
            <label className="grid gap-1 text-[14px] text-muted">
              {t('roles.name')}
              <input value={locked ? named(current) : current.name || (current.id === 'staff' ? t('users.staff') : '')} disabled={locked} onChange={(e) => edit({ name: e.target.value })} className={`${input} max-w-sm disabled:opacity-60`} />
            </label>
            <fieldset className="grid gap-2">
              <legend className="text-[14px] text-muted pb-1">{t('roles.pages')}</legend>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
                {NAV.map((n) => (
                  <label key={n.key} className="flex items-center gap-2 h-9 text-[15px]">
                    <input type="checkbox" disabled={locked} checked={locked || current.pages.includes(n.key)} onChange={() => toggle(n.key)} className="w-4 h-4 accent-accent" />
                    {t(`nav.${n.key}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {error && <p role="alert" className="text-[15px] text-negative">{error}</p>}
            {confirming ? (
              <div className="grid gap-3 p-4 rounded bg-paper-surface">
                <p className="text-[15px]">
                  {affected.length ? t('roles.confirm', { role: named(current), names: affected.map((u) => u.userId).join(', ') }) : t('roles.confirmEmpty', { role: named(current) })}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void remove()} className="h-10 px-5 rounded bg-negative text-white text-[15px] font-medium cursor-pointer">{t('roles.delete')}</button>
                  <button type="button" onClick={() => setConfirming(false)} className="h-10 px-4 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper">{t('common.cancel')}</button>
                </div>
              </div>
            ) : (
              !locked && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => void save()} className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[15px] font-medium cursor-pointer">{t('common.save')}</button>
                  {roles.some((r) => r.id === current.id) && (
                    <button type="button" onClick={() => setConfirming(true)} className="h-10 px-4 rounded border border-paper-control text-negative text-[15px] cursor-pointer hover:bg-paper-surface">{t('roles.delete')}</button>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
