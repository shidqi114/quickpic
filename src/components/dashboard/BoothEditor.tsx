'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useDashT } from '@/lib/dashStrings';
import { DEFAULT_BOOTH_CONFIG, mergeFields, setField, toConfig, type BoothConfig, type BoothField, type FieldMap } from '@/lib/booth/settings';
import { eventLookFields } from '@/lib/booth/eventLook';
import { pushBoothFields, renameBooth, setBoothLocation, type BoothDoc } from '@/lib/booth/repo';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import type { FilterDef } from '@/lib/booth/filters';
import { EXPOSURE_KEYS, exposureLabel, optionsFor } from '@/lib/hardware/exposure';
import { dashboardHref } from '@/lib/routes';
import { ImageField } from './EventEditor';
import { WELCOME_STYLES } from '@/lib/booth/welcomeStyles';
import { frameCategories } from '@/lib/booth/frames';

type Row = BoothDoc & { id: string; kind: 'firestore' | 'local' };
type NumField = { key: BoothField; label: string; min: number; max: number; step?: number };

const EXPOSURE_LABELS = { iso: 'booth.iso', shutterSpeed: 'booth.shutter', aperture: 'booth.aperture', whiteBalance: 'booth.wb' } as const;
const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';

const BUNDLE: NumField[] = [
  { key: 'price', label: 'booth.price', min: 0, max: 10_000_000, step: 1000 },
  { key: 'bundle2Price', label: 'booth.bundle2', min: 0, max: 10_000_000, step: 1000 },
  { key: 'bundle3Price', label: 'booth.bundle3', min: 0, max: 10_000_000, step: 1000 },
];
const EXTRA: NumField = { key: 'extraPrintPrice', label: 'booth.extraPrint', min: 0, max: 10_000_000, step: 1000 };
const SCREENS = ['welcome', 'payment', 'frame', 'camera', 'pick', 'editor', 'result'] as const;
const TIMERS: NumField[] = [
  { key: 'shotMax', label: 'booth.shotMax', min: 1, max: 12 },
  { key: 'shotCount', label: 'booth.shotCount', min: 1, max: 12 },
  { key: 'countdownSeconds', label: 'booth.countdown', min: 1, max: 15 },
  { key: 'reviewSeconds', label: 'booth.review', min: 0, max: 15 },
  { key: 'sessionSeconds', label: 'booth.sessionTimer', min: 30, max: 900, step: 10 },
  { key: 'retentionDays', label: 'booth.retention', min: 1, max: 365 },
];

