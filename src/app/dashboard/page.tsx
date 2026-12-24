'use client';

import { useCallback, useMemo, useState } from 'react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { LoadError, Ready, ui } from '@/components/dashboard/ui';
import { listFrames } from '@/lib/booth/frameRepo';
import { boothProblems } from '@/lib/booth/health';
import { rupiah } from '@/lib/booth/pricing';
import type { Transaction } from '@/lib/booth/transaction';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { listBooths, type BoothRow } from '@/lib/dashboard/boothRepo';
import { totals } from '@/lib/dashboard/finance';
import { watchSessions, watchTransactions } from '@/lib/dashboard/records';
import { isOnline, locationStats, todayStats } from '@/lib/dashboard/stats';
import { useEvery, useLoad, useWatch } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { dashboardHref } from '@/lib/routes';
import type { SavedSession } from '@/lib/sessions';

const MINUTE = 60_000;
const RECENT = 8;

export default function DashboardHome() {
  const { t } = useDashT();
  const { ownerId, can } = useDash();
  const [now, setNow] = useState(() => Date.now());
  const midnight = startOfDay(now);
  const money = can('income');

  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  const sessions = useWatch<SavedSession[]>(useCallback((onData, onError) => watchSessions(ownerId, midnight, onData, onError), [ownerId, midnight]));
  const sales = useWatch<Transaction[]>(
    useCallback(
      (onData, onError) => {
        if (money) return watchTransactions(ownerId, midnight, onData, onError);
        onData([]);
        return () => {};
      },
      [ownerId, midnight, money]
    )
  );
  useEvery(MINUTE, () => {
    setNow(Date.now());
    booths.reload();
  });

  return (
    <>
      <PageHeader title={t('nav.home')} />
      <Ready of={{ ...booths, busy: false }}>
        {(list) =>
          list.length === 0 ? (
            <div className="mt-6 grid gap-4 justify-items-start">
              <p className={ui.note}>{t('photobox.none')}</p>
              {can('photobox') && (
                <DashLink href={dashboardHref('/photobox')} className={ui.primary}>
                  {t('home.first')}
                </DashLink>
              )}
            </div>
          ) : (
            <>
              <Today booths={list} sessions={sessions.data} income={money ? (sales.data ? rupiah(totals(sales.data).income) : '–') : null} now={now} />
              {sessions.error && <LoadError of={sessions} />}
              {sessions.data && <Recent sessions={sessions.data} booths={list} />}
            </>
          )
        }
      </Ready>
    </>
  );
}

function Tile({ label, value, sub, href }: { label: string; value: string | number; sub?: string; href?: string }) {
  const look = 'rounded border border-paper-line px-4 sm:px-5 py-5 grid gap-2 content-between min-w-0';
  const body = (
    <>
      <p className="text-[15px] text-muted">{label}</p>
      <p className="text-[clamp(24px,3vw,40px)] leading-none font-semibold tracking-[-0.02em] whitespace-nowrap">
        {value}
        {sub && <span className="ml-2 text-[16px] font-normal text-muted">{sub}</span>}
      </p>
    </>
  );
  return href === undefined ? (
    <div className={look}>{body}</div>
  ) : (
    <DashLink href={dashboardHref(href)} className={`${look} hover:bg-paper-surface`}>
      {body}
    </DashLink>
  );
}

function Today({ booths, sessions, income, now }: { booths: BoothRow[]; sessions: SavedSession[] | undefined; income: string | null; now: number }) {
  const { t } = useDashT();
  const { can } = useDash();
  const stats = todayStats(sessions ?? [], booths, now);
  const places = sessions ? locationStats(sessions, booths, now) : [];
  // What an offline photobox last said about itself may be long out of date.
  const problems = booths.filter((b) => isOnline(b.lastSeenAt, now)).flatMap((b) => boothProblems(b.health).map((p) => ({ booth: b, text: t(p.key, 'n' in p ? { n: p.n } : undefined) })));
  return (
    <>
      <div className={`mt-6 grid gap-4 grid-cols-2 ${income === null ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        <Tile label={t('home.sessions')} value={sessions ? stats.sessions : '–'} href={can('gallery') ? '/gallery' : undefined} />
        <Tile label={t('home.prints')} value={sessions ? stats.prints : '–'} />
        {income !== null && <Tile label={t('home.income')} value={income} href="/income" />}
        <Tile label={t('home.online')} value={stats.online} sub={t('home.of', { n: stats.booths })} href={can('photobox') ? '/photobox' : undefined} />
      </div>

      {problems.length > 0 && (
        <section className="mt-10 grid gap-3">
          <h2 className={ui.heading}>{t('home.attention')}</h2>
          <ul className="divide-y divide-paper-line border-y border-paper-line">
            {problems.map(({ booth, text }) => (
              <li key={`${booth.id}${text}`} className="py-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-[16px]">
                {can('photobox') ? (
                  <DashLink href={dashboardHref(`/photobox/${booth.id}`)} className="flex-1 min-w-[140px] font-medium hover:underline underline-offset-4">
                    {booth.name}
                  </DashLink>
                ) : (
                  <span className="flex-1 min-w-[140px] font-medium">{booth.name}</span>
                )}
                <span className="text-negative">{text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {places.length > 0 && (
        <section className="mt-10 grid gap-3">
          <h2 className={ui.heading}>{t('home.byLocation')}</h2>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
            {places.map((p) => (
              <div key={p.location} className="rounded border border-paper-line px-5 py-4 grid gap-2">
                <p className="text-[16px] font-medium truncate">{p.location || t('home.noLocation')}</p>
                <p className="text-[15px] text-muted">
                  {t('fin.sessions')} {p.sessions} · {t('fin.prints')} {p.prints} · {t('photobox.online')} {p.online}/{p.booths}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Recent({ sessions, booths }: { sessions: SavedSession[]; booths: BoothRow[] }) {
  const { t, locale } = useDashT();
  const { ownerId, can } = useDash();
  // The names only decorate this list, so it does without them when they can't be read.
  const frames = useLoad(useCallback(() => listFrames(ownerId).catch(() => []), [ownerId]));
  const frameName = useMemo(() => new Map<string, string>([...FRAME_TEMPLATES, ...(frames.data ?? [])].map((f) => [f.id, f.name])), [frames.data]);
  const boothName = new Map(booths.map((b) => [b.id, b.name]));
  return (
    <section className="mt-10 grid gap-3">
      <h2 className={ui.heading}>{t('home.recent')}</h2>
      {sessions.length === 0 ? (
        <p className={ui.note}>{t('home.none')}</p>
      ) : (
        <ul className="divide-y divide-paper-line border-y border-paper-line">
          {sessions.slice(0, RECENT).map((s) => {
            const row = (
              <>
                <span className="tabular-nums text-muted w-14">{new Date(s.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="flex-1 min-w-[140px]">{boothName.get(s.boothId ?? '') ?? s.boothName ?? t('gallery.unknownBooth')}</span>
                <span className="text-muted">{frameName.get(s.selectedTemplateId ?? s.themeId ?? '')}</span>
              </>
            );
            const look = 'py-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-[16px]';
            return (
              <li key={s.id}>
                {can('gallery') ? (
                  <DashLink href={dashboardHref(`/gallery?session=${s.id}`)} className={`${look} hover:bg-paper-surface`}>
                    {row}
                  </DashLink>
                ) : (
                  <div className={look}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
