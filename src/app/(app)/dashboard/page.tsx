'use client';

import { useCallback, useState } from 'react';
import { Wrench } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { DataTable, type Column } from '@/components/dashboard/DataTable';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Picture } from '@/components/dashboard/Picture';
import { Stats } from '@/components/dashboard/Stats';
import { TroubleshootDialog } from '@/components/dashboard/TroubleshootDialog';
import { LoadError, Part, Ready, ui } from '@/components/dashboard/ui';
import { boothProblems } from '@/lib/booth/health';
import { rupiah } from '@/lib/booth/pricing';
import { hasPhotos } from '@/lib/booth/sessionAssets';
import type { Transaction } from '@/lib/booth/transaction';
import { listBooths, type BoothRow } from '@/lib/dashboard/boothRepo';
import { totals } from '@/lib/dashboard/finance';
import { watchSessions, watchTransactions } from '@/lib/dashboard/records';
import { isOnline, locationStats, todayStats, type LocationStat } from '@/lib/dashboard/stats';
import { useEvery, useLoad, useWatch } from '@/lib/dashboard/useLoad';
import { timeNow } from '@/lib/clock';
import { useDashT } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { dashboardHref } from '@/lib/routes';
import type { AnySession } from '@/lib/sessionRecord';

const MINUTE = 60_000;

export default function DashboardHome() {
  const { t } = useDashT();
  const { ownerId, can } = useDash();
  const [now, setNow] = useState(timeNow);
  const midnight = startOfDay(now);
  const money = can('income');

  // People come back here all the time, so it opens with what it showed last.
  const mine = `home/${ownerId}/${midnight}`;
  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]), `${mine}/booths`);
  const sessions = useWatch<AnySession[]>(useCallback((onData, onError) => watchSessions(ownerId, midnight, onData, onError), [ownerId, midnight]), `${mine}/sessions`);
  const sales = useWatch<Transaction[]>(
    useCallback(
      (onData, onError) => {
        if (money) return watchTransactions(ownerId, midnight, onData, onError);
        onData([]);
        return () => {};
      },
      [ownerId, midnight, money]
    ),
    money ? `${mine}/sales` : undefined
  );
  useEvery(MINUTE, () => {
    setNow(timeNow());
    booths.reload();
  });

  return (
    <>
      <PageHeader title={t('nav.home')} />
      <Ready of={{ ...booths, busy: false }}>
        {(list) =>
          list.length === 0 ? (
            <div className="grid gap-4 justify-items-start">
              <p className={ui.note}>{t('photobox.none')}</p>
              {can('photobox') && (
                <DashLink href={dashboardHref('/photobox?add')} className={ui.primary}>
                  {t('home.first')}
                </DashLink>
              )}
            </div>
          ) : (
            <>
              <Today booths={list} sessions={sessions.data} income={money ? (sales.data ? rupiah(totals(sales.data).income) : '–') : null} now={now} />
              {(sessions.error || sales.error) && (
                <div className="mt-6">
                  <LoadError of={sessions.error ? sessions : sales} />
                </div>
              )}
              <Problems booths={list} now={now} onHelped={booths.reload} />
              {sessions.data && can('gallery') && <Recent sessions={sessions.data} booths={list} />}
              {sessions.data && <Places places={locationStats(sessions.data, list, now)} />}
            </>
          )
        }
      </Ready>
    </>
  );
}

function Today({ booths, sessions, income, now }: { booths: BoothRow[]; sessions: AnySession[] | undefined; income: string | null; now: number }) {
  const { t } = useDashT();
  const { can } = useDash();
  const stats = todayStats(sessions ?? [], booths, now);
  return (
    <Stats
      items={[
        { label: t('home.sessions'), value: sessions ? stats.sessions : '–', href: can('gallery') ? dashboardHref('/gallery') : undefined },
        { label: t('home.prints'), value: sessions ? stats.prints : '–' },
        ...(income === null ? [] : [{ label: t('home.income'), value: income, href: dashboardHref('/income') }]),
        { label: t('home.online'), value: stats.online, sub: t('home.of', { n: stats.booths }), href: can('photobox') ? dashboardHref('/photobox') : undefined },
      ]}
    />
  );
}