/** One booth's whole setup on its own page. Only changed fields are written. */
export function BoothEditor({
  booth,
  locations,
  events,
  templates,
  frames,
  filters,
  onSaved,
}: {
  booth: Row;
  /** Locations typed on other booths, offered as suggestions. */
  locations: string[];
  events: OutletEvent[];
  /** The template list, shown under the booth's name. */
  templates?: React.ReactNode;
  frames: FrameTemplate[];
  filters: FilterDef[];
  onSaved?: () => void;
}) {
  const { t, lang } = useDashT();
  const initial = toConfig(booth.fields);
  const [draft, setDraft] = useState<BoothConfig>(initial);
  const [name, setName] = useState(booth.name);
  const [location, setLocation] = useState(booth.location ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [screen, setScreen] = useState<(typeof SCREENS)[number]>('welcome');
  const categories = frameCategories(frames);

  const activeEvent = events.find((e) => e.id === draft.activeEventId);
  const dirty = name.trim() !== booth.name || location.trim() !== (booth.location ?? '') || (Object.keys(DEFAULT_BOOTH_CONFIG) as BoothField[]).some((k) => JSON.stringify(draft[k]) !== JSON.stringify(initial[k]));

  const set = <K extends BoothField>(k: K, v: BoothConfig[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setState('idle');
  };

  const pickEvent = (id: string) => {
    const ev = events.find((e) => e.id === id);
    setDraft((d) => ({ ...d, activeEventId: id, ...(ev ? { mode: ev.operatingMode === 'regular' ? 'regular' : 'event' } : {}) }));
    setState('idle');
  };

  const save = async () => {
    if (!name.trim()) return;
    let fields: FieldMap = {};
    const at = Date.now();
    // Picking an event brings its mode and start screen look with it; clearing it clears the look.
    if (draft.activeEventId !== initial.activeEventId) {
      const look = eventLookFields(activeEvent ?? { id: '', name: '' }, at);
      if (!activeEvent) delete look.mode;
      fields = mergeFields(fields, look);
    }
    (Object.keys(DEFAULT_BOOTH_CONFIG) as BoothField[]).forEach((k) => {
      if (JSON.stringify(draft[k]) !== JSON.stringify(initial[k]) && !(k in fields)) fields = setField(fields, k, draft[k] as never, at);
    });
    setState('saving');
    try {
      if (name.trim() !== booth.name) await renameBooth(booth.id, booth.kind, name.trim());
      if (location.trim() !== (booth.location ?? '')) await setBoothLocation(booth.id, booth.kind, location.trim());
      await pushBoothFields(booth.id, booth.kind, fields);
      setState('saved');
      onSaved?.();
    } catch {
      setState('error');
    }
  };

  const setLook = (key: string, v: string) => {
    const next = { ...draft.screenLook };
    if (v) next[key] = v;
    else delete next[key];
    set('screenLook', next);
  };
  const seg = <K extends BoothField>(title: string, key: K, opts: Array<[BoothConfig[K], string]>) => (
    <fieldset className="grid gap-2">
      <legend className="text-[14px] text-muted mb-1">{t(title)}</legend>
      <div className="flex flex-wrap gap-2">
        {opts.map(([v, label]) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={draft[key] === v}
            onClick={() => set(key, v)}
            className={`h-10 px-4 rounded border text-[15px] cursor-pointer ${draft[key] === v ? 'bg-ink text-paper border-ink' : 'border-paper-control hover:bg-paper-surface'}`}
          >
            {t(label)}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const color = (label: string, key: 'accentColor' | 'backdropColor' | 'inkColor', fallback: string) => {
    const v = draft[key];
    const ok = !v || /^#[0-9a-fA-F]{6}$/.test(v);
    return (
      <label className="grid gap-1 text-[14px] text-muted">
        {t(label)}
        <span className="flex gap-2">
          <input type="color" value={ok && v ? v : fallback} onChange={(e) => set(key, e.target.value)} className="h-11 w-14 rounded border border-paper-control bg-paper p-1 cursor-pointer" />
          <input value={v} placeholder={fallback} onChange={(e) => set(key, e.target.value.trim())} className={`${input} w-full tabular-nums ${ok ? '' : 'border-negative'}`} />
        </span>
      </label>
    );
  };
  const check2 = (k: 'welcomeLiveCamera' | 'hideLogo' | 'hideStartButton', label: string) => (
    <label className="flex items-center gap-2 text-[15px] self-end h-11">
      <input type="checkbox" checked={draft[k]} onChange={(e) => set(k, e.target.checked)} className="w-4 h-4 accent-accent" />
      {t(label)}
    </label>
  );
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
    <section className="grid gap-4 py-6 border-b border-paper-line">
      <h2 className="text-[20px] font-semibold">{t(title)}</h2>
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">{body}</div>
    </section>
  );
  const sub = (title: string, body: React.ReactNode) => (
    <div className="col-span-full grid gap-3">
      <h3 className="text-[14px] font-semibold uppercase tracking-wide text-muted">{t(title)}</h3>
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">{body}</div>
    </div>
  );

  /** "All" or a chosen list. An empty chosen list behaves like all. */
  const limit = (title: string, key: 'frameIds' | 'filterIds', items: Array<{ id: string; name: string }>) => {
    const ids = draft[key];
    const picked = ids.length > 0;
    return (
      <fieldset className="col-span-full grid gap-2">
        <legend className="text-[14px] text-muted mb-1">{t(title)}</legend>
        <div className="flex gap-2">
          {[false, true].map((on) => (
            <button
              key={String(on)}
              type="button"
              aria-pressed={picked === on}
              onClick={() => set(key, (on ? items.slice(0, 1).map((i) => i.id) : []) as never)}
              className={`h-10 px-4 rounded border text-[15px] cursor-pointer ${picked === on ? 'bg-ink text-paper border-ink' : 'border-paper-control hover:bg-paper-surface'}`}
            >
              {t(on ? 'photobox.only' : 'photobox.every')}
            </button>
          ))}
        </div>
        {picked && (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {items.map((f) => (
              <label key={f.id} className="flex items-center gap-2 text-[15px]">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-accent"
                  checked={ids.includes(f.id)}
                  onChange={(e) => set(key, (e.target.checked ? [...ids, f.id] : ids.filter((x) => x !== f.id)) as never)}
                />
                {f.name}
              </label>
            ))}
          </div>
        )}
      </fieldset>
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void save();
  };

  // Templates have their own forms, so they sit between two forms rather than inside one.
  return (
    <>
    <form onSubmit={submit}>
      {section(
        'photobox.colName',
        <>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('photobox.colName')}
            <input value={name} onChange={(e) => { setName(e.target.value); setState('idle'); }} className={input} required />
          </label>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('photobox.location')}
            <input
              value={location}
              list="booth-locations"
              onChange={(e) => { setLocation(e.target.value); setState('idle'); }}
              className={input}
            />
            <datalist id="booth-locations">
              {locations.map((l) => <option key={l} value={l} />)}
            </datalist>
          </label>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('booth.event')}
            <select value={draft.activeEventId} onChange={(e) => pickEvent(e.target.value)} className={input}>
              <option value="">{t('booth.noEvent')}</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.name}</option>
              ))}
            </select>
          </label>
        </>
      )}
    </form>

    {templates && <section className="py-6 border-b border-paper-line">{templates}</section>}

    <form className="pb-28" onSubmit={submit}>
      {section(
        'photobox.sales',
        <>
          {!activeEvent && (
            <label className="grid gap-1 text-[14px] text-muted">
              {t('booth.mode')}
              <select value={draft.mode} onChange={(e) => set('mode', e.target.value as BoothConfig['mode'])} className={input}>
                <option value="event">{t('booth.modeEvent')}</option>
                <option value="regular">{t('booth.modeRegular')}</option>
              </select>
            </label>
          )}
          {draft.mode === 'regular' && (
            <>
              <div className="col-span-full flex gap-2">
                {(['bundle', 'category'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={draft.pricingModel === m}
                    onClick={() => set('pricingModel', m)}
                    className={`h-10 px-4 rounded border text-[15px] cursor-pointer ${draft.pricingModel === m ? 'bg-ink text-paper border-ink' : 'border-paper-control hover:bg-paper-surface'}`}
                  >
                    {t(m === 'bundle' ? 'booth.modelBundle' : 'booth.modelCategory')}
                  </button>
                ))}
              </div>
              {draft.pricingModel === 'bundle' ? BUNDLE.map(num) : categories.map((c) => (
                <label key={c} className="grid gap-1 text-[14px] text-muted">
                  {c}
                  <input
                    type="number"
                    min={0}
                    max={10_000_000}
                    step={1000}
                    value={draft.categoryPrices[c] ?? 0}
                    onChange={(e) => set('categoryPrices', { ...draft.categoryPrices, [c]: Number(e.target.value) })}
                    className={`${input} tabular-nums`}
                  />
                </label>
              ))}
              {num(EXTRA)}
              <p className="col-span-full text-[13px] text-muted">{t('booth.zeroOff')}</p>
            </>
          )}
          {limit('photobox.frames', 'frameIds', frames)}
          {limit('photobox.filters', 'filterIds', filters.filter((f) => f.id !== 'none'))}
        </>
      )}

      {section(
        'photobox.look',
        <>
          <fieldset className="col-span-full grid gap-2">
            <legend className="text-[14px] text-muted mb-1">{t('photobox.style')}</legend>
            <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              {WELCOME_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={draft.welcomeStyle === st.id}
                  onClick={() => set('welcomeStyle', st.id)}
                  className={`h-24 rounded border text-left px-4 grid content-end pb-3 cursor-pointer ${draft.welcomeStyle === st.id ? 'border-accent border-2' : 'border-paper-control hover:bg-paper-surface'}`}
                >
                  <span className="text-[16px] font-medium">{st.label[lang]}</span>
                </button>
              ))}
            </div>
          </fieldset>
          {seg('photobox.orientation', 'orientation', [['landscape', 'photobox.landscape'], ['portrait', 'photobox.portrait']])}
          {seg('photobox.flow', 'flow', [['frame_first', 'photobox.frameFirst'], ['photo_first', 'photobox.photoFirst'], ['unlimited', 'photobox.unlimited']])}
          {draft.flow === 'unlimited' && num({ key: 'unlimitedMax', label: 'photobox.unlimitedMax', min: 2, max: 50 })}
          {seg('photobox.customerForm', 'customerForm', [[false, 'photobox.off'], [true, 'photobox.on']])}
          {seg('photobox.language', 'language', [['id', 'Bahasa Indonesia'], ['en', 'English']])}
          {sub(
            'photobox.colors',
            <>
              {color('photobox.accent', 'accentColor', '#1a4be0')}
              {color('photobox.backdrop', 'backdropColor', '#111111')}
              {color('photobox.ink', 'inkColor', '#ffffff')}
            </>
          )}
          {sub(
            'photobox.perScreen',
            <>
              <div className="col-span-full flex flex-wrap gap-2">
                {SCREENS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={screen === k}
                    onClick={() => setScreen(k)}
                    className={`h-10 px-4 rounded border text-[15px] cursor-pointer ${screen === k ? 'bg-ink text-paper border-ink' : 'border-paper-control hover:bg-paper-surface'}`}
                  >
                    {t(`photobox.screen.${k}`)}
                  </button>
                ))}
              </div>
              {screen === 'welcome' ? (
                <>
                  {activeEvent ? (
                    <p className="col-span-full text-[15px] text-muted">{t('photobox.fromEvent', { name: activeEvent.name })}</p>
                  ) : (
                    <>
                      <label className="grid gap-1 text-[14px] text-muted">
                        {t('photobox.title2')}
                        <input value={draft.eventTitle} onChange={(e) => set('eventTitle', e.target.value)} className={input} />
                      </label>
                      <label className="grid gap-1 text-[14px] text-muted">
                        {t('photobox.subtitle')}
                        <input value={draft.eventSubtitle} onChange={(e) => set('eventSubtitle', e.target.value)} className={input} />
                      </label>
                      <label className="grid gap-1 text-[14px] text-muted">
                        {t('photobox.startLabel')}
                        <input value={draft.startLabel} onChange={(e) => set('startLabel', e.target.value)} className={input} />
                      </label>
                      <ImageField label={t('photobox.logo')} value={draft.logoUrl || undefined} kind="logo" onChange={(v) => set('logoUrl', v ?? '')} />
                      <ImageField label={t('photobox.background')} value={draft.backgroundUrl || undefined} kind="background" onChange={(v) => set('backgroundUrl', v ?? '')} />
                    </>
                  )}
                  <ImageField label={t('photobox.startImage')} value={draft.startImageUrl || undefined} kind="logo" onChange={(v) => set('startImageUrl', v ?? '')} />
                  <ImageField label={t('photobox.idleAd')} value={draft.idleAdUrl || undefined} kind="background" onChange={(v) => set('idleAdUrl', v ?? '')} />
                  {check2('welcomeLiveCamera', 'photobox.liveCamera')}
                  {check2('hideLogo', 'photobox.hideLogo')}
                  {check2('hideStartButton', 'photobox.hideStart')}
                </>
              ) : (
                <>
                  <label className="grid gap-1 text-[14px] text-muted">
                    {t('photobox.title2')}
                    <input value={draft.screenLook[`${screen}.title`] ?? ''} onChange={(e) => setLook(`${screen}.title`, e.target.value)} className={input} />
                  </label>
                  <ImageField label={t('photobox.background')} value={draft.screenLook[`${screen}.backgroundUrl`] || undefined} kind="background" onChange={(v) => setLook(`${screen}.backgroundUrl`, v ?? '')} />
                </>
              )}
            </>
          )}
        </>
      )}

      {section(
        'photobox.device',
        <>
          {sub(
            'photobox.camera',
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
            </>
          )}
          {sub(
            'photobox.printer',
            <>
              {check('printEnabled', 'booth.print')}
              {num({ key: 'printCopies', label: 'booth.copies', min: 1, max: 10 })}
              <label className="grid gap-1 text-[14px] text-muted">
                {t('booth.daemon')}
                <input value={draft.daemonUrl} onChange={(e) => set('daemonUrl', e.target.value.trim())} className={input} />
              </label>
            </>
          )}
          {sub('photobox.timers', <>{TIMERS.map(num)}{check('playAudio', 'booth.audio')}</>)}
        </>
      )}

      <div className="fixed bottom-0 inset-x-0 md:left-[232px] bg-paper border-t border-paper-line px-5 md:px-10 py-3 flex items-center gap-3 justify-end">
        {state === 'saved' && <span className="text-[14px] text-accent mr-auto">{t('common.saved')}</span>}
        {state === 'error' && <span className="text-[14px] text-negative mr-auto">{t('common.offline')}</span>}
        <Link href={dashboardHref('/photobox')} className="h-11 px-5 rounded border border-paper-control text-[16px] inline-flex items-center hover:bg-paper-surface">
          {t('photobox.cancelChanges')}
        </Link>
        <button type="submit" disabled={!dirty || !name.trim() || state === 'saving'} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
          {t('photobox.saveChanges')}
        </button>
      </div>
    </form>
    </>
  );
}
