'use client';

import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { FinancePage } from '@/components/dashboard/Finance';
import { ui } from '@/components/dashboard/ui';
import type { Sale } from '@/lib/dashboard/finance';
import { useDashT, type DashKey } from '@/lib/dashStrings';

const METHOD: Record<Sale['method'], DashKey> = { qris: 'fin.qris', voucher: 'fin.voucherM', bypass: 'fin.bypassM', event: 'fin.events' };

export default function ExcelPage() {
  const { t } = useDashT();
  const columns = (boothName: (id: string) => string): Column<Sale>[] => [
    { header: t('fin.id'), value: (s) => s.sessionId, width: 22, fileOnly: true },
    { header: t('fin.date'), value: (s) => new Date(s.at) },
    { header: t('fin.location'), value: (s) => s.location || '—', width: 22 },
    { header: t('fin.booth'), value: (s) => boothName(s.boothId), width: 22 },
    { header: t('fin.frame'), value: (s) => s.frameName ?? '', width: 22 },
    { header: t('fin.method'), value: (s) => (s.sessions ? t(METHOD[s.method]) : `${t(METHOD[s.method])}, ${t('fin.reprint')}`), width: 20 },
    { header: t('fin.paidAmount'), value: (s) => s.amount, money: true },
    { header: t('fin.extraPrints'), value: (s) => s.extraPrints },
    { header: t('fin.discount'), value: (s) => s.discount, money: true },
    { header: t('fin.voucher'), value: (s) => s.voucherCode ?? '' },
    { header: t('fin.name'), value: (s) => s.customer?.name ?? '', width: 18 },
    { header: t('fin.whatsapp'), value: (s) => s.customer?.whatsapp ?? '', width: 18 },
    { header: t('fin.staff'), value: (s) => s.staffId ?? '' },
  ];
  return (
    <FinancePage
      title={t('nav.excel')}
      events
      actions={({ sales, boothName, period }) => <ExcelButton main file={`transactions-${period}`} sheet={t('fin.transactions')} columns={columns(boothName)} rows={sales} />}
    >
      {({ sales, boothName }) => (
        <>
          <h2 className={`mt-6 ${ui.heading}`}>{t('fin.raw')}</h2>
          {sales.length ? (
            <DataTable className="mt-3" columns={columns(boothName)} rows={sales} rowKey={(s) => s.id} />
          ) : (
            <p className={`mt-4 ${ui.note}`}>{t('fin.none')}</p>
          )}
        </>
      )}
    </FinancePage>
  );
}