function Problems({ booths, now, onHelped }: { booths: BoothRow[]; now: number; onHelped: () => void }) {
  const { t } = useDashT();
  const { can } = useDash();
  const [helping, setHelping] = useState<BoothRow | null>(null);
  // What an offline photobox last said about itself may be long out of date.
  const inTrouble = booths.filter((b) => isOnline(b.lastSeenAt, now)).flatMap((booth) => {
    const problems = boothProblems(booth.health);
    return problems.length ? [{ booth, problems }] : [];
  });
  return (
    <>
      {inTrouble.length > 0 && (
        <Part title={t('home.attention')}>
          <ul className={`${ui.card} divide-y divide-paper-line`}>
            {inTrouble.map(({ booth, problems }) => (
              <li key={booth.id} className="px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[16px]">
                <div className="flex-1 min-w-52 grid sm:grid-cols-[minmax(0,16rem)_1fr] gap-x-6 gap-y-1">
                  {can('photobox') ? (
                    <DashLink href={dashboardHref(`/photobox/${booth.id}`)} className="font-medium truncate hover:underline underline-offset-4">
                      {booth.name}
                    </DashLink>
                  ) : (
                    <span className="font-medium truncate">{booth.name}</span>
                  )}
                  <div className="text-negative">
                    {problems.map((p) => (
                      <p key={p.key}>{t(p.key, 'n' in p ? { n: p.n } : undefined)}</p>
                    ))}
                  </div>
                </div>
                {can('photobox') && (
                  <button type="button" onClick={() => setHelping(booth)} aria-label={`${t('help.open')} ${booth.name}`} className={ui.ghost}>
                    <Wrench className="w-4 h-4" /> {t('help.open')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Part>
      )}
      {helping && (
        <TroubleshootDialog
          booth={helping}
          onClose={() => {
            setHelping(null);
            onHelped();
          }}
        />
      )}
    </>
  );
}

/** The newest strips, one row of them. */
function Recent({ sessions, booths }: { sessions: AnySession[]; booths: BoothRow[] }) {
  const { t, locale } = useDashT();
  const names = new Map(booths.map((b) => [b.id, b.name]));
  const shown = sessions.filter(hasPhotos).filter((s) => s.compositeUrl).slice(0, 8);
  if (!shown.length) return null;
  return (
    <Part title={t('home.recent')}>
      <ul className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-x-5">
        {shown.map((s, i) => (
          <li key={s.id} className="min-w-0 max-sm:nth-[n+4]:hidden max-lg:nth-[n+6]:hidden max-xl:nth-[n+7]:hidden">
            <DashLink href={dashboardHref(`/gallery?session=${s.id}`)} className="group grid gap-3">
              <span className="h-48 grid grid-rows-1 grid-cols-1 place-items-center">
                <Picture
                  url={s.compositeUrl}
                  className={`max-w-full max-h-full min-h-0 shadow-[0_6px_18px_rgb(0_0_0/0.22)] transition-[rotate] group-hover:rotate-0 ${i % 2 ? 'rotate-2' : '-rotate-2'}`}
                />
              </span>
              <span className="text-[14px] text-center min-w-0">
                <span className="block font-medium tabular-nums">{new Date(s.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="block text-muted truncate">{names.get(s.boothId ?? '') ?? s.boothName ?? t('gallery.unknownBooth')}</span>
              </span>
            </DashLink>
          </li>
        ))}
      </ul>
    </Part>
  );
}

function Places({ places }: { places: LocationStat[] }) {
  const { t } = useDashT();
  if (!places.length) return null;
  const columns: Column<LocationStat>[] = [
    { header: t('fin.location'), value: (p) => p.location || t('home.noLocation') },
    { header: t('fin.sessions'), value: (p) => p.sessions },
    { header: t('fin.prints'), value: (p) => p.prints },
    { header: t('photobox.online'), value: (p) => p.online, show: (p) => `${p.online}/${p.booths}` },
  ];
  return (
    <Part title={t('home.byLocation')}>
      <DataTable columns={columns} rows={places} rowKey={(p) => p.location} />
    </Part>
  );
}
