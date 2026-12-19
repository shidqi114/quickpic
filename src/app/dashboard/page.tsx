'use client';

import React, { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { listBooths } from '@/lib/booth/repo';
import { getSessionsSince } from '@/lib/firebase';
import { outletStats, recentSessions, startOfDay, todayStats, type OutletStats, type TodayStats } from '@/lib/dashboard/stats';
import { type ExtendedPhotoSession } from '@/lib/firebase';
import { boothLocations, locationByBooth } from '@/lib/booth/templates';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { listFrames } from '@/lib/booth/frameRepo';

const REFRESH_MS = 60_000;

export default function DashboardHome() {
  const { t } = useDashT();
  const [stats, setStats] = useState<TodayStats | null>(null);
  const [byOutlet, setByOutlet] = useState<Array<OutletStats & { name: string }>>([]);
  const [recent, setRecent] = useState<Array<ExtendedPhotoSession & { boothName: string; frameName: string }>>([]);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const now = Date.now();
      const owner = currentOwnerId();
      const [booths, sessions, frames] = await Promise.all([
        listBooths(owner),
        getSessionsSince(startOfDay(now), owner),
        listFrames(owner).catch(() => []),
      ]);
      if (!live) return;
      setStats(todayStats(sessions, booths, now));
      const loc = locationByBooth(booths);
      const places = boothLocations(booths);
      // Booths with no location get their own card, but only when other booths have one.
      if (places.length && booths.some((b) => !loc.get(b.id))) places.push('');
      const placed = booths.map((b) => ({ ...b, outletId: loc.get(b.id) ?? '' }));
      setByOutlet(outletStats(sessions, placed, places, now).map((s) => ({ ...s, name: s.outletId })));
      const names = new Map<string, string>([...FRAME_TEMPLATES, ...frames].map((f) => [f.id, f.name]));
      const boothName = new Map(booths.map((b) => [b.id, b.name]));
      setRecent(
        recentSessions(sessions as ExtendedPhotoSession[], booths.map((b) => b.id)).map((s) => ({
          ...s,
          boothName: boothName.get(s.boothId ?? '') ?? '',
          frameName: names.get(s.selectedTemplateId ?? s.themeId ?? '') ?? '',
        }))
      );
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);

  const tiles: Array<{ label: string; value: number | undefined; sub?: string }> = [
    { label: t('home.sessions'), value: stats?.sessions },
    { label: t('home.prints'), value: stats?.prints },
    { label: t('home.online'), value: stats?.online, sub: stats ? t('home.of', { n: stats.booths }) : undefined },
  ];

  return (
    <>
      <PageHeader title={t('nav.home')} />
      <div className="mt-6 grid gap-4 grid-cols-1 sm:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded border border-paper-line px-5 py-5 grid gap-2">
            <p className="text-[15px] text-muted">{tile.label}</p>
            <p className="text-[44px] leading-none font-semibold tracking-[-0.02em] tabular-nums">
              {tile.value ?? '–'}
              {tile.sub && <span className="ml-2 text-[18px] font-normal text-muted">{tile.sub}</span>}
            </p>
          </div>
        ))}
      </div>

      {byOutlet.length > 0 && (
        <section className="mt-10 grid gap-3">
          <h2 className="text-[18px] font-semibold">{t('home.byLocation')}</h2>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
            {byOutlet.map((o) => (
              <div key={o.outletId} className="rounded border border-paper-line px-5 py-4 grid gap-2">
                <p className="text-[16px] font-medium truncate">{o.name || t('home.noLocation')}</p>
                <p className="text-[15px] text-muted tabular-nums">
                  {t('home.sessions')} {o.sessions} · {t('home.prints')} {o.prints} · {t('home.online')} {o.online}/{o.booths}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-10 grid gap-3">
          <h2 className="text-[18px] font-semibold">{t('home.recent')}</h2>
          <ul className="divide-y divide-paper-line border-y border-paper-line">
            {recent.map((s) => (
              <li key={s.id} className="py-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-[15px]">
                <span className="tabular-nums text-muted w-14">{new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="flex-1 min-w-[140px]">{s.boothName}</span>
                <span className="text-muted">{s.frameName}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
