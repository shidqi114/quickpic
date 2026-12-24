'use client';

import { useState } from 'react';
import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { FinancePage, type FinanceView } from '@/components/dashboard/Finance';
import { Stats } from '@/components/dashboard/Stats';
import { TrendChart, trendLabel } from '@/components/dashboard/TrendChart';
import { Segments, ui } from '@/components/dashboard/ui';
import { rupiah } from '@/lib/booth/pricing';
import { totals, trend, type TrendPoint } from '@/lib/dashboard/finance';
import { useDashT } from '@/lib/dashStrings';

export default function AnalyticsPage() {
  const { t } = useDashT();
  return <FinancePage title={t('nav.analytics')}>{(view) => <Analytics {...view} />}</FinancePage>;
}

function Analytics({ sales, days, period }: FinanceView) {
  const { t, locale } = useDashT();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const sum = totals(sales);
  const series = trend(sales, days);
  const title = t(series.by === 'day' ? 'fin.trend' : 'fin.trendMonth');
  const columns: Column<TrendPoint>[] = [
    { header: t(series.by === 'day' ? 'fin.day' : 'fin.month'), value: (p) => p.key, show: (p) => trendLabel(p.key, locale, true), width: 14 },
    { header: t('fin.transactions'), value: (p) => p.transactions },
    { header: t('fin.sessions'), value: (p) => p.sessions },
    { header: t('fin.income'), value: (p) => p.income, money: true },
  ];
  return (
    <>
      <Stats
        items={[
          { label: t('fin.sessionIncome'), value: rupiah(sum.income - sum.extraIncome) },
          { label: t('fin.extraIncome'), value: rupiah(sum.extraIncome) },
          { label: t('fin.average'), value: rupiah(sum.average) },
          { label: t('fin.transactions'), value: sum.transactions },
        ]}
      />
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <h2 className={`mr-auto ${ui.heading}`}>{title}</h2>
        {sales.length > 0 && (
          <>
            <Segments
              label={title}
              value={view}
              options={[
                { id: 'chart', label: t('fin.chart') },
                { id: 'table', label: t('fin.table') },
              ]}
              onChange={setView}
            />
            <ExcelButton file={`trend-${period}`} sheet={title} columns={columns} rows={series.points} />
          </>
        )}
      </div>
      {!sales.length ? (
        <p className={`mt-4 ${ui.note}`}>{t('fin.none')}</p>
      ) : view === 'chart' ? (
        <TrendChart trend={series} label={title} />
      ) : (
        <DataTable className="mt-3 max-w-2xl" columns={columns} rows={[...series.points].reverse()} rowKey={(p) => p.key} />
      )}
    </>
  );
}
