'use client';

import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { FinanceFilterBar, Stat, useFinance } from '@/components/dashboard/FinanceFilterBar';
import { useDashT } from '@/lib/dashStrings';
import { rupiah } from '@/lib/booth/pricing';
import { dailySeries, totals, type DayPoint } from '@/lib/dashboard/finance';
import { downloadXlsx } from '@/lib/dashboard/xlsx';

const cell = 'px-3 py-3 text-left';

/** Bars of income per day, drawn by hand so the page needs no chart library. */
function Bars({ points }: { points: DayPoint[] }) {
  const W = 880;
  const H = 240;
  const padL = 8;
  const padB = 28;
  const max = Math.max(1, ...points.map((p) => p.income));
  const bw = (W - padL) / Math.max(1, points.length);
  const every = Math.ceil(points.length / 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Daily income">
      <line x1={padL} x2={W} y1={H - padB} y2={H - padB} className="stroke-paper-line" />
      {points.map((p, i) => {
        const h = Math.round(((H - padB - 8) * p.income) / max);
        const x = padL + i * bw;
        return (
          <g key={p.day}>
            <rect x={x + bw * 0.15} y={H - padB - h} width={Math.max(1, bw * 0.7)} height={h} rx={2} className="fill-accent">
              <title>{`${p.day}: ${rupiah(p.income)}`}</title>
            </rect>
            {i % every === 0 && (
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="fill-muted" fontSize="11">
                {p.day.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function AnalyticsPage() {
  const { t } = useDashT();
  const f = useFinance();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const sum = f.txs ? totals(f.txs) : null;
  const series = f.txs ? dailySeries(f.txs, f.days.from || (f.txs.length ? new Date(Math.min(...f.txs.map((x) => x.at))).toISOString().slice(0, 10) : ''), f.days.to || new Date().toISOString().slice(0, 10)) : [];

  const exportXlsx = () =>
    downloadXlsx(
      'daily-trend',
      'Daily trend',
      [
        { header: t('fin.day'), key: 'day', width: 14 },
        { header: t('fin.transactions'), key: 'tx' },
        { header: t('fin.sessions'), key: 'sessions' },
        { header: t('fin.income'), key: 'income', money: true },
      ],
      series.map((p) => ({ day: p.day, tx: p.transactions, sessions: p.sessions, income: p.income }))
    );

  const toggle = (k: 'chart' | 'table') => (
    <button type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`h-10 px-4 rounded text-[15px] cursor-pointer ${view === k ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}>
      {t(`fin.${k}`)}
    </button>
  );

  return (
    <>
      <PageHeader title={t('nav.analytics')} />
      <FinanceFilterBar filter={f.filter} setFilter={f.setFilter} locations={f.locations} booths={f.booths} />
      {!sum ? (
        <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />
      ) : (
        <>
          <dl className="mt-6 flex flex-wrap gap-4">
            <Stat label={t('fin.sessionIncome')} value={rupiah(sum.income - sum.extraIncome)} />
            <Stat label={t('fin.extraIncome')} value={rupiah(sum.extraIncome)} />
            <Stat label={t('fin.average')} value={rupiah(sum.average)} />
            <Stat label={t('fin.transactions')} value={sum.transactions} />
          </dl>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <h2 className="text-[18px] font-semibold mr-auto">{t('fin.trend')}</h2>
            {toggle('chart')}
            {toggle('table')}
            {series.length > 0 && (
              <button type="button" onClick={() => void exportXlsx()} className="h-10 px-4 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                <Download className="w-4 h-4" /> Excel
              </button>
            )}
          </div>
          {sum.transactions + (f.txs?.length ?? 0) === 0 ? (
            <p className="mt-4 text-[16px] text-muted">{t('fin.none')}</p>
          ) : view === 'chart' ? (
            <div className="mt-4"><Bars points={series} /></div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full max-w-2xl text-[15px] border-collapse">
                <thead className="text-muted text-[14px]">
                  <tr className="border-b border-paper-line">
                    <th className={`${cell} font-normal`}>{t('fin.day')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.transactions')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.sessions')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.income')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...series].reverse().map((p) => (
                    <tr key={p.day} className="border-b border-paper-line">
                      <td className={`${cell} tabular-nums`}>{p.day}</td>
                      <td className={`${cell} text-right tabular-nums`}>{p.transactions}</td>
                      <td className={`${cell} text-right tabular-nums`}>{p.sessions}</td>
                      <td className={`${cell} text-right tabular-nums`}>{rupiah(p.income)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
