'use client';

import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { FinancePage, Stat } from '@/components/dashboard/Finance';
import { ui } from '@/components/dashboard/ui';
import { rupiah } from '@/lib/booth/pricing';
import { breakdown, totals, type BreakdownRow } from '@/lib/dashboard/finance';
import { useDashT } from '@/lib/dashStrings';

export default function IncomePage() {
  const { t } = useDashT();
  return (
    <FinancePage title={t('nav.income')}>
      {({ sales, boothName, period }) => {
        const sum = totals(sales);
        const rows = breakdown(sales);
        const columns: Column<BreakdownRow>[] = [
          { header: t('fin.location'), value: (r) => r.location || '—', width: 24 },
          { header: t('fin.booth'), value: (r) => boothName(r.boothId), width: 24 },
          { header: t('fin.sessions'), value: (r) => r.sessions },
          { header: t('fin.prints'), value: (r) => r.prints },
          { header: t('fin.extraPrints'), value: (r) => r.extraPrints },
          { header: t('fin.income'), value: (r) => r.income, money: true },
        ];
        return (
          <>
            <dl className="mt-6 flex flex-wrap gap-4">
              <Stat label={t('fin.income')} value={rupiah(sum.income)} />
              <Stat label={t('fin.sessions')} value={sum.sessions} />
              <Stat label={t('fin.prints')} value={sum.prints} />
              <Stat label={t('fin.booths')} value={sum.booths} />
            </dl>
            <div className="mt-8 flex items-center justify-between gap-3">
              <h2 className={ui.heading}>{t('fin.breakdown')}</h2>
              {rows.length > 0 && <ExcelButton file={`income-${period}`} sheet={t('nav.income')} columns={columns} rows={rows} />}
            </div>
            {rows.length ? <DataTable className="mt-3" columns={columns} rows={rows} rowKey={(r) => r.boothId} /> : <p className={`mt-4 ${ui.note}`}>{t('fin.none')}</p>}
          </>
        );
      }}
    </FinancePage>
  );
}
