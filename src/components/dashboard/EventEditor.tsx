'use client';

import React, { useRef, useState } from 'react';
import { ImagePlus, Pencil, Trash2, X } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { BUILT_IN_FILTERS, type FilterDef } from '@/lib/booth/filters';
import { uploadBrandImage } from '@/lib/dashboard/imageUpload';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';

const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';

export function ImageField({ label, value, kind, onChange }: { label: string; value?: string; kind: 'logo' | 'background'; onChange: (v: string | undefined) => void }) {
  const { t } = useDashT();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-1 text-[14px] text-muted">
      {label}
      <div className="flex items-center gap-2">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className={`h-11 rounded border border-paper-line bg-paper object-contain ${kind === 'logo' ? 'w-11' : 'w-20 object-cover'}`} />
        ) : null}
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="h-11 px-3 rounded border border-paper-control text-ink text-[15px] cursor-pointer hover:bg-paper inline-flex items-center gap-2 disabled:opacity-50">
          <ImagePlus className="w-4 h-4" /> {t('event.upload')}
        </button>
        {value && (
          <button type="button" onClick={() => onChange(undefined)} aria-label={t('event.remove')} title={t('event.remove')} className="w-11 h-11 rounded border border-paper-control flex items-center justify-center text-ink cursor-pointer hover:bg-paper">
            <X className="w-4 h-4" />
          </button>
        )}
        <input
          ref={ref}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy(true);
            try {
              onChange(await uploadBrandImage(f, kind));
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </div>
  );
}

function EventForm({ initial, frameList, filterList, onSave, onCancel }: { initial: OutletEvent; frameList: FrameTemplate[]; filterList: FilterDef[]; onSave: (e: OutletEvent) => Promise<void>; onCancel: () => void }) {
  const { t } = useDashT();
  const [ev, setEv] = useState<OutletEvent>(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const set = <K extends keyof OutletEvent>(k: K, v: OutletEvent[K]) => setEv((e) => ({ ...e, [k]: v }));
  const frames = ev.frameIds ?? [];
  const filterIds = ev.filterIds ?? [];

  return (
    <form
      className="grid gap-4 px-4 py-4 bg-paper-surface"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ev.name.trim()) return;
        setState('saving');
        try {
          await onSave({ ...ev, name: ev.name.trim() });
        } catch {
          setState('error');
        }
      }}
    >
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        <label className="grid gap-1 text-[14px] text-muted">
          {t('event.name')}
          <input autoFocus value={ev.name} onChange={(e) => set('name', e.target.value)} className={input} required />
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('booth.mode')}
          <select value={ev.operatingMode ?? 'event'} onChange={(e) => set('operatingMode', e.target.value as OutletEvent['operatingMode'])} className={input}>
            <option value="event">{t('booth.modeEvent')}</option>
            <option value="regular">{t('booth.modeRegular')}</option>
          </select>
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('event.heading')}
          <input value={ev.title ?? ''} placeholder={ev.name} onChange={(e) => set('title', e.target.value)} className={input} />
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('event.subtitle')}
          <input value={ev.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value)} className={input} />
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('event.startLabel')}
          <input value={ev.startLabel ?? ''} placeholder="Tap to start" onChange={(e) => set('startLabel', e.target.value)} className={input} />
        </label>
        <ImageField label={t('event.logo')} value={ev.logoUrl} kind="logo" onChange={(v) => set('logoUrl', v)} />
        <ImageField label={t('event.background')} value={ev.backgroundUrl} kind="background" onChange={(v) => set('backgroundUrl', v)} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-[14px] text-muted mb-1">{t('event.frames')}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {frameList.map((f) => (
            <label key={f.id} className="flex items-center gap-2 text-[15px]">
              <input
                type="checkbox"
                className="w-4 h-4 accent-accent"
                checked={frames.includes(f.id)}
                onChange={(e) => set('frameIds', e.target.checked ? [...frames, f.id] : frames.filter((x) => x !== f.id))}
              />
              {f.name}
            </label>
          ))}
        </div>
        <p className="text-[13px] text-muted">{t('event.allFrames')}</p>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="text-[14px] text-muted mb-1">{t('event.filters')}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {filterList.filter((f) => f.id !== 'none').map((f) => (
            <label key={f.id} className="flex items-center gap-2 text-[15px]">
              <input
                type="checkbox"
                className="w-4 h-4 accent-accent"
                checked={filterIds.includes(f.id)}
                onChange={(e) => set('filterIds', e.target.checked ? [...filterIds, f.id] : filterIds.filter((x) => x !== f.id))}
              />
              {f.name}
            </label>
          ))}
        </div>
        <p className="text-[13px] text-muted">{t('event.allFilters')}</p>
      </fieldset>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={state === 'saving' || !ev.name.trim()} className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[15px] font-medium cursor-pointer disabled:opacity-50">
          {t('common.save')}
        </button>
        <button type="button" onClick={onCancel} className="h-10 px-4 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper">
          {t('common.cancel')}
        </button>
        {state === 'error' && <span className="text-[14px] text-negative">{t('common.offline')}</span>}
      </div>
    </form>
  );
}

