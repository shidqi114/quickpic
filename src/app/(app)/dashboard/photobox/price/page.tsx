'use client';

import React, { useCallback, useId, useState } from 'react';
import { useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PriceFields, usePriceText } from '@/components/dashboard/PriceFields';
import { SaveBar } from '@/components/dashboard/SaveBar';
import { Check, Ready, Section, ui } from '@/components/dashboard/ui';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { frameCategories } from '@/lib/booth/frames';
import type { Prices } from '@/lib/booth/pricing';
import { fillGaps, toConfig } from '@/lib/booth/settings';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { generalPrices, listBooths, saveGeneralPrices, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';

interface Setup {
  prices: Prices;
  booths: BoothRow[];
  categories: string[];
}

export default function GeneralPricePage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const setup = useLoad<Setup>(
    useCallback(async () => {
      const [prices, booths, frames] = await Promise.all([generalPrices(ownerId), listBooths(ownerId), listFrames(ownerId)]);
      return { prices, booths, categories: frameCategories(mergeFrames(FRAME_TEMPLATES, frames)) };
    }, [ownerId])
  );
  return (
    <>
      <PageHeader back="/photobox" title={t('price.general')} />
      <Ready of={setup}>{(data) => <PriceForm {...data} onSaved={(saved) => setup.change((d) => ({ ...d, ...saved }))} />}</Ready>
    </>
  );
}

const follows = (b: BoothRow) => toConfig(b.fields).priceFrom === 'general';

/** The general price, and the photoboxes that sell at it. */
function PriceForm({ prices, booths, categories, onSaved }: Setup & { onSaved: (saved: Pick<Setup, 'prices' | 'booths'>) => void }) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { act } = useFeedback();
  const price = usePriceText();
  const form = useId();
  const [edits, setEdits] = useState<Partial<Prices>>({});
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const draft: Prices = { ...prices, ...edits };
  const ticked = (b: BoothRow) => ticks[b.id] ?? follows(b);
  const dirty = JSON.stringify(draft) !== JSON.stringify(prices) || booths.some((b) => ticked(b) !== follows(b));

  const reset = () => {
    setEdits({});
    setTicks({});
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      const next = fillGaps(draft, prices);
      const followers = booths.filter(ticked).map((b) => b.id);
      onSaved({ prices: next, booths: await saveGeneralPrices(ownerId, next, booths, followers) });
      reset();
    }, t('common.saved'));
    setSaving(false);
  };

  return (
    <>
      <form id={form} onSubmit={(e) => void save(e)} className="grid lg:grid-cols-[3fr_2fr] items-start gap-4">
        <Section title={t('photobox.colPrice')}>
          <PriceFields value={draft} categories={categories} onChange={(change) => setEdits((e) => ({ ...e, ...change }))} />
        </Section>
        {booths.length > 0 && (
          <section className={`${ui.card} p-5 md:p-7 grid gap-4`}>
            <h2 className={ui.heading}>{t('fin.booths')}</h2>
            <ul className="divide-y divide-paper-line">
              {booths.length > 1 && (
                <li>
                  <Check label={t('fin.allBooths')} checked={booths.every(ticked)} onChange={(on) => setTicks(Object.fromEntries(booths.map((b) => [b.id, on])))} />
                </li>
              )}
              {booths.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-4">
                  <Check label={b.name} checked={ticked(b)} onChange={(on) => setTicks((now) => ({ ...now, [b.id]: on }))} />
                  <span className="shrink-0 text-[15px] text-muted tabular-nums">{price.short(toConfig(b.fields))}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </form>
      <SaveBar form={form} dirty={dirty} busy={saving} onCancel={reset} />
    </>
  );
}
