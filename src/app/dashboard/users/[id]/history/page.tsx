'use client';

import { use, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDash } from '@/components/dashboard/DashContext';
import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import type { Transaction } from '@/lib/booth/transaction';
import { listBooths } from '@/lib/dashboard/boothRepo';
import { listUserBypasses } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { usersPath } from '@/lib/routes';

/** The sessions where a User's PIN skipped the payment. */
export default function UserHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = decodeURIComponent(use(params).id);
  const from = useSearchParams().get('role');
  const { t } = useDashT();
  const { ownerId } = useDash();
  const history = useLoad(
    useCallback(async () => {
      const [rows, booths] = await Promise.all([listUserBypasses(ownerId, userId), listBooths(ownerId)]);
      return { rows, names: new Map(booths.map((b) => [b.id, b.name])) };
    }, [ownerId, userId])
  );

  const columns: Column<Transaction & { id: string }>[] = [
    { header: t('fin.date'), value: (r) => new Date(r.at) },
    { header: t('fin.booth'), value: (r) => history.data?.names.get(r.boothId) ?? t('gallery.unknownBooth'), width: 24 },
    { header: t('bypass.amount'), value: (r) => r.amount, money: true },
  ];

  return (
    <>
      <PageHeader back={usersPath(from)} title={`${t('users.history')} · ${userId}`}>
        <ExcelButton file={`bypass-${userId}`} sheet={t('users.history')} columns={columns} rows={history.data?.rows ?? []} />
      </PageHeader>
      <Ready of={history}>
        {({ rows }) => (rows.length === 0 ? <p className={`mt-6 ${ui.note}`}>{t('users.historyEmpty')}</p> : <DataTable className="mt-2" columns={columns} rows={rows} rowKey={(r) => r.id} />)}
      </Ready>
    </>
  );
}
