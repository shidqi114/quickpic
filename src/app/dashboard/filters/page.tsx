'use client';

import { useCallback, useRef, useState } from 'react';
import { ImagePlus, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useDash, useUnsaved } from '@/components/dashboard/DashContext';
import { Field } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import { deleteFilter, listFilters, saveFilter } from '@/lib/booth/filterRepo';
import { BUILT_IN_FILTERS, filterName, NEUTRAL_PARAMS, PARAM_RANGE, paramsCss, type FilterParam, type OwnerFilter } from '@/lib/booth/filters';
import { grainStyle } from '@/lib/booth/grain';
import { SAMPLE_PHOTO } from '@/lib/constants';
import { BadPicture, shrinkImage } from '@/lib/dashboard/imageUpload';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';

const SAMPLE_KEY = 'quickpic_filter_sample';
const PARAMS = Object.keys(PARAM_RANGE) as FilterParam[];

export default function FiltersPage() {
  const { t, lang } = useDashT();
  const { ownerId } = useDash();
  const { ask, act, tell } = useFeedback();
  const filters = useLoad(useCallback(() => listFilters(ownerId), [ownerId]));
  const [editing, setEditing] = useState<OwnerFilter | null>(null);
  // The photo that filters are shown on. A changed one stays in this browser.
  const [sample, setSample] = useState(() => localStorage.getItem(SAMPLE_KEY) || SAMPLE_PHOTO);
  const file = useRef<HTMLInputElement>(null);

  const pickSample = async (f: File) => {
    try {
      const photo = await shrinkImage(f, 900, 'image/jpeg');
      setSample(photo);
      localStorage.setItem(SAMPLE_KEY, photo);
    } catch (err) {
      tell(t(err instanceof BadPicture ? 'common.badPicture' : 'common.notSaved'), true);
    }
  };

  const save = (filter: OwnerFilter) =>
    act(async () => {
      await saveFilter(filter);
      filters.change((list) => [filter, ...list.filter((f) => f.id !== filter.id)]);
      setEditing(null);
    });

  const remove = async (filter: OwnerFilter) => {
    if (!(await ask({ text: t('filter.confirmDelete', { name: filter.name }), action: t('common.delete') }))) return;
    await act(async () => {
      await deleteFilter(filter.id);
      filters.change((list) => list.filter((f) => f.id !== filter.id));
    });
  };

  return (
    <>
      <PageHeader title={t('nav.filters')}>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => file.current?.click()} className={ui.second}>
            <ImagePlus className="w-4 h-4" /> {t('filter.sample')}
          </button>
          {!editing && (
            <button
              type="button"
              onClick={() => setEditing({ id: `flt-${Date.now().toString(36)}`, ownerId, name: '', css: 'none', grain: 0, params: NEUTRAL_PARAMS, updatedAt: 0 })}
              className={ui.primary}
            >
              <Plus className="w-4 h-4" /> {t('filter.add')}
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pickSample(f);
          }}
        />
      </PageHeader>

      {editing ? (
        <FilterBuilder key={editing.id} initial={editing} sample={sample} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <>
          <Ready of={filters}>
            {(list) =>
              list.length === 0 ? (
                <p className={`mt-6 ${ui.note}`}>{t('filter.none')}</p>
              ) : (
                <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
                  {list.map((f) => (
                    <li key={f.id} className="grid gap-3 p-3 rounded border border-paper-line">
                      <Sample src={sample} css={f.css} grain={f.grain} className="aspect-[4/3]" />
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="flex-1 min-w-0 text-[16px] font-medium truncate">{f.name}</p>
                        <button type="button" onClick={() => setEditing(f)} aria-label={`${t('common.edit')} ${f.name}`} title={t('common.edit')} className={ui.icon}>
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => void remove(f)} aria-label={`${t('common.delete')} ${f.name}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            }
          </Ready>
          <section className="mt-10 grid gap-4">
            <h2 className={ui.heading}>{t('frame.presets')}</h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
              {BUILT_IN_FILTERS.map((f) => (
                <li key={f.id} className="grid gap-2">
                  <Sample src={sample} css={f.css} className="aspect-[4/3]" />
                  <p className="text-[15px]">{filterName(f, lang)}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function Sample({ src, css, grain, className }: { src: string; css: string; grain?: number; className: string }) {
  const overlay = grainStyle(grain);
  return (
    <div className={`relative overflow-hidden rounded-sm bg-paper-surface ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" style={{ filter: css }} className="w-full h-full object-cover" />
      {overlay && <div className="absolute inset-0" style={overlay} />}
    </div>
  );
}

function FilterBuilder({ initial, sample, onSave, onCancel }: { initial: OwnerFilter; sample: string; onSave: (filter: OwnerFilter) => Promise<boolean>; onCancel: () => void }) {
  const { t } = useDashT();
  const [name, setName] = useState(initial.name);
  const [params, setParams] = useState(initial.params);
  const [saving, setSaving] = useState(false);
  const css = paramsCss(params);
  useUnsaved(name !== initial.name || params !== initial.params);

  return (
    <form
      className="grid items-start gap-6 md:gap-8 md:grid-cols-2 max-w-5xl py-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        if (!(await onSave({ ...initial, name: name.trim(), params, css, grain: params.grain }))) setSaving(false);
      }}
    >
      {/* Stays in view while the sliders below it move. */}
      <div className="sticky top-14 md:top-6 z-10 -mx-5 md:mx-0 px-5 md:px-0 py-2 md:py-0 bg-paper">
        <Sample src={sample} css={css} grain={params.grain} className="aspect-[4/3]" />
      </div>
      <div className="grid gap-5 content-start">
        <Field autoFocus required pattern=".*\S.*" maxLength={40} label={t('filter.name')} value={name} onChange={setName} />
        {PARAMS.map((k) => (
          <label key={k} className={ui.label}>
            <span className="flex justify-between">
              {t(`filter.${k}`)}
              <span className="tabular-nums text-ink">{params[k]}</span>
            </span>
            <input
              type="range"
              min={PARAM_RANGE[k][0]}
              max={PARAM_RANGE[k][1]}
              value={params[k]}
              onChange={(e) => setParams((p) => ({ ...p, [k]: e.target.valueAsNumber }))}
              className="w-full h-6 accent-accent cursor-pointer"
            />
          </label>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className={ui.primary}>
            {t('common.save')}
          </button>
          <button type="button" onClick={onCancel} className={ui.second}>
            {t('common.cancel')}
          </button>
          <button type="button" onClick={() => setParams(NEUTRAL_PARAMS)} className="h-11 px-3 ml-auto text-[15px] text-muted cursor-pointer hover:text-ink inline-flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> {t('filter.reset')}
          </button>
        </div>
      </div>
    </form>
  );
}
