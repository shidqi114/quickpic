'use client';

import { useCallback, useMemo, useState } from 'react';
import { useDash } from '@/components/dashboard/DashContext';
import { DataTable, ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { Stat } from '@/components/dashboard/Finance';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { RangePicker } from '@/components/dashboard/RangePicker';
import { Ready, ui } from '@/components/dashboard/ui';
import type { BypassEntry } from '@/lib/booth/bypass';
import { rupiah } from '@/lib/booth/pricing';
import { listBooths } from '@/lib/dashboard/boothRepo';
import { summarizeBypass, type BypassTotals } from '@/lib/dashboard/bypassSummary';
import { rangeDays, type Range } from '@/lib/dashboard/finance';
import { listBypassLog } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { inDays, startOfDay } from '@/lib/day';
import { galleryHref } from '@/lib/routes';

type Entry = BypassEntry & { id: string };

export default function BypassPage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const [range, setRange] = useState<Range>({ range: '30d', from: '', to: '' });
  const [boothId, setBoothId] = useState('');
  const { from, to } = useMemo(() => rangeDays(range), [range]);
  const since = from ? startOfDay(from) : 0;

  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  const log = useLoad(useCallback(() => listBypassLog(ownerId, since), [ownerId, since]));

  const names = new Map(booths.data?.map((b) => [b.id, b.name]));
  const shown = (log.data ?? []).filter((e) => (!boothId || e.boothId === boothId) && inDays(e.at, from, to));
  const sum = summarizeBypass(shown);
  const who = (by: string | undefined) => by || t('bypass.pin');

  const entryColumns: Column<Entry>[] = [
    { header: t('bypass.time'), value: (e) => new Date(e.at) },
    { header: t('gallery.booth'), value: (e) => names.get(e.boothId) ?? t('gallery.unknownBooth'), width: 24 },
    {
      header: t('bypass.action'),
      value: (e) => t(e.kind === 'payment' ? 'bypass.payment' : 'bypass.reprint'),
      width: 24,
      show: (e) => (
        <>
          {t(e.kind === 'payment' ? 'bypass.payment' : 'bypass.reprint')}
          {e.sessionId && (
            <a href={galleryHref(e.sessionId)} target="_blank" rel="noreferrer" className="ml-2 text-accent">
              {t('bypass.session')}
            </a>
          )}
        </>
      ),
    },
    { header: t('bypass.amount'), value: (e) => e.amount, money: true },
    { header: t('bypass.by'), value: (e) => who(e.by), width: 20 },
  ];
  const userColumns: Column<BypassTotals['byUser'][number]>[] = [
    { header: t('bypass.by'), value: (u) => who(u.by) },
    { header: t('bypass.count'), value: (u) => u.count },
    { header: t('bypass.amount'), value: (u) => u.amount, money: true },
  ];

  return (
    <>
      <PageHeader title={t('nav.bypass')}>
        <ExcelButton file={`bypass-${[from, to].filter(Boolean).join('_') || 'all'}`} sheet={t('nav.bypass')} columns={entryColumns} rows={shown} />
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5 border-b border-paper-line">
        <RangePicker value={range} onChange={setRange} />
        <select value={boothId} onChange={(e) => setBoothId(e.target.value)} className={ui.tool} aria-label={t('gallery.booth')}>
          <option value="">{t('gallery.allBooths')}</option>
          {booths.data?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <Ready of={log}>
        {() =>
          shown.length === 0 ? (
            <p className={`mt-6 ${ui.note}`}>{t('bypass.none')}</p>
          ) : (
            <>
              <dl className="mt-6 flex flex-wrap gap-4 max-w-2xl">
                <Stat label={t('bypass.totalSessions')} value={sum.count} />
                <Stat label={t('bypass.totalAmount')} value={rupiah(sum.amount)} />
              </dl>
              <h2 className={`mt-8 ${ui.heading}`}>{t('bypass.byStaff')}</h2>
              <DataTable className="mt-2 max-w-xl" columns={userColumns} rows={sum.byUser} rowKey={(u) => u.by} />
              <DataTable className="mt-8" columns={entryColumns} rows={shown} rowKey={(e) => e.id} />
            </>
          )
        }
      </Ready>
    </>
  );
}
