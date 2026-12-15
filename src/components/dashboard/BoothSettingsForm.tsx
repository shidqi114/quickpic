'use client';

import React, { useState } from 'react';
import { useDashT } from '@/lib/dashStrings';
import { DEFAULT_BOOTH_CONFIG, mergeFields, setField, toConfig, type BoothConfig, type BoothField, type FieldMap } from '@/lib/booth/settings';
import { eventLookFields } from '@/lib/booth/eventLook';
import { pushBoothFields, type BoothDoc } from '@/lib/booth/repo';
import type { OutletEvent } from '@/types/photobooth';
import { EXPOSURE_KEYS, exposureLabel, optionsFor } from '@/lib/hardware/exposure';

type Row = BoothDoc & { id: string; kind: 'firestore' | 'local' };
type NumField = { key: BoothField; label: string; min: number; max: number; step?: number };

const EXPOSURE_LABELS = { iso: 'booth.iso', shutterSpeed: 'booth.shutter', aperture: 'booth.aperture', whiteBalance: 'booth.wb' } as const;

const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';

const SESSION: NumField[] = [
  { key: 'shotMax', label: 'booth.shotMax', min: 1, max: 12 },
  { key: 'shotCount', label: 'booth.shotCount', min: 1, max: 12 },
  { key: 'countdownSeconds', label: 'booth.countdown', min: 1, max: 15 },
  { key: 'reviewSeconds', label: 'booth.review', min: 0, max: 15 },
  { key: 'sessionSeconds', label: 'booth.sessionTimer', min: 30, max: 900, step: 10 },
];
const PRICING: NumField[] = [
  { key: 'price', label: 'booth.price', min: 0, max: 10_000_000, step: 1000 },
  { key: 'extraPrintPrice', label: 'booth.extraPrint', min: 0, max: 10_000_000, step: 1000 },
  { key: 'bundlePrints', label: 'booth.bundlePrints', min: 0, max: 10 },
  { key: 'bundlePrice', label: 'booth.bundlePrice', min: 0, max: 10_000_000, step: 1000 },
];

/** Dashboard editor for one booth's synced settings. Only changed fields are written. */
export function BoothSettingsForm({ booth, events, onSaved }: { booth: Row; events: OutletEvent[]; onSaved?: () => void }) {
  const { t } = useDashT();
  const initial = toConfig(booth.fields);
  const [draft, setDraft] = useState<BoothConfig>(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const pinOk = /^\d{4,6}$/.test(draft.pin);
  const activeEvent = events.find((e) => e.id === draft.activeEventId);

  const save = async () => {
    if (!pinOk) return;
    let fields: FieldMap = {};
    const at = Date.now();
    // Picking an event brings its mode and start screen look with it; clearing it clears the look.
    if (draft.activeEventId !== initial.activeEventId) {
      const look = eventLookFields(activeEvent ?? { id: '', name: '' }, at);
      if (!activeEvent) delete look.mode;
      fields = mergeFields(fields, look);
    }
    (Object.keys(DEFAULT_BOOTH_CONFIG) as BoothField[]).forEach((k) => {
      if (draft[k] !== initial[k] && !(k in fields)) fields = setField(fields, k, draft[k] as never, at);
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

  const num = (f: NumField) => (
    <label key={f.key} className="grid gap-1 text-[14px] text-muted">
      {t(f.label)}
      <input
        type="number"
        min={f.min}
        max={f.key === 'shotCount' ? draft.shotMax : f.max}
        step={f.step ?? 1}
        value={draft[f.key] as number}
        onChange={(e) => set(f.key, Number(e.target.value) as never)}
        className={`${input} tabular-nums`}
      />
    </label>
  );
  const check = (k: 'preferDslr' | 'mirror' | 'playAudio' | 'printEnabled', label: string) => (
    <label className="flex items-center gap-2 text-[15px] self-end h-11">
      <input type="checkbox" checked={draft[k]} onChange={(e) => set(k, e.target.checked)} className="w-4 h-4 accent-accent" />
      {t(label)}
    </label>
  );
  const section = (title: string, body: React.ReactNode) => (
    <fieldset className="grid gap-2">
      <legend className="text-[13px] font-semibold uppercase tracking-wide text-muted mb-1">{t(title)}</legend>
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">{body}</div>
    </fieldset>
  );

  return (
    <form
      className="grid gap-6 px-4 py-4 bg-paper-surface"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {section(
        'booth.secEvent',
        <>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('booth.event')}
            <select value={draft.activeEventId} onChange={(e) => set('activeEventId', e.target.value)} className={input}>
              <option value="">{t('booth.noEvent')}</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.name}</option>
              ))}
            </select>
          </label>
          {!draft.activeEventId && (
            <label className="grid gap-1 text-[14px] text-muted">
              {t('booth.mode')}
              <select value={draft.mode} onChange={(e) => set('mode', e.target.value as BoothConfig['mode'])} className={input}>
                <option value="event">{t('booth.modeEvent')}</option>
                <option value="regular">{t('booth.modeRegular')}</option>
              </select>
            </label>
          )}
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
        </>
      )}
      {section('booth.secSession', <>{SESSION.map(num)}{check('playAudio', 'booth.audio')}</>)}
      {section('booth.secPricing', <>{PRICING.map(num)}</>)}
      {section(
        'booth.secCamera',
        <>
          {check('preferDslr', 'booth.dslr')}
          {check('mirror', 'booth.mirror')}
          {draft.preferDslr && booth.camera?.available &&
            EXPOSURE_KEYS.map(({ key, field }) => {
              const options = optionsFor(booth.camera?.choices ?? {}, field, draft[key]);
              if (!options.length) return null;
              return (
                <label key={key} className="grid gap-1 text-[14px] text-muted">
                  {t(EXPOSURE_LABELS[key])}
                  <select value={draft[key]} onChange={(e) => set(key, e.target.value)} className={`${input} tabular-nums`}>
                    <option value="">{t('booth.auto')}</option>
                    {options.map((v) => (
                      <option key={v} value={v}>{exposureLabel(field, v)}</option>
                    ))}
                  </select>
                </label>
              );
            })}
          <label className="grid gap-1 text-[14px] text-muted sm:col-span-2">
            {t('booth.daemon')}
            <input value={draft.daemonUrl} onChange={(e) => set('daemonUrl', e.target.value.trim())} className={input} />
          </label>
        </>
      )}
      {section(
        'booth.secPrinter',
        <>
          {check('printEnabled', 'booth.print')}
          {num({ key: 'printCopies', label: 'booth.copies', min: 1, max: 10 })}
        </>
      )}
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
