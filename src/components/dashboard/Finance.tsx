'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { boothLocations, locationByBooth } from '@/lib/booth/templates';
import type { Transaction } from '@/lib/booth/transaction';
import { listBooths, type BoothRow } from '@/lib/dashboard/boothRepo';
import { filterSales, joinLate, parseFilter, rangeDays, type FinanceFilter, type Sale } from '@/lib/dashboard/finance';
import { listTransactions } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { useDash } from './DashContext';
import { PageHeader } from './PageHeader';
import { RangePicker } from './RangePicker';
import { Ready, Refresh, ui } from './ui';

const METHOD: Record<Transaction['method'], DashKey> = { qris: 'fin.qris', cash: 'fin.cash', voucher: 'fin.voucherM', bypass: 'fin.bypassM', event: 'fin.events' };

/** How a sale was paid, in words. */
export function useMethodText() {
  const { t } = useDashT();
  return (s: Transaction) => (s.sessions ? t(METHOD[s.method]) : `${t(METHOD[s.method])}, ${t('fin.reprint')}`);
}

const FILTER_KEY = 'quickpic_finance_filter';
const KEEP_MS = 5 * 60_000;
/** The two lists share a row on phones. */
const SELECT = 'grow basis-[130px] sm:grow-0 sm:basis-auto';

/** The last read, so moving between Income, Analytics and Excel doesn't read every sale again. */
let kept: { ownerId: string; since: number; at: number; sales: Array<Transaction & { id: string }>; booths: BoothRow[] } | null = null;

async function read(ownerId: string, since: number) {
  if (kept?.ownerId === ownerId && kept.since <= since && Date.now() - kept.at < KEEP_MS) return kept;
  const [sales, booths] = await Promise.all([listTransactions(ownerId, since), listBooths(ownerId)]);
  kept = { ownerId, since, at: Date.now(), sales: joinLate(sales), booths };
  return kept;
}

/** Takes over a corrected sale, so every money page shows it. */
export function keepSale({ id, amount, extraAmount, corrected }: Transaction & { id: string }) {
  if (kept) kept = { ...kept, sales: kept.sales.map((s) => (s.id === id ? { ...s, amount, extraAmount, corrected } : s)) };
}

export interface FinanceView {
  /** What the filter leaves, newest first. */
  sales: Sale[];
  days: { from: string; to: string };
  boothName: (id: string) => string;
  /** The days as part of a file name. */
  period: string;
  /** Shows the sales again once one was corrected. */
  onCorrected: () => void;
}

interface FinancePageProps {
  title: string;
  /** True to list free event sessions too, with a checkbox to leave them out. */
  events?: boolean;
  actions?: (view: FinanceView) => React.ReactNode;
  children: (view: FinanceView) => React.ReactNode;
}

/** Income, Analytics and Excel: one filter and one set of sales, shown in three ways. */
export function FinancePage({ title, events = false, actions, children }: FinancePageProps) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const [saved, setSaved] = useState(() => parseFilter(sessionStorage.getItem(FILTER_KEY)));
  const { from } = rangeDays(saved);
  const since = from ? startOfDay(from) : 0;
  const loaded = useLoad(useCallback(() => read(ownerId, since), [ownerId, since]));

  const booths = useMemo(() => {
    const list = loaded.data?.booths ?? [];
    const place = locationByBooth(list);
    return { locations: boothLocations(list), list: list.map((b) => ({ id: b.id, name: b.name, location: place.get(b.id) ?? '' })) };
  }, [loaded.data]);

  // A kept filter may name a photobox that was deleted, or a location that no photobox has any more.
  const gone = Boolean(
    loaded.data && ((saved.location && !booths.locations.includes(saved.location)) || (saved.boothId && !booths.list.some((b) => b.id === saved.boothId)))
  );
  const filter = useMemo(() => (gone ? { ...saved, location: '', boothId: '' } : saved), [gone, saved]);
  const change = (part: Partial<FinanceFilter>) => {
    const next = { ...filter, ...part };
    setSaved(next);
    sessionStorage.setItem(FILTER_KEY, JSON.stringify(next));
  };

  const { change: show } = loaded;
  const onCorrected = useCallback(() => show((data) => kept ?? data), [show]);

  const view = useMemo<FinanceView | null>(() => {
    if (!loaded.data) return null;
    const byId = new Map(booths.list.map((b) => [b.id, b]));
    const days = rangeDays(filter);
    return {
      sales: filterSales(loaded.data.sales.map((s) => ({ ...s, location: byId.get(s.boothId)?.location ?? '' })), { ...filter, events: events && filter.events }),
      days,
      boothName: (id) => byId.get(id)?.name ?? t('gallery.unknownBooth'),
      period: [days.from, days.to].filter(Boolean).join('_') || 'all',
      onCorrected,
    };
  }, [loaded.data, booths, filter, events, t, onCorrected]);

  const refresh = () => {
    kept = null;
    loaded.reload();
  };

  return (
    <>
      <PageHeader title={title}>
        <div className="flex items-center gap-2">
          <Refresh of={{ busy: loaded.busy, reload: refresh }} />
          {view && actions?.(view)}
        </div>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-7">
        <RangePicker value={filter} onChange={change} />
        {(events ? (['paid', 'bypass', 'events'] as const) : (['paid', 'bypass'] as const)).map((kind) => (
          <label key={kind} className="flex items-center gap-2 text-[15px] cursor-pointer">
            <input type="checkbox" checked={filter[kind]} onChange={(e) => change({ [kind]: e.target.checked })} className="w-4 h-4 accent-accent" />
            {t(`fin.${kind}`)}
          </label>
        ))}
        {booths.locations.length > 0 && (
          <select value={filter.location} onChange={(e) => change({ location: e.target.value, boothId: '' })} className={`${ui.tool} ${SELECT}`} aria-label={t('fin.location')}>
            <option value="">{t('fin.allLocations')}</option>
            {booths.locations.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        <select value={filter.boothId} onChange={(e) => change({ boothId: e.target.value })} className={`${ui.tool} ${SELECT}`} aria-label={t('fin.booth')}>
          <option value="">{t('fin.allBooths')}</option>
          {booths.list
            .filter((b) => !filter.location || b.location === filter.location)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
        </select>
      </div>
      <Ready of={loaded}>{() => view && children(view)}</Ready>
    </>
  );
}
