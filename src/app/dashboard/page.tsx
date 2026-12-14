'use client';

import React, { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { listBooths } from '@/lib/booth/repo';
import { getSessionsSince } from '@/lib/firebase';
import { startOfDay, todayStats, type TodayStats } from '@/lib/dashboard/stats';

const REFRESH_MS = 60_000;

export default function DashboardHome() {
  const { t } = useDashT();
  const [stats, setStats] = useState<TodayStats | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const now = Date.now();
      const [booths, sessions] = await Promise.all([listBooths(currentOwnerId()), getSessionsSince(startOfDay(now))]);
      if (live) setStats(todayStats(sessions, booths, now));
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
    </>
  );
}
