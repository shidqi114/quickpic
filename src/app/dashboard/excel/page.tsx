'use client';

import React from 'react';
import { Download, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { FinanceFilterBar, useFinance } from '@/components/dashboard/FinanceFilterBar';
import { useDashT } from '@/lib/dashStrings';
import { rupiah } from '@/lib/booth/pricing';
import { downloadXlsx } from '@/lib/dashboard/xlsx';

const cell = 'px-3 py-3 text-left whitespace-nowrap';

export default function ExcelPage() {
  const { t, lang } = useDashT();
  const f = useFinance();
  const rows = f.txs ?? [];
  const method = (m: string) => t(m === 'bypass' ? 'fin.bypassM' : m === 'voucher' ? 'fin.voucherM' : 'fin.qris');
  const when = (at: number) => new Date(at).toLocaleString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const exportXlsx = () =>
    downloadXlsx(
      'transactions',
      'Transactions',
      [
        { header: t('fin.id'), key: 'id', width: 22 },
        { header: t('fin.date'), key: 'date', width: 20 },
        { header: t('fin.location'), key: 'outlet', width: 22 },
        { header: t('fin.booth'), key: 'booth', width: 22 },
        { header: t('fin.frame'), key: 'frame', width: 22 },
        { header: t('fin.method'), key: 'method' },
        { header: t('fin.paidAmount'), key: 'paid', money: true },
        { header: t('fin.extraPrints'), key: 'extra' },
        { header: t('fin.discount'), key: 'discount', money: true },
        { header: t('fin.voucher'), key: 'voucher' },
        { header: t('fin.name'), key: 'name', width: 18 },
        { header: t('fin.whatsapp'), key: 'wa', width: 18 },
        { header: t('fin.staff'), key: 'staff' },
      ],
      rows.map((r) => ({
        id: r.sessionId,
        date: new Date(r.at),
        outlet: f.outletName(r.outletId),
        booth: f.boothName(r.boothId),
        frame: r.frameName ?? '',
        method: method(r.method),
        paid: r.amount,
        extra: r.extraPrints,
        discount: r.discount,
        voucher: r.voucherCode ?? '',
        name: r.customer?.name ?? '',
        wa: r.customer?.whatsapp ?? '',
        staff: r.staffId ?? '',
      }))
    );

  return (
    <>
      <PageHeader title={t('nav.excel')}>
        {rows.length > 0 && (
          <button type="button" onClick={() => void exportXlsx()} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
            <Download className="w-4 h-4" /> {t('fin.download')}
          </button>
        )}
      </PageHeader>
      <FinanceFilterBar filter={f.filter} setFilter={f.setFilter} locations={f.locations} booths={f.booths} />
      <h2 className="mt-6 text-[18px] font-semibold">{t('fin.raw')}</h2>
      {!f.txs ? (
        <Loader2 className="mt-4 w-5 h-5 animate-spin text-muted" />
      ) : rows.length === 0 ? (
        <p className="mt-4 text-[16px] text-muted">{t('fin.none')}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[15px] border-collapse">
            <thead className="text-muted text-[14px]">
              <tr className="border-b border-paper-line">
                {['fin.date', 'fin.location', 'fin.booth', 'fin.frame', 'fin.method', 'fin.paidAmount', 'fin.extraPrints', 'fin.discount', 'fin.name', 'fin.whatsapp', 'fin.staff'].map((k) => (
                  <th key={k} className={`${cell} font-normal`}>{t(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sessionId} className="border-b border-paper-line">
                  <td className={`${cell} tabular-nums`}>{when(r.at)}</td>
                  <td className={cell}>{f.outletName(r.outletId)}</td>
                  <td className={cell}>{f.boothName(r.boothId)}</td>
                  <td className={cell}>{r.frameName ?? ''}</td>
                  <td className={cell}>{method(r.method)}</td>
                  <td className={`${cell} tabular-nums`}>{rupiah(r.amount)}</td>
                  <td className={`${cell} tabular-nums`}>{r.extraPrints}</td>
                  <td className={`${cell} tabular-nums`}>{rupiah(r.discount)}</td>
                  <td className={cell}>{r.customer?.name ?? ''}</td>
                  <td className={`${cell} tabular-nums`}>{r.customer?.whatsapp ?? ''}</td>
                  <td className={cell}>{r.staffId ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
