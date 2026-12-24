'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { FilterDef } from '@/lib/booth/filters';
import { MAIN_OUTLET } from '@/lib/booth/templates';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import { useDash, useUnsaved } from './DashContext';
import { Field, ImageField, PickSome, SelectField } from './fields';
import { useFeedback } from './Feedback';
import { ui } from './ui';

interface Choices {
  frames: FrameTemplate[];
  filters: FilterDef[];
}

interface FormProps extends Choices {
  initial: OutletEvent;
  /** Answers whether it was saved. */
  onSave: (template: OutletEvent) => Promise<boolean>;
  onClose: () => void;
}

/** The Owner's templates, edited in place. */
export function TemplateList({ templates, inUse, onSave, onDelete, ...choices }: Choices & {
  templates: OutletEvent[];
  /** How many photoboxes run a template. */
  inUse: (id: string) => number;
  onSave: FormProps['onSave'];
  onDelete: (template: OutletEvent) => void;
}) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { ask } = useFeedback();
  const [open, setOpen] = useState<OutletEvent | null>(null);
  const form = open && <TemplateForm key={open.id} initial={open} onSave={onSave} onClose={() => setOpen(null)} {...choices} />;
  const isNew = open && !templates.some((e) => e.id === open.id);

  const remove = async (e: OutletEvent) => {
    if (await ask({ text: t('event.confirmDelete', { name: e.name }), action: t('common.delete') })) onDelete(e);
  };

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3 min-h-10">
        <h2 className={ui.heading}>{t('event.title')}</h2>
        {!open && (
          <button type="button" onClick={() => setOpen({ id: `ev-${Date.now()}`, outletId: MAIN_OUTLET, userId: ownerId, name: '', createdAt: Date.now() })} className={ui.ghost}>
            <Plus className="w-4 h-4" /> {t('event.add')}
          </button>
        )}
      </div>
      {templates.length === 0 && !isNew ? (
        <p className={ui.note}>{t('event.none')}</p>
      ) : (
        <ul className="border border-paper-line rounded divide-y divide-paper-line">
          {isNew && <li>{form}</li>}
          {templates.map((e) => {
            const booths = inUse(e.id);
            return (
              <li key={e.id}>
                <div className="flex items-center gap-3 px-4 py-3">
                  {e.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.logoUrl} alt="" className="w-10 h-10 shrink-0 rounded object-contain bg-paper-surface" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-medium break-words">{e.name}</p>
                    <p className="text-[14px] text-muted">
                      {t(e.operatingMode === 'regular' ? 'booth.modeRegular' : 'booth.modeEvent')}
                      {booths > 0 && ` · ${t('event.inUse', { n: booths })}`}
                    </p>
                  </div>
                  <button type="button" onClick={() => setOpen(open?.id === e.id ? null : e)} aria-expanded={open?.id === e.id} aria-label={`${t('common.edit')} ${e.name}`} title={t('common.edit')} className={ui.icon}>
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => void remove(e)} aria-label={`${t('common.delete')} ${e.name}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {open?.id === e.id && form}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TemplateForm({ initial, frames, filters, onSave, onClose }: FormProps) {
  const { t } = useDashT();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  useUnsaved(draft !== initial);

  const set = (change: Partial<OutletEvent>) => setDraft((d) => ({ ...d, ...change }));
  const text = (key: 'title' | 'subtitle' | 'startLabel', label: DashKey, placeholder?: string) => (
    <Field label={t(label)} value={draft[key] ?? ''} placeholder={placeholder} onChange={(v) => set({ [key]: v })} />
  );
  const image = (key: 'logoUrl' | 'backgroundUrl', label: DashKey, kind: 'logo' | 'background') => (
    <ImageField label={t(label)} value={draft[key] ?? ''} kind={kind} onChange={(v) => set({ [key]: v })} />
  );

  return (
    <form
      className="grid gap-5 p-4 bg-paper-surface"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        if (await onSave({ ...draft, name: draft.name.trim() })) onClose();
        else setSaving(false);
      }}
    >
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
      </div>
      <PickSome label={t('photobox.frames')} items={frames} value={draft.frameIds ?? []} onChange={(frameIds) => set({ frameIds })} />
      <PickSome label={t('photobox.filters')} items={filters.filter((f) => f.id !== 'none')} value={draft.filterIds ?? []} onChange={(filterIds) => set({ filterIds })} />
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={ui.primary}>
          {t('common.save')}
        </button>
        <button type="button" onClick={onClose} className={`${ui.ghost} h-11 px-5 text-[16px] bg-paper`}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}
