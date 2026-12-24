'use client';

import React, { useId, useState } from 'react';
import type { FilterDef } from '@/lib/booth/filters';
import { categoryName, frameCategories } from '@/lib/booth/frames';
import { templateConfig } from '@/lib/booth/eventLook';
import { isDaemonAddress, toConfig, type BoothConfig, type BoothField } from '@/lib/booth/settings';
import { WELCOME_STYLES } from '@/lib/booth/welcomeStyles';
import { updateBooth, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { EXPOSURE_KEYS, exposureLabel, optionsFor } from '@/lib/hardware/exposure';
import { dashboardHref } from '@/lib/routes';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import { DashLink, useUnsaved } from './DashContext';
import { ColorField, Field, ImageField, NumberField, PickSome, SelectField } from './fields';
import { useFeedback } from './Feedback';
import { Check, Segments, ui } from './ui';

/** The settings that hold a value of type T. */
type KeyOf<T> = { [K in BoothField]: T extends BoothConfig[K] ? K : never }[BoothField];

const SCREENS = ['welcome', 'payment', 'frame', 'camera', 'pick', 'editor', 'result'] as const;
const MAX_PRICE = 10_000_000;

/** One photobox's whole setup. Only what was changed is saved, so a setting changed on the booth meanwhile stays. */
export function BoothEditor({ booth, locations, templates, frames, filters, onSaved, children }: {
  booth: BoothRow;
  /** Locations typed on other photoboxes, offered while typing. */
  locations: string[];
  templates: OutletEvent[];
  frames: FrameTemplate[];
  filters: FilterDef[];
  onSaved: (booth: BoothRow) => void;
  /** The template list, shown under the name. */
  children: React.ReactNode;
}) {
  const { t, lang } = useDashT();
  const { act } = useFeedback();
  const form = useId();
  const [edits, setEdits] = useState<Partial<BoothConfig>>({});
  const [name, setName] = useState(booth.name);
  const [location, setLocation] = useState(booth.location ?? '');
  const [screen, setScreen] = useState<(typeof SCREENS)[number]>('welcome');
  const [saving, setSaving] = useState(false);

  const saved = toConfig(booth.fields);
  // Another template brings its own look; what is typed after picking it wins.
  const { activeEventId: picked, ...own } = edits;
  const draft: BoothConfig = { ...saved, ...(picked === undefined ? {} : templateConfig(templates.find((e) => e.id === picked))), ...own };
  const template = templates.find((e) => e.id === draft.activeEventId);
  const changed = (Object.keys(draft) as BoothField[]).filter((k) => JSON.stringify(draft[k]) !== JSON.stringify(saved[k]));
  const dirty = changed.length > 0 || name.trim() !== booth.name || location.trim() !== (booth.location ?? '');
  useUnsaved(dirty);

  const set = <K extends BoothField>(key: K, value: BoothConfig[K]) => setEdits((e) => ({ ...e, [key]: value }));

  const pickTemplate = (id: string) =>
    setEdits((e) => {
      const look = templateConfig({ id, name: '' });
      const kept = Object.fromEntries(Object.entries(e).filter(([k]) => !(k in look)));
      return id === saved.activeEventId ? kept : { ...kept, activeEventId: id };
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      const config = Object.fromEntries(changed.map((k) => [k, draft[k]]));
      onSaved(await updateBooth(booth, { name: name.trim(), location: location.trim(), config }));
      setEdits({});
    }, t('common.saved'));
    setSaving(false);
  };

  const number = (key: KeyOf<number>, label: DashKey, min: number, max: number) => <NumberField label={t(label)} value={draft[key]} min={min} max={max} onChange={(n) => set(key, n)} />;
  const price = (key: KeyOf<number>, label: DashKey) => number(key, label, 0, MAX_PRICE);
  const text = (key: KeyOf<string>, label: DashKey) => <Field label={t(label)} value={draft[key]} onChange={(v) => set(key, v)} />;
  const check = (key: KeyOf<boolean>, label: DashKey) => (
    <div className="self-end">
      <Check label={t(label)} checked={draft[key]} onChange={(on) => set(key, on)} />
    </div>
  );
  const image = (key: KeyOf<string>, label: DashKey, kind: 'logo' | 'background') => <ImageField label={t(label)} value={draft[key]} kind={kind} onChange={(v) => set(key, v)} />;
  const color = (key: KeyOf<string>, label: DashKey, standard: string) => <ColorField label={t(label)} value={draft[key]} standard={standard} onChange={(v) => set(key, v)} />;
  const choice = <K extends 'pricingModel' | 'orientation' | 'flow' | 'language'>(key: K, label: DashKey, options: Array<[BoothConfig[K], string]>) => (
    <div className={`${ui.label} col-span-full`}>
      {t(label)}
      <div className="text-ink">
        <Segments label={t(label)} value={draft[key]} options={options.map(([id, text]) => ({ id, label: text }))} onChange={(v) => set(key, v)} />
      </div>
    </div>
  );
  // An emptied text is saved as '', because saving never removes a key.
  const screenKey = (part: 'title' | 'backgroundUrl') => ({
    value: draft.screenLook[`${screen}.${part}`] ?? '',
    onChange: (v: string) => set('screenLook', { ...draft.screenLook, [`${screen}.${part}`]: v }),
  });

  return (
    <div>
      <section className="py-6 border-b border-paper-line">
        <div className={ui.fields}>
          <Field form={form} required pattern=".*\S.*" maxLength={60} label={t('photobox.name')} value={name} onChange={setName} />
          <Field form={form} maxLength={80} list={`${form}-locations`} label={t('photobox.location')} value={location} onChange={setLocation} />
          <datalist id={`${form}-locations`}>
            {locations.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <SelectField label={t('booth.event')} value={template?.id ?? ''} onChange={pickTemplate}>
            <option value="">{t('booth.noEvent')}</option>
            {templates.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </SelectField>
        </div>
      </section>

      {/* Templates have forms of their own, so the photobox's form starts after them and the name above belongs to it by id. */}
      <section className="py-6 border-b border-paper-line">{children}</section>

      <form id={form} onSubmit={(e) => void save(e)}>
        <Section title={t('photobox.sales')}>
          {!template && (
            <SelectField label={t('booth.mode')} value={draft.mode} onChange={(v) => set('mode', v)}>
              <option value="event">{t('booth.modeEvent')}</option>
              <option value="regular">{t('booth.modeRegular')}</option>
            </SelectField>
          )}
          {draft.mode === 'regular' && (
            <>
              {choice('pricingModel', 'photobox.colPrice', [
                ['bundle', t('booth.modelBundle')],
                ['category', t('booth.modelCategory')],
              ])}
              {draft.pricingModel === 'bundle' ? (
                <>
                  {price('price', 'booth.price')}
                  {price('bundle2Price', 'booth.bundle2')}
                  {price('bundle3Price', 'booth.bundle3')}
                  {/* A package that older photoboxes still sell. */}
                  {saved.bundlePrints > 0 && saved.bundlePrice > 0 && (
                    <NumberField label={t('booth.bundlePrints', { n: saved.bundlePrints })} value={draft.bundlePrice} min={0} max={MAX_PRICE} onChange={(n) => set('bundlePrice', n)} />
                  )}
                </>
              ) : (
                frameCategories(frames).map((c) => (
                  <NumberField key={c} label={`${categoryName(c, lang)} (Rp)`} value={draft.categoryPrices[c] ?? 0} min={0} max={MAX_PRICE} onChange={(n) => set('categoryPrices', { ...draft.categoryPrices, [c]: n })} />
                ))
              )}
              {price('extraPrintPrice', 'booth.extraPrint')}
              <p className="col-span-full text-[14px] text-muted">{t('booth.zeroOff')}</p>
            </>
          )}
          <PickSome label={t('photobox.frames')} items={frames} value={draft.frameIds} onChange={(ids) => set('frameIds', ids)} />
          <PickSome label={t('photobox.filters')} items={filters.filter((f) => f.id !== 'none')} value={draft.filterIds} onChange={(ids) => set('filterIds', ids)} />
        </Section>

        <Section title={t('photobox.look')}>
          <div className={`${ui.label} col-span-full`}>
            {t('photobox.style')}
            <div role="group" aria-label={t('photobox.style')} className="text-ink grid gap-3 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              {WELCOME_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={draft.welcomeStyle === s.id}
                  onClick={() => set('welcomeStyle', s.id)}
                  className={`h-24 rounded border px-4 pb-3 text-left grid content-end text-[16px] font-medium cursor-pointer ${draft.welcomeStyle === s.id ? 'border-accent outline outline-accent' : 'border-paper-control hover:bg-paper-surface'}`}
                >
                  {s.label[lang]}
                </button>
              ))}
            </div>
          </div>
          {choice('orientation', 'photobox.orientation', [
            ['landscape', t('photobox.landscape')],
            ['portrait', t('photobox.portrait')],
          ])}
          {choice('flow', 'photobox.flow', [
            ['frame_first', t('photobox.frameFirst')],
            ['photo_first', t('photobox.photoFirst')],
            ['unlimited', t('photobox.unlimited')],
          ])}
          {draft.flow === 'unlimited' && number('unlimitedMax', 'booth.shotMax', 2, 50)}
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
                <Field label={t('photobox.title2')} {...screenKey('title')} />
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
            <Field label={t('booth.daemon')} value={draft.daemonUrl} problem={!isDaemonAddress(draft.daemonUrl) && t('booth.badAddress')} onChange={(v) => set('daemonUrl', v.trim())} />
          </Group>
          <Group title={t('photobox.timers')}>
            {draft.flow !== 'unlimited' && (
              <>
                {number('shotMax', 'booth.shotMax', 1, 12)}
                {number('shotCount', 'booth.shotCount', 1, draft.shotMax || 12)}
              </>
            )}
            {number('countdownSeconds', 'booth.countdown', 1, 15)}
            {number('reviewSeconds', 'booth.review', 0, 15)}
            {number('sessionSeconds', 'booth.sessionTimer', 30, 900)}
            {number('retentionDays', 'booth.retention', 1, 90)}
            {check('playAudio', 'booth.audio')}
          </Group>
        </Section>
      </form>

      <div className="sticky bottom-0 z-10 -mb-8 -mx-5 md:-mx-6 lg:-mx-10 px-5 md:px-6 lg:px-10 py-3 flex justify-end gap-3 bg-paper border-t border-paper-line">
        <DashLink href={dashboardHref('/photobox')} className={ui.second}>
          {t('photobox.cancelChanges')}
        </DashLink>
        <button type="submit" form={form} disabled={!dirty || saving} className={ui.primary}>
          {t('photobox.saveChanges')}
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 py-6 border-b border-paper-line last:border-b-0">
      <h2 className={ui.heading}>{title}</h2>
      <div className={ui.fields}>{children}</div>
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="col-span-full grid gap-3 pt-2">
      <h3 className="text-[16px] font-semibold">{title}</h3>
      <div className={ui.fields}>{children}</div>
    </div>
  );
}
