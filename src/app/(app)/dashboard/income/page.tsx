'use client';

import { useState } from 'react';
import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { FinancePage, useMethodText } from '@/components/dashboard/Finance';
import { SaleAmount } from '@/components/dashboard/SaleAmount';
import { Stats } from '@/components/dashboard/Stats';
import { Dialog, Part, ui } from '@/components/dashboard/ui';
import { rupiah } from '@/lib/booth/pricing';
import { breakdown, totals, type BreakdownRow, type Sale } from '@/lib/dashboard/finance';
import { totalsByUser, type UserTotal } from '@/lib/dashboard/userTotals';
import { useDashT } from '@/lib/dashStrings';

export default function IncomePage() {
  const { t } = useDashT();
  const method = useMethodText();
  /** The User whose cash is open. The booth's own PIN has no name. */
  const [open, setOpen] = useState<string | null>(null);
  const name = (by: string) => by || t('bypass.pin');
  return (
    <FinancePage title={t('nav.income')}>
      {({ sales, boothName, period, onCorrected }) => {
        const sum = totals(sales);
        const rows = breakdown(sales);
        // What each User has to hand in.
        const typed = sales.filter((s) => s.method === 'cash');
        const cash = totalsByUser(typed.map((s) => ({ by: s.staffId, amount: s.amount })));
        const columns: Column<BreakdownRow>[] = [
          { header: t('fin.location'), value: (r) => r.location || '—', width: 24, fileOnly: true },
          { header: t('fin.booth'), value: (r) => boothName(r.boothId), under: (r) => r.location, width: 24 },
          { header: t('fin.sessions'), value: (r) => r.sessions },
          { header: t('fin.prints'), value: (r) => r.prints },
          { header: t('fin.extraPrints'), value: (r) => r.extraPrints },
          { header: t('fin.income'), value: (r) => r.income, money: true },
        ];
        const cashColumns: Column<UserTotal>[] = [
          {
            header: t('fin.staff'),
            value: (u) => name(u.by),
            show: (u) => (
              <button type="button" onClick={() => setOpen(u.by)} className="text-accent font-medium cursor-pointer hover:underline underline-offset-4">
                {name(u.by)}
              </button>
            ),
          },
          { header: t('fin.transactions'), value: (u) => u.count },
          { header: t('bypass.amount'), value: (u) => u.amount, money: true },
        ];
        const typedColumns: Column<Sale>[] = [
          { header: t('fin.date'), value: (s) => new Date(s.at) },
          { header: t('fin.booth'), value: (s) => boothName(s.boothId), under: method },
          { header: t('bypass.amount'), value: (s) => s.amount, money: true, show: (s) => <SaleAmount sale={s} onSaved={onCorrected} /> },
        ];
        return (
          <>
            <Stats
              items={[
                { label: t('fin.income'), value: rupiah(sum.income) },
                { label: t('fin.sessions'), value: sum.sessions },
                { label: t('fin.prints'), value: sum.prints },
                { label: t('fin.booths'), value: sum.booths },
              ]}
            />
            <Part title={t('fin.breakdown')} actions={rows.length > 0 && <ExcelButton file={`income-${period}`} sheet={t('nav.income')} columns={columns} rows={rows} />}>
              {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(r) => r.boothId} /> : <p className={ui.note}>{t('fin.none')}</p>}
            </Part>
            {cash.length > 0 && (
              <Part title={t('fin.cash')}>
                <DataTable className="max-w-xl" columns={cashColumns} rows={cash} rowKey={(u) => u.by} />
              </Part>
            )}
            {open !== null && (
              <Dialog shape="side" title={`${t('fin.cash')}, ${name(open)}`} onClose={() => setOpen(null)}>
                <DataTable columns={typedColumns} rows={typed.filter((s) => (s.staffId ?? '') === open)} rowKey={(s) => s.id} />
              </Dialog>
            )}
          </>
        );
      }}
    </FinancePage>
  );
}