/** Events of one outlet: list, create, edit, delete. */
export function EventList({
  events,
  frames = FRAME_TEMPLATES,
  filters = BUILT_IN_FILTERS,
  blank,
  usage,
  onSave,
  onDelete,
}: {
  events: OutletEvent[];
  frames?: FrameTemplate[];
  filters?: FilterDef[];
  blank: () => OutletEvent;
  usage: (id: string) => number;
  onSave: (e: OutletEvent) => Promise<void>;
  onDelete: (e: OutletEvent) => Promise<void>;
}) {
  const { t } = useDashT();
  const [editing, setEditing] = useState<OutletEvent | null>(null);
  const isNew = editing && !events.some((e) => e.id === editing.id);

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-semibold">{t('event.title')}</h3>
        {!editing && (
          <button type="button" onClick={() => setEditing(blank())} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface">
            {t('event.add')}
          </button>
        )}
      </div>
      <ul className="border border-paper-line rounded divide-y divide-paper-line">
        {isNew && editing && (
          <li>
            <EventForm initial={editing} frameList={frames} filterList={filters} onCancel={() => setEditing(null)} onSave={async (e) => { await onSave(e); setEditing(null); }} />
          </li>
        )}
        {events.length === 0 && !isNew && <li className="px-4 py-3 text-[15px] text-muted">{t('event.none')}</li>}
        {events.map((ev) => {
          const n = usage(ev.id);
          return (
            <li key={ev.id}>
              <div className="flex flex-wrap items-center gap-4 px-4 py-3">
                {ev.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ev.logoUrl} alt="" className="w-9 h-9 rounded object-contain bg-paper-surface" />
                ) : null}
                <div className="flex-1 min-w-[200px]">
                  <p className="text-[16px] font-medium">{ev.name}</p>
                  <p className="text-[14px] text-muted">
                    {ev.operatingMode === 'regular' ? t('booth.modeRegular') : t('booth.modeEvent')}
                    {n > 0 && ` · ${t('event.inUse', { n })}`}
                  </p>
                </div>
                <button type="button" onClick={() => setEditing(editing?.id === ev.id ? null : ev)} aria-expanded={editing?.id === ev.id} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                  <Pencil className="w-4 h-4" /> {t('common.edit')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(t('event.confirmDelete', { name: ev.name }))) void onDelete(ev);
                  }}
                  aria-label={t('event.remove')}
                  title={t('event.remove')}
                  className="w-10 h-10 rounded border border-paper-control flex items-center justify-center text-negative cursor-pointer hover:bg-paper-surface"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {editing?.id === ev.id && !isNew && (
                <EventForm key={ev.id} initial={ev} frameList={frames} filterList={filters} onCancel={() => setEditing(null)} onSave={async (e) => { await onSave(e); setEditing(null); }} />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
