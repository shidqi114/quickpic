'use client';

import React from 'react';
import { Download, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { FinanceFilterBar, Stat, useFinance } from '@/components/dashboard/FinanceFilterBar';
import { useDashT } from '@/lib/dashStrings';
import { rupiah } from '@/lib/booth/pricing';
import { breakdown, totals } from '@/lib/dashboard/finance';
import { downloadXlsx } from '@/lib/dashboard/xlsx';

const cell = 'px-3 py-3 text-left';

export default function IncomePage() {
  const { t } = useDashT();
  const f = useFinance();
  const sum = f.txs ? totals(f.txs) : null;
  const rows = f.txs ? breakdown(f.txs) : [];

  const exportXlsx = () =>
    downloadXlsx(
      'income',
      'Income',
      [
        { header: t('fin.location'), key: 'outlet', width: 24 },
        { header: t('fin.booth'), key: 'booth', width: 24 },
        { header: t('fin.sessions'), key: 'sessions' },
        { header: t('fin.prints'), key: 'prints' },
        { header: t('fin.extraPrints'), key: 'extra' },
        { header: t('fin.income'), key: 'income', money: true },
      ],
      rows.map((r) => ({ outlet: f.outletName(r.outletId), booth: f.boothName(r.boothId), sessions: r.sessions, prints: r.prints, extra: r.extraPrints, income: r.income }))
    );

  return (
    <>
      <PageHeader title={t('nav.income')} />
      <FinanceFilterBar filter={f.filter} setFilter={f.setFilter} locations={f.locations} booths={f.booths} />
      {!sum ? (
        <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />
      ) : (
        <>
          <dl className="mt-6 flex flex-wrap gap-4">
            <Stat label={t('fin.booths')} value={sum.booths} />
            <Stat label={t('fin.sessions')} value={sum.sessions} />
            <Stat label={t('fin.prints')} value={sum.prints} />
            <Stat label={t('fin.income')} value={rupiah(sum.income)} />
          </dl>
          <div className="mt-8 flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold">{t('fin.breakdown')}</h2>
            {rows.length > 0 && (
              <button type="button" onClick={() => void exportXlsx()} className="h-10 px-4 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                <Download className="w-4 h-4" /> Excel
              </button>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="mt-4 text-[16px] text-muted">{t('fin.none')}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[15px] border-collapse">
                <thead className="text-muted text-[14px]">
                  <tr className="border-b border-paper-line">
                    <th className={`${cell} font-normal`}>{t('fin.location')}</th>
                    <th className={`${cell} font-normal`}>{t('fin.booth')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.sessions')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.prints')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.extraPrints')}</th>
                    <th className={`${cell} font-normal text-right`}>{t('fin.income')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.outletId}|${r.boothId}`} className="border-b border-paper-line">
                      <td className={cell}>{f.outletName(r.outletId)}</td>
                      <td className={cell}>{f.boothName(r.boothId)}</td>
                      <td className={`${cell} text-right tabular-nums`}>{r.sessions}</td>
                      <td className={`${cell} text-right tabular-nums`}>{r.prints}</td>
                      <td className={`${cell} text-right tabular-nums`}>{r.extraPrints}</td>
                      <td className={`${cell} text-right tabular-nums`}>{rupiah(r.income)}</td>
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
