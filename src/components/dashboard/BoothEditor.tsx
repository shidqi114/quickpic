'use client';

import React, { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { FilterDef } from '@/lib/booth/filters';
import { frameCategories } from '@/lib/booth/frames';
import { templateConfig } from '@/lib/booth/eventLook';
import { followPrices, needsPayment, priceChoice, type PriceChoice, type Prices } from '@/lib/booth/pricing';
import { fillGaps, isDaemonAddress, MAX_PRICE, MAX_RETENTION_DAYS, MAX_ROLL, MAX_SHOTS, MAX_UNLIMITED, PRICE_FIELDS, toConfig, type BoothConfig, type BoothField } from '@/lib/booth/settings';
import { WELCOME_STYLES } from '@/lib/booth/welcomeStyles';
import { updateBooth, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { EXPOSURE_KEYS, exposureLabel, optionsFor } from '@/lib/hardware/exposure';
import { dashboardHref } from '@/lib/routes';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import { DashLink } from './DashContext';
import { ColorField, Field, ImageField, NumberField, PickSome, SegmentField, SelectField } from './fields';
import { useFeedback } from './Feedback';
import { PriceFields, usePriceText } from './PriceFields';
import { SaveBar } from './SaveBar';
import { StartPreview } from './StartPreview';
import { Check, Section, Segments, ui } from './ui';

/** The settings that hold a value of type T. */
type KeyOf<T> = { [K in BoothField]: T extends BoothConfig[K] ? K : never }[BoothField];

const SCREENS = ['welcome', 'payment', 'frame', 'camera', 'pick', 'editor', 'result'] as const;

/** One photobox's whole setup. Only what was changed is saved, so a setting changed on the booth meanwhile stays. */
export function BoothEditor({ booth, general, locations, templates, frames, filters, onSaved, onTemplates }: {
  booth: BoothRow;
  /** The Owner's general price. */
  general: Prices;
  /** Locations typed on other photoboxes, offered while typing. */
  locations: string[];
  templates: OutletEvent[];
  frames: FrameTemplate[];
  filters: FilterDef[];
  onSaved: (booth: BoothRow) => void;
  /** Opens the list of templates. */
  onTemplates: () => void;
}) {
  const { t, lang } = useDashT();
  const { act } = useFeedback();
  const prices = usePriceText();
  const form = useId();
  const [edits, setEdits] = useState<Partial<BoothConfig>>({});
  const [place, setPlace] = useState<{ name?: string; location?: string }>({});
  const [screen, setScreen] = useState<(typeof SCREENS)[number]>('welcome');
  const [saving, setSaving] = useState(false);

  const saved = toConfig(booth.fields);
  // Another template brings its own look; what is typed after picking it wins.
  const { activeEventId: picked, screenLook, ...own } = edits;
  const draft: BoothConfig = {
    ...saved,
    ...(picked === undefined ? {} : templateConfig(templates.find((e) => e.id === picked))),
    ...own,
    screenLook: { ...saved.screenLook, ...screenLook },
  };
  const template = templates.find((e) => e.id === draft.activeEventId);
  const changedIn = (c: BoothConfig) => (Object.keys(c) as BoothField[]).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(saved[k]));
  const { name = booth.name, location = booth.location ?? '' } = place;
  const dirty = changedIn(draft).length > 0 || name.trim() !== booth.name || location.trim() !== (booth.location ?? '');

  const set = <K extends BoothField>(key: K, value: BoothConfig[K]) => setEdits((e) => ({ ...e, [key]: value }));

  const pickTemplate = (id: string) =>
    setEdits((e) => {
      const look = templateConfig({ id, name: '' });
      const kept = Object.fromEntries(Object.entries(e).filter(([k]) => !(k in look)));
      return id === saved.activeEventId ? kept : { ...kept, activeEventId: id };
    });

  /** Free, or how guests pay. A free photobox still sells reprints, so it keeps the price list it had. */
  const pickPrice = (choice: PriceChoice) => {
    set('mode', choice === 'free' ? 'event' : 'regular');
    if (choice !== 'free') pickList(choice);
  };

  /** The general price is copied in. Any other choice goes back to the prices saved here, so a look at the general one changes nothing. */
  const pickList = (priceFrom: BoothConfig['priceFrom']) => {
    if (priceFrom === draft.priceFrom) return;
    setEdits((e) => {
      const kept = Object.fromEntries(Object.entries(e).filter(([k]) => ![...PRICE_FIELDS, 'bundlePrice'].includes(k)));
      return { ...kept, ...(priceFrom === 'general' ? followPrices(general, saved) : { priceFrom }) };
    });
  };

  const reset = () => {
    setEdits({});
    setPlace({});
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      const filled = fillGaps(draft, saved);
      const config = Object.fromEntries(changedIn(filled).map((k) => [k, filled[k]]));
      onSaved(await updateBooth(booth, { name: name.trim(), location: location.trim(), config }));
      reset();
    }, t('common.saved'));
    setSaving(false);
  };

  const priceLists: Array<[BoothConfig['priceFrom'], string]> = [
    ['general', t('price.general')],
    ['own', t('price.own')],
    ['staff', t('price.staff')],
  ];
  const number = (key: KeyOf<number>, label: DashKey, min: number, max: number) => <NumberField label={t(label)} value={draft[key]} min={min} max={max} onChange={(n) => set(key, n)} />;
  const text = (key: KeyOf<string>, label: DashKey) => <Field maxLength={120} label={t(label)} value={draft[key]} onChange={(v) => set(key, v)} />;
  const check = (key: KeyOf<boolean>, label: DashKey) => (
    <div className="self-end">
      <Check label={t(label)} checked={draft[key]} onChange={(on) => set(key, on)} />
    </div>
  );
  const image = (key: KeyOf<string>, label: DashKey, kind: 'logo' | 'background') => <ImageField label={t(label)} value={draft[key]} kind={kind} onChange={(v) => set(key, v)} />;
  const color = (key: KeyOf<string>, label: DashKey, standard: string) => <ColorField label={t(label)} value={draft[key]} standard={standard} onChange={(v) => set(key, v)} />;
  const choice = <K extends 'flow' | 'language'>(key: K, label: DashKey, options: Array<[BoothConfig[K], string]>) => (
    <SegmentField label={t(label)} value={draft[key]} options={options} onChange={(v) => set(key, v)} />
  );
  // An emptied text is saved as '', because saving never removes a key.
  const screenKey = (part: 'title' | 'backgroundUrl') => ({
    value: draft.screenLook[`${screen}.${part}`] ?? '',
    onChange: (v: string) => setEdits((e) => ({ ...e, screenLook: { ...e.screenLook, [`${screen}.${part}`]: v } })),
  });

  return (
    <>
      <form id={form} onSubmit={(e) => void save(e)} className="grid gap-4">
        <section className={`${ui.card} p-5 md:p-7 ${ui.fields}`}>
          <Field required pattern=".*\S.*" maxLength={60} label={t('photobox.name')} value={name} onChange={(v) => setPlace({ ...place, name: v })} />
          <Field maxLength={80} list={`${form}-locations`} label={t('photobox.location')} value={location} onChange={(v) => setPlace({ ...place, location: v })} />
          <datalist id={`${form}-locations`}>
            {locations.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <div className={ui.label}>
            <span className="flex items-center justify-between gap-2">
              <label htmlFor={`${form}-template`}>{t('booth.event')}</label>
              <button type="button" onClick={onTemplates} className="inline-flex items-center gap-1.5 text-ink cursor-pointer hover:text-accent">
                <SlidersHorizontal className="w-4 h-4" /> {t('event.manage')}
              </button>
            </span>
            <select id={`${form}-template`} value={template?.id ?? ''} onChange={(e) => pickTemplate(e.target.value)} className={`${ui.input} w-full`}>
              <option value="">{t('booth.noEvent')}</option>
              {templates.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        <Section title={t('photobox.sales')}>
          <SegmentField label={t('photobox.colPrice')} value={priceChoice(draft)} options={[['free', t('price.free')], ...priceLists]} onChange={pickPrice} />
          {!needsPayment(draft.mode) && <SegmentField label={t('booth.reprint')} value={draft.priceFrom} options={priceLists} onChange={pickList} />}
          {draft.priceFrom === 'general' && (
            <p className="col-span-full text-[16px]">
              {prices.list(draft)}{' '}
              <DashLink href={dashboardHref('/photobox/price')} className="ml-2 text-accent">
                {t('common.edit')}
              </DashLink>
            </p>
          )}
          {draft.priceFrom === 'own' && (
            <PriceFields value={draft} categories={frameCategories(frames)} reprintsOnly={!needsPayment(draft.mode)} onChange={(change) => setEdits((e) => ({ ...e, ...change }))}>
              {/* A package that older photoboxes still sell. */}
              {saved.bundlePrints > 0 && saved.bundlePrice > 0 && (
                <NumberField label={`${t('booth.prints', { n: saved.bundlePrints })} (Rp)`} value={draft.bundlePrice} min={0} max={MAX_PRICE} onChange={(n) => set('bundlePrice', n)} />
              )}
            </PriceFields>
          )}
          <PickSome label={t('photobox.frames')} items={frames} value={draft.frameIds} onChange={(ids) => set('frameIds', ids)} />
          <PickSome label={t('photobox.filters')} items={filters.filter((f) => f.id !== 'none')} value={draft.filterIds} onChange={(ids) => set('filterIds', ids)} />
        </Section>

        <Section title={t('photobox.look')} aside={<StartPreview config={draft} size={400} />}>
          <div className={`${ui.label} col-span-full`}>
            {t('photobox.style')}
            <div role="group" aria-label={t('photobox.style')} className="flex flex-wrap gap-3">
              {WELCOME_STYLES.map((s) => (
                <div key={s.id} className="relative group grid gap-1.5 text-[15px] text-ink">
                  <span className={`block rounded-2xl border-[3px] p-[3px] ${draft.welcomeStyle === s.id ? 'border-accent' : 'border-transparent group-hover:border-paper-control'}`}>
                    <StartPreview config={{ ...draft, welcomeStyle: s.id }} size={176} />
                  </span>
                  <span className="pl-1.5">{s.label[lang]}</span>
                  <button type="button" aria-label={s.label[lang]} aria-pressed={draft.welcomeStyle === s.id} onClick={() => set('welcomeStyle', s.id)} className="absolute inset-0 rounded-2xl cursor-pointer" />
                </div>
              ))}
            </div>
          </div>
          {choice('flow', 'photobox.flow', [
            ['frame_first', t('photobox.frameFirst')],
            ['photo_first', t('photobox.photoFirst')],
            ['unlimited', t('photobox.unlimited')],
          ])}
          {draft.flow === 'unlimited' && number('unlimitedMax', 'booth.shotMax', 2, MAX_UNLIMITED)}
          {choice('language', 'photobox.language', [
            ['id', 'Bahasa Indonesia'],
            ['en', 'English'],
          ])}
          {check('customerForm', 'photobox.customerForm')}
          <Group title={t('photobox.colors')}>
            {color('accentColor', 'photobox.accent', '#1a4be0')}
            {color('backdropColor', 'photobox.backdrop', '#111111')}
            {color('inkColor', 'photobox.ink', '#ffffff')}
          </Group>
          <Group title={t('photobox.perScreen')}>
            <div className="col-span-full">
              <Segments label={t('photobox.perScreen')} value={screen} options={SCREENS.map((id) => ({ id, label: t(`photobox.screen.${id}`) }))} onChange={setScreen} />
            </div>
            {screen !== 'welcome' ? (
              <React.Fragment key={screen}>
                <Field maxLength={120} label={t('photobox.title2')} {...screenKey('title')} />
                <ImageField label={t('photobox.background')} kind="background" {...screenKey('backgroundUrl')} />
              </React.Fragment>
            ) : (
              <>
                {template ? (
                  <p className="col-span-full text-[15px] text-muted">{t('photobox.fromEvent', { name: template.name })}</p>
                ) : (
                  <>
                    {text('eventTitle', 'photobox.title2')}
                    {text('eventSubtitle', 'photobox.subtitle')}
                    {text('startLabel', 'photobox.startLabel')}
                    {image('logoUrl', 'photobox.logo', 'logo')}
                    {image('backgroundUrl', 'photobox.background', 'background')}
                  </>
                )}
                {image('startImageUrl', 'photobox.startImage', 'logo')}
                {image('idleAdUrl', 'photobox.idleAd', 'background')}
                {check('welcomeLiveCamera', 'photobox.liveCamera')}
                {check('hideLogo', 'photobox.hideLogo')}
                {check('hideStartButton', 'photobox.hideStart')}
              </>
            )}
          </Group>
        </Section>

        <Section title={t('photobox.device')}>
          <Group title={t('photobox.camera')}>
            {check('preferDslr', 'booth.dslr')}
            {check('mirror', 'booth.mirror')}
            {draft.preferDslr &&
              booth.camera?.available &&
              EXPOSURE_KEYS.map(({ key, field }) => {
                const options = optionsFor(booth.camera?.choices ?? {}, field, draft[key]);
                return options.length === 0 ? null : (
                  <SelectField key={key} label={t(`booth.${key}`)} value={draft[key]} onChange={(v) => set(key, v)}>
                    <option value="">{t('booth.auto')}</option>
                    {options.map((v) => (
                      <option key={v} value={v}>
                        {exposureLabel(field, v)}
                      </option>
                    ))}
                  </SelectField>
                );
              })}
          </Group>
          <Group title={t('photobox.printer')}>
            {check('printEnabled', 'booth.print')}
            {number('printCopies', 'booth.copies', 1, 10)}
            {number('rollSize', 'booth.rollSize', 0, MAX_ROLL)}
            <Field label={t('booth.daemon')} value={draft.daemonUrl} problem={!isDaemonAddress(draft.daemonUrl) && t('booth.badAddress')} onChange={(v) => set('daemonUrl', v.trim())} />
          </Group>
          <Group title={t('photobox.session')}>
            {draft.flow !== 'unlimited' && number('shotCount', 'booth.shotCount', 1, MAX_SHOTS)}
            {number('countdownSeconds', 'booth.countdown', 1, 15)}
            {number('reviewSeconds', 'booth.review', 0, 15)}
            {number('sessionSeconds', 'booth.sessionTimer', 30, 900)}
            {number('retentionDays', 'booth.retention', 1, MAX_RETENTION_DAYS)}
            {check('playAudio', 'booth.audio')}
            {check('thenNow', 'booth.thenNow')}
            {check('smartPick', 'booth.smartPick')}
          </Group>
        </Section>
      </form>
      <SaveBar form={form} dirty={dirty} busy={saving} onCancel={reset} />
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="col-span-full grid gap-4 pt-5 border-t border-paper-line">
      <h3 className="text-[18px] font-semibold">{title}</h3>
      <div className={ui.fields}>{children}</div>
    </div>
  );
}
