'use client';

import React, { useState } from 'react';
import { useDashT } from '@/lib/dashStrings';
import { DEFAULT_BOOTH_CONFIG, setField, toConfig, type BoothConfig, type BoothField, type FieldMap } from '@/lib/booth/settings';
import { pushBoothFields, type BoothDoc } from '@/lib/booth/repo';

type Row = BoothDoc & { id: string; kind: 'firestore' | 'local' };

const NUMBER_FIELDS: Array<{ key: BoothField; label: string; min: number; max: number; step?: number }> = [
  { key: 'shotMax', label: 'booth.shotMax', min: 1, max: 10 },
  { key: 'countdownSeconds', label: 'booth.countdown', min: 1, max: 15 },
  { key: 'sessionSeconds', label: 'booth.sessionTimer', min: 30, max: 900, step: 10 },
  { key: 'price', label: 'booth.price', min: 0, max: 10_000_000, step: 1000 },
  { key: 'extraPrintPrice', label: 'booth.extraPrint', min: 0, max: 10_000_000, step: 1000 },
  { key: 'bundlePrints', label: 'booth.bundlePrints', min: 0, max: 10 },
  { key: 'bundlePrice', label: 'booth.bundlePrice', min: 0, max: 10_000_000, step: 1000 },
  { key: 'retentionDays', label: 'booth.retention', min: 1, max: 90 },
];

/** Dashboard editor for one booth's synced settings. Only changed fields are written. */
export function BoothSettingsForm({ booth, onSaved }: { booth: Row; onSaved?: () => void }) {
  const { t } = useDashT();
  const initial = toConfig(booth.fields);
  const [draft, setDraft] = useState<BoothConfig>(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const pinOk = /^\d{4,6}$/.test(draft.pin);

  const save = async () => {
    if (!pinOk) return;
    let fields: FieldMap = {};
    const at = Date.now();
    (Object.keys(DEFAULT_BOOTH_CONFIG) as BoothField[]).forEach((k) => {
      if (draft[k] !== initial[k]) fields = setField(fields, k, draft[k] as never, at);
    });
    if (!Object.keys(fields).length) return;
    setState('saving');
    try {
      await pushBoothFields(booth.id, booth.kind, fields);
      setState('saved');
      onSaved?.();
    } catch {
      setState('error');
    }
  };

  const set = <K extends BoothField>(k: K, v: BoothConfig[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setState('idle');
  };

  return (
    <form
      className="grid gap-4 px-4 py-4 bg-paper-surface"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
        <label className="grid gap-1 text-[14px] text-muted">
          {t('booth.pin')}
          <input
            value={draft.pin}
            inputMode="numeric"
            maxLength={6}
            onChange={(e) => set('pin', e.target.value.replace(/\D/g, ''))}
            className={`h-11 px-3 rounded border bg-paper text-ink text-[16px] tabular-nums ${pinOk ? 'border-paper-control' : 'border-negative'}`}
          />
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('booth.mode')}
          <select
            value={draft.mode}
            onChange={(e) => set('mode', e.target.value as BoothConfig['mode'])}
            className="h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]"
          >
            <option value="event">{t('booth.modeEvent')}</option>
            <option value="regular">{t('booth.modeRegular')}</option>
          </select>
        </label>
        {NUMBER_FIELDS.map((f) => (
          <label key={f.key} className="grid gap-1 text-[14px] text-muted">
            {t(f.label)}
            <input
              type="number"
              min={f.min}
              max={f.max}
              step={f.step ?? 1}
              value={draft[f.key] as number}
              onChange={(e) => set(f.key, Number(e.target.value) as never)}
              className="h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px] tabular-nums"
            />
          </label>
        ))}
        <label className="flex items-center gap-2 text-[15px] self-end h-11">
          <input type="checkbox" checked={draft.printEnabled} onChange={(e) => set('printEnabled', e.target.checked)} className="w-4 h-4 accent-accent" />
          {t('booth.print')}
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={!pinOk || state === 'saving'} className="h-10 px-5 rounded bg-accent hover:bg-accent-press text-white text-[15px] font-medium cursor-pointer disabled:opacity-50">
          {t('common.save')}
        </button>
        {state === 'saved' && <span className="text-[14px] text-accent">{t('common.saved')}</span>}
        {state === 'error' && <span className="text-[14px] text-negative">{t('common.offline')}</span>}
      </div>
    </form>
  );
}
