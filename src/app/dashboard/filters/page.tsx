'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { shrinkImage } from '@/lib/dashboard/imageUpload';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { BUILT_IN_FILTERS, NEUTRAL_PARAMS, PARAM_RANGE, paramsCss, type FilterParam, type OwnerFilter } from '@/lib/booth/filters';
import { deleteFilter, listFilters, saveFilter } from '@/lib/booth/filterRepo';
import { grainStyle } from '@/lib/booth/grain';

const DEFAULT_SAMPLE = '/mock/session-1.jpg';
const SAMPLE_KEY = 'quickpic_filter_sample';

/** The photo filters are previewed on. The owner can swap it; it stays on this browser. */
function useSample() {
  const [src, setSrc] = useState(DEFAULT_SAMPLE);
  useEffect(() => {
    const stored = localStorage.getItem(SAMPLE_KEY);
    if (stored) setSrc(stored);
    const on = () => setSrc(localStorage.getItem(SAMPLE_KEY) || DEFAULT_SAMPLE);
    window.addEventListener('quickpic-sample', on);
    return () => window.removeEventListener('quickpic-sample', on);
  }, []);
  return src;
}
const PARAMS: FilterParam[] = ['brightness', 'contrast', 'saturate', 'hue', 'sepia', 'grayscale', 'grain'];
const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';
const iconBtn = 'w-9 h-9 rounded border border-paper-control flex items-center justify-center cursor-pointer hover:bg-paper-surface';

function Sample({ css, grain, className = '' }: { css: string; grain?: number; className?: string }) {
  const g = grainStyle(grain);
  const SAMPLE = useSample();
  return (
    <div className={`relative overflow-hidden bg-paper-surface ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SAMPLE} alt="" style={{ filter: css }} className="w-full h-full object-cover" />
      {g && <div className="absolute inset-0" style={g} />}
    </div>
  );
}

function FilterBuilder({ initial, onSave, onCancel }: { initial: OwnerFilter; onSave: (f: OwnerFilter) => Promise<void>; onCancel: () => void }) {
  const { t } = useDashT();
  const [name, setName] = useState(initial.name);
  const [params, setParams] = useState(initial.params);
  const [saving, setSaving] = useState(false);
  const css = paramsCss(params);

  return (
    <form
      className="flex flex-wrap items-start gap-8 py-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setSaving(true);
        try {
          await onSave({ ...initial, name: name.trim(), params, css, grain: params.grain });
        } finally {
          setSaving(false);
        }
      }}
    >
      <Sample css={css} grain={params.grain} className="shrink-0 w-full max-w-[560px] aspect-[4/3] rounded" />

      <div className="grid gap-5 content-start flex-1 min-w-[300px] max-w-[460px]">
        <label className="grid gap-1 text-[14px] text-muted">
          {t('filter.name')}
          <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </label>

        {PARAMS.map((k) => {
          const [lo, hi] = PARAM_RANGE[k];
          return (
            <label key={k} className="grid gap-1 text-[14px] text-muted">
              <span className="flex justify-between">
                {t(`filter.${k}` as DashKey)}
                <span className="tabular-nums text-ink">{params[k]}</span>
              </span>
              <input
                type="range"
                min={lo}
                max={hi}
                value={params[k]}
                onChange={(e) => setParams((p) => ({ ...p, [k]: Number(e.target.value) }))}
                className="w-full accent-accent"
              />
            </label>
          );
        })}

        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving || !name.trim()} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
            {t('common.save')}
          </button>
          <button type="button" onClick={onCancel} className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
            {t('common.cancel')}
          </button>
          <button type="button" onClick={() => setParams(NEUTRAL_PARAMS)} className="h-11 px-3 ml-auto rounded text-[15px] text-muted cursor-pointer hover:text-ink inline-flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> {t('filter.reset')}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function FiltersPage() {
  const { t } = useDashT();
  const samplePick = useRef<HTMLInputElement>(null);
  const [ownerId, setOwnerId] = useState('');
  const [filters, setFilters] = useState<OwnerFilter[]>([]);
  const [editing, setEditing] = useState<OwnerFilter | null>(null);

  const load = useCallback(async (owner: string) => setFilters(await listFilters(owner)), []);

  useEffect(() => {
    const id = currentOwnerId();
    setOwnerId(id);
    void load(id);
  }, [load]);

  const create = () =>
    setEditing({ id: `flt-${Date.now().toString(36)}`, ownerId, name: '', css: 'none', grain: 0, params: NEUTRAL_PARAMS, updatedAt: 0 });

  return (
    <>
      <PageHeader title={t('nav.filters')}>
        <button type="button" onClick={() => samplePick.current?.click()} className="h-11 px-4 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
          <ImagePlus className="w-4 h-4" /> {t('filter.sample')}
        </button>
        <input
          ref={samplePick}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            localStorage.setItem(SAMPLE_KEY, await shrinkImage(f, 900, 'image/jpeg'));
            window.dispatchEvent(new Event('quickpic-sample'));
          }}
        />
        {!editing && (
          <button type="button" onClick={create} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
            <Plus className="w-4 h-4" /> {t('filter.add')}
          </button>
        )}
      </PageHeader>

      {editing ? (
        <FilterBuilder
          key={editing.id}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={async (f) => {
            await saveFilter(f);
            setEditing(null);
            await load(ownerId);
          }}
        />
      ) : (
        <>
          <div className="py-6">
            {filters.length === 0 ? (
              <p className="text-[16px] text-muted">{t('filter.none')}</p>
            ) : (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
                {filters.map((f) => (
                  <li key={f.id} className="flex flex-col gap-3 p-3 rounded border border-paper-line">
                    <Sample css={f.css} grain={f.grain} className="aspect-[4/3] rounded-sm" />
                    <div className="flex items-center gap-2">
                      <p className="flex-1 min-w-0 text-[16px] font-medium truncate">{f.name}</p>
                      <button type="button" onClick={() => setEditing(f)} aria-label={t('common.edit')} title={t('common.edit')} className={iconBtn}>
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(t('filter.confirmDelete', { name: f.name }))) return;
                          await deleteFilter(f.id);
                          await load(ownerId);
                        }}
                        aria-label={t('filter.delete')}
                        title={t('filter.delete')}
                        className={`${iconBtn} text-negative`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <section className="mt-4 grid gap-4">
            <h2 className="text-[18px] font-semibold">{t('frame.presets')}</h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
              {BUILT_IN_FILTERS.map((f) => (
                <li key={f.id} className="grid gap-2">
                  <Sample css={f.css} className="aspect-[4/3] rounded-sm" />
                  <p className="text-[15px]">{f.name}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
