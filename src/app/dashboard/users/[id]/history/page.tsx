'use client';

import { use, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDash } from '@/components/dashboard/DashContext';
import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { useMethodText } from '@/components/dashboard/Finance';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import type { Transaction } from '@/lib/booth/transaction';
import { listBooths } from '@/lib/dashboard/boothRepo';
import { listUserSales } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { usersPath } from '@/lib/routes';

/** What was done with a User's PIN: payments skipped and cash taken. */
export default function UserHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = decodeURIComponent(use(params).id);
  const from = useSearchParams().get('role');
  const { t } = useDashT();
  const { ownerId } = useDash();
  const method = useMethodText();
  const history = useLoad(
    useCallback(async () => {
      const [rows, booths] = await Promise.all([listUserSales(ownerId, userId), listBooths(ownerId)]);
      return { rows, names: new Map(booths.map((b) => [b.id, b.name])) };
    }, [ownerId, userId])
  );

  const columns: Column<Transaction & { id: string }>[] = [
    { header: t('fin.date'), value: (r) => new Date(r.at) },
    { header: t('fin.booth'), value: (r) => history.data?.names.get(r.boothId) ?? t('gallery.unknownBooth'), width: 24 },
    { header: t('fin.method'), value: method, width: 20 },
    { header: t('bypass.amount'), value: (r) => r.amount, money: true },
  ];

  return (
    <>
      <PageHeader back={usersPath(from)} title={`${t('users.history')} · ${userId}`}>
        <ExcelButton file={`history-${userId}`} sheet={t('users.history')} columns={columns} rows={history.data?.rows ?? []} />
      </PageHeader>
      <Ready of={history}>
        {({ rows }) => (rows.length === 0 ? <p className={`mt-6 ${ui.note}`}>{t('users.historyEmpty')}</p> : <DataTable className="mt-2" columns={columns} rows={rows} rowKey={(r) => r.id} />)}
      </Ready>
    </>
  );
}
