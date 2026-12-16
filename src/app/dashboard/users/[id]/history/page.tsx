'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { currentOwnerId } from '@/lib/owner';
import { rupiah } from '@/lib/booth/pricing';
import { listBooths, listTransactions } from '@/lib/booth/repo';
import { userHistory } from '@/lib/dashboard/team';

const cell = 'py-3 pr-4 text-left whitespace-nowrap';

export default function UserHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const userId = decodeURIComponent(id);
  const { t, lang } = useDashT();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listTransactions>> | null>(null);
  const [booths, setBooths] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const owner = currentOwnerId();
    void (async () => {
      const [tx, b] = await Promise.all([listTransactions(owner), listBooths(owner)]);
      setBooths(new Map(b.map((x) => [x.id, x.name])));
      setRows(userHistory(tx, userId));
    })();
  }, [userId]);

  const method = (m: string) => t(m === 'bypass' ? 'fin.bypassM' : m === 'voucher' ? 'fin.voucherM' : 'fin.qris');
  const when = (at: number) => new Date(at).toLocaleString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <Link href={dashboardHref('/users')} className="inline-flex items-center gap-2 text-[15px] text-muted hover:text-ink mb-4"><ArrowLeft className="w-4 h-4" />{t('nav.users')}</Link>
      <PageHeader title={`${t('users.history')} · ${userId}`} />
      {rows && rows.length === 0 && <p className="py-8 text-[15px] text-muted">{t('users.historyEmpty')}</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-left mt-2">
          <thead>
            <tr className="border-b border-paper-line text-[13px] uppercase tracking-wide text-muted">
              <th className="py-3 pr-4 font-medium">{t('fin.date')}</th>
              <th className="py-3 pr-4 font-medium">{t('fin.booth')}</th>
              <th className="py-3 pr-4 font-medium">{t('fin.paidAmount')}</th>
              <th className="py-3 pr-4 font-medium">{t('fin.method')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-line text-[15px]">
            {rows.map((r) => (
              <tr key={r.sessionId + r.at}>
                <td className={cell}>{when(r.at)}</td>
                <td className={cell}>{booths.get(r.boothId) ?? r.boothId}</td>
                <td className={`${cell} tabular-nums`}>{rupiah(r.amount)}</td>
                <td className={cell}>{method(r.method)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
