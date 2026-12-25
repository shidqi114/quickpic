'use client';

import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { FinancePage, useMethodText, type FinanceView } from '@/components/dashboard/Finance';
import { SaleAmount } from '@/components/dashboard/SaleAmount';
import { ui } from '@/components/dashboard/ui';
import { rupiah } from '@/lib/booth/pricing';
import type { Sale } from '@/lib/dashboard/finance';
import { useDashT } from '@/lib/dashStrings';

export default function ExcelPage() {
  const { t } = useDashT();
  const method = useMethodText();
  const columns = ({ boothName, onCorrected }: Pick<FinanceView, 'boothName' | 'onCorrected'>): Column<Sale>[] => [
    { header: t('fin.id'), value: (s) => s.sessionId, width: 22, fileOnly: true },
    { header: t('fin.date'), value: (s) => new Date(s.at) },
    { header: t('fin.location'), value: (s) => s.location || '—', width: 22, fileOnly: true },
    { header: t('fin.booth'), value: (s) => boothName(s.boothId), under: (s) => s.location, width: 22 },
    { header: t('fin.frame'), value: (s) => s.frameName ?? '', width: 22 },
    { header: t('fin.method'), value: method, under: (s) => [s.voucherCode, s.staffId].filter(Boolean).join(' · '), width: 20 },
    {
      header: t('fin.paidAmount'),
      value: (s) => s.amount,
      money: true,
      show: (s) => <SaleAmount sale={s} onSaved={onCorrected} />,
      under: (s) => (s.discount ? `${t('fin.discount')} ${rupiah(s.discount)}` : undefined),
    },
    { header: t('fin.typed'), value: (s) => s.corrected?.from ?? '', money: true, fileOnly: true },
    { header: t('fin.extraPrints'), value: (s) => s.extraPrints },
    { header: t('fin.discount'), value: (s) => s.discount, money: true, fileOnly: true },
    { header: t('fin.voucher'), value: (s) => s.voucherCode ?? '', fileOnly: true },
    { header: t('fin.name'), value: (s) => s.customer?.name ?? '', under: (s) => s.customer?.whatsapp, width: 18 },
    { header: t('fin.whatsapp'), value: (s) => s.customer?.whatsapp ?? '', width: 18, fileOnly: true },
    { header: t('fin.staff'), value: (s) => s.staffId ?? '', fileOnly: true },
  ];
  return (
    <FinancePage
      title={t('nav.excel')}
      events
      actions={(view) => <ExcelButton main file={`transactions-${view.period}`} sheet={t('fin.transactions')} columns={columns(view)} rows={view.sales} />}
    >
      {({ sales, ...view }) => (sales.length ? <DataTable columns={columns(view)} rows={sales} rowKey={(s) => s.id} /> : <p className={ui.note}>{t('fin.none')}</p>)}
    </FinancePage>
  );
}
