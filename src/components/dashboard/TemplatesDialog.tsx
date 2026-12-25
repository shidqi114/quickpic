'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { FilterDef } from '@/lib/booth/filters';
import { MAIN_OUTLET } from '@/lib/booth/templates';
import { timeNow } from '@/lib/clock';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import { useDash, useUnsaved } from './DashContext';
import { Field, ImageField, PickSome, SelectField } from './fields';
import { useFeedback } from './Feedback';
import { Dialog, ui } from './ui';

interface Choices {
  frames: FrameTemplate[];
  filters: FilterDef[];
}

/** Add, change and delete the Owner's templates. */
export function TemplatesDialog({ templates, inUse, onSave, onDelete, onClose, ...choices }: Choices & {
  templates: OutletEvent[];
  /** How many photoboxes run a template. */
  inUse: (id: string) => number;
  /** Answers whether it was saved. */
  onSave: (template: OutletEvent) => Promise<boolean>;
  onDelete: (template: OutletEvent) => void;
  onClose: () => void;
}) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { ask } = useFeedback();
  /** The template in the form, as it was and as it is now. */
  const [open, setOpen] = useState<{ from: OutletEvent; now: OutletEvent } | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = open !== null && open.now !== open.from;
  useUnsaved(dirty);

  const edit = (template: OutletEvent) => setOpen({ from: template, now: template });
  /** Changes the template in the form. A picture that comes in after the form was closed changes nothing. */
  const change = (from: OutletEvent, part: Partial<OutletEvent>) => setOpen((o) => (o?.from === from ? { from, now: { ...o.now, ...part } } : o));
  const leave = async (then: () => void) => {
    if (!dirty || (await ask({ text: t('common.unsaved'), action: t('common.leave') }))) then();
  };
  const remove = async (e: OutletEvent) => {
    if (await ask({ text: t('event.confirmDelete', { name: e.name }), action: t('common.delete') })) onDelete(e);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!open) return;
    setSaving(true);
    if (await onSave({ ...open.now, name: open.now.name.trim() })) setOpen(null);
    setSaving(false);
  };

  return (
    <Dialog shape="wide" title={open ? open.from.name || t('event.add') : t('event.title')} onClose={() => void leave(onClose)}>
      {open ? (
        <form className="grid gap-6" onSubmit={(e) => void save(e)}>
          <TemplateFields {...choices} draft={open.now} set={(part) => change(open.from, part)} />
          <div className="flex justify-end gap-2 pb-1">
            <button type="button" onClick={() => void leave(() => setOpen(null))} className={ui.second}>
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={saving} className={ui.primary}>
              {t('common.save')}
            </button>
          </div>
        </form>
      ) : (
        <>
          {templates.length === 0 ? (
            <p className={ui.note}>{t('event.none')}</p>
          ) : (
            <ul className={`${ui.card} divide-y divide-paper-line`}>
              {templates.map((e) => {
                const booths = inUse(e.id);
                return (
                  <li key={e.id} className="flex items-center gap-3 pl-4 pr-2 py-2.5">
                    {e.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={e.logoUrl} alt="" className="w-10 h-10 shrink-0 rounded-lg object-contain bg-paper-surface" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-medium break-words">{e.name}</p>
                      <p className="text-[14px] text-muted">
                        {t(e.operatingMode === 'regular' ? 'booth.modeRegular' : 'booth.modeEvent')}
                        {booths > 0 && ` · ${t('event.inUse', { n: booths })}`}
                      </p>
                    </div>
                    <button type="button" onClick={() => edit(e)} aria-label={`${t('common.edit')} ${e.name}`} title={t('common.edit')} className={ui.icon}>
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => void remove(e)} aria-label={`${t('common.delete')} ${e.name}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" onClick={() => edit({ id: `ev-${Date.now()}`, outletId: MAIN_OUTLET, userId: ownerId, name: '', createdAt: timeNow() })} className={`${ui.ghost} justify-self-start`}>
            <Plus className="w-4 h-4" /> {t('event.add')}
          </button>
        </>
      )}
    </Dialog>
  );
}

function TemplateFields({ draft, set, frames, filters }: Choices & { draft: OutletEvent; set: (change: Partial<OutletEvent>) => void }) {
  const { t } = useDashT();
  const text = (key: 'title' | 'subtitle' | 'startLabel', label: DashKey, placeholder?: string) => (
    <Field maxLength={120} label={t(label)} value={draft[key] ?? ''} placeholder={placeholder} onChange={(v) => set({ [key]: v })} />
  );
  const image = (key: 'logoUrl' | 'backgroundUrl', label: DashKey, kind: 'logo' | 'background') => (
    <ImageField label={t(label)} value={draft[key] ?? ''} kind={kind} onChange={(v) => set({ [key]: v })} />
  );
  return (
    <div className={ui.fields}>
      <Field autoFocus required pattern=".*\S.*" maxLength={80} label={t('event.name')} value={draft.name} onChange={(name) => set({ name })} />
      <SelectField label={t('booth.mode')} value={draft.operatingMode ?? 'event'} onChange={(operatingMode) => set({ operatingMode })}>
        <option value="event">{t('booth.modeEvent')}</option>
        <option value="regular">{t('booth.modeRegular')}</option>
      </SelectField>
      {text('title', 'event.heading', draft.name)}
      {text('subtitle', 'event.subtitle')}
      {text('startLabel', 'event.startLabel')}
      {image('logoUrl', 'event.logo', 'logo')}
      {image('backgroundUrl', 'event.background', 'background')}
      <PickSome label={t('photobox.frames')} items={frames} value={draft.frameIds ?? []} onChange={(frameIds) => set({ frameIds })} />
      <PickSome label={t('photobox.filters')} items={filters.filter((f) => f.id !== 'none')} value={draft.filterIds ?? []} onChange={(filterIds) => set({ filterIds })} />
    </div>
  );
}
