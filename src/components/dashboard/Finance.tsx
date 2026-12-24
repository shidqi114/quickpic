'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { boothLocations, locationByBooth } from '@/lib/booth/templates';
import type { Transaction } from '@/lib/booth/transaction';
import { listBooths, type BoothRow } from '@/lib/dashboard/boothRepo';
import { filterSales, parseFilter, rangeDays, type FinanceFilter, type Sale } from '@/lib/dashboard/finance';
import { listTransactions } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { useDash } from './DashContext';
import { PageHeader } from './PageHeader';
import { RangePicker } from './RangePicker';
import { Ready, ui } from './ui';

const FILTER_KEY = 'quickpic_finance_filter';
const KEEP_MS = 5 * 60_000;

/** The last read, so moving between Income, Analytics and Excel doesn't read every sale again. */
let kept: { ownerId: string; since: number; at: number; sales: Transaction[]; booths: BoothRow[] } | null = null;

async function read(ownerId: string, since: number) {
  if (kept?.ownerId === ownerId && kept.since <= since && Date.now() - kept.at < KEEP_MS) return kept;
  const [sales, booths] = await Promise.all([listTransactions(ownerId, since), listBooths(ownerId)]);
  kept = { ownerId, since, at: Date.now(), sales, booths };
  return kept;
}

export interface FinanceView {
  /** What the filter leaves, newest first. */
  sales: Sale[];
  days: { from: string; to: string };
  boothName: (id: string) => string;
  /** The days as part of a file name. */
  period: string;
}

/** Income, Analytics and Excel: one filter and one set of sales, shown in three ways. */
export function FinancePage({ title, actions, children }: { title: string; actions?: (view: FinanceView) => React.ReactNode; children: (view: FinanceView) => React.ReactNode }) {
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

  // A kept filter may name a location that no photobox has any more.
  const gone = Boolean(loaded.data && saved.location && !booths.locations.includes(saved.location));
  const filter = useMemo(() => (gone ? { ...saved, location: '', boothId: '' } : saved), [gone, saved]);
  const change = (part: Partial<FinanceFilter>) => {
    const next = { ...filter, ...part };
    setSaved(next);
    sessionStorage.setItem(FILTER_KEY, JSON.stringify(next));
  };

  const view = useMemo<FinanceView | null>(() => {
    if (!loaded.data) return null;
    const byId = new Map(booths.list.map((b) => [b.id, b]));
    const days = rangeDays(filter);
    return {
      sales: filterSales(loaded.data.sales.map((s) => ({ ...s, location: byId.get(s.boothId)?.location ?? '' })), filter),
      days,
      boothName: (id) => byId.get(id)?.name ?? t('gallery.unknownBooth'),
      period: [days.from, days.to].filter(Boolean).join('_') || 'all',
    };
  }, [loaded.data, booths, filter, t]);

  const refresh = () => {
    kept = null;
    loaded.reload();
  };

  return (
    <>
      <PageHeader title={title}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={refresh} disabled={loaded.busy} aria-label={t('common.refresh')} title={t('common.refresh')} className={ui.icon}>
            <RefreshCw className={`w-4 h-4 ${loaded.busy ? 'animate-spin' : ''}`} />
          </button>
          {view && actions?.(view)}
        </div>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5 border-b border-paper-line">
        <RangePicker value={filter} onChange={change} />
        <label className="flex items-center gap-2 text-[15px] cursor-pointer">
          <input type="checkbox" checked={filter.paid} onChange={(e) => change({ paid: e.target.checked })} className="w-4 h-4 accent-accent" />
          {t('fin.paid')}
        </label>
        <label className="flex items-center gap-2 text-[15px] cursor-pointer">
          <input type="checkbox" checked={filter.bypass} onChange={(e) => change({ bypass: e.target.checked })} className="w-4 h-4 accent-accent" />
          {t('fin.bypass')}
        </label>
        {booths.locations.length > 0 && (
          <select value={filter.location} onChange={(e) => change({ location: e.target.value, boothId: '' })} className={ui.tool} aria-label={t('fin.location')}>
            <option value="">{t('fin.allLocations')}</option>
            {booths.locations.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        <select value={filter.boothId} onChange={(e) => change({ boothId: e.target.value })} className={ui.tool} aria-label={t('fin.booth')}>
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

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded border border-paper-line px-5 py-4 min-w-[190px] flex-1">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="text-[28px] font-semibold tracking-[-0.01em]">{value}</dd>
    </div>
  );
}
