'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { getUserOutlets, type Outlet } from '@/lib/firebase';
import { listBooths, listTransactions } from '@/lib/booth/repo';
import { DEFAULT_FILTER, FILTER_KEY, filterTx, parseFilter, rangeDays, type FinanceFilter, type RangeKey, type Tx } from '@/lib/dashboard/finance';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const RANGES: RangeKey[] = ['today', 'yesterday', '7d', '30d', 'custom'];

/** Loads transactions once and keeps one filter shared by Income, Analytics and Excel. */
export function useFinance() {
  const [filter, setFilterState] = useState<FinanceFilter>(DEFAULT_FILTER);
  const [all, setAll] = useState<Tx[] | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [booths, setBooths] = useState<Array<{ id: string; name: string; outletId: string }>>([]);

  useEffect(() => {
    setFilterState(parseFilter(sessionStorage.getItem(FILTER_KEY)));
    const owner = currentOwnerId();
    void (async () => {
      const [tx, o, b] = await Promise.all([listTransactions(owner), getUserOutlets(owner), listBooths(owner)]);
      setAll(tx);
      setOutlets(o);
      setBooths(b.map((x) => ({ id: x.id, name: x.name, outletId: x.outletId })));
    })();
  }, []);

  const setFilter = useCallback((f: FinanceFilter) => {
    setFilterState(f);
    sessionStorage.setItem(FILTER_KEY, JSON.stringify(f));
  }, []);

  const txs = useMemo(() => (all ? filterTx(all, filter) : null), [all, filter]);
  const days = rangeDays(filter);
  const outletName = (id: string) => outlets.find((o) => o.id === id)?.name ?? id;
  const boothName = (id: string) => booths.find((b) => b.id === id)?.name ?? id;
  return { filter, setFilter, txs, days, outlets, booths, outletName, boothName };
}

export function FinanceFilterBar({ filter, setFilter, outlets, booths }: { filter: FinanceFilter; setFilter: (f: FinanceFilter) => void; outlets: Outlet[]; booths: Array<{ id: string; name: string; outletId: string }> }) {
  const { t } = useDashT();
  const set = (p: Partial<FinanceFilter>) => setFilter({ ...filter, ...p });
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5 border-b border-paper-line">
      <div className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={filter.range === r}
            onClick={() => set({ range: r })}
            className={`h-10 px-4 rounded text-[15px] cursor-pointer ${filter.range === r ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}
          >
            {t(`fin.${r}`)}
          </button>
        ))}
      </div>
      {filter.range === 'custom' && (
        <div className="flex gap-2">
          <input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => set({ from: e.target.value })} className={input} aria-label={t('bypass.from')} />
          <input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => set({ to: e.target.value })} className={input} aria-label={t('bypass.to')} />
        </div>
      )}
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" checked={filter.paid} onChange={(e) => set({ paid: e.target.checked })} className="w-4 h-4 accent-accent" />
        {t('fin.paid')}
      </label>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" checked={filter.bypass} onChange={(e) => set({ bypass: e.target.checked })} className="w-4 h-4 accent-accent" />
        {t('fin.bypass')}
      </label>
      <select value={filter.outletId} onChange={(e) => set({ outletId: e.target.value, boothId: '' })} className={input} aria-label={t('fin.location')}>
        <option value="">{t('fin.allLocations')}</option>
        {outlets.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
      <select value={filter.boothId} onChange={(e) => set({ boothId: e.target.value })} className={input} aria-label={t('fin.booth')}>
        <option value="">{t('fin.allBooths')}</option>
        {booths.filter((b) => !filter.outletId || b.outletId === filter.outletId).map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded border border-paper-line px-5 py-4 min-w-[190px] flex-1">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="text-[28px] font-semibold tabular-nums tracking-[-0.01em]">{value}</dd>
    </div>
  );
}
