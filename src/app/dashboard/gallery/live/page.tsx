'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Maximize, Pause, Play } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { smallPicture } from '@/lib/dashboard/gallery';
import { watchSessions } from '@/lib/dashboard/records';
import { useEvery, useWatch } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { dashboardHref } from '@/lib/routes';
import type { SavedSession } from '@/lib/sessions';

const DAY = 24 * 60 * 60_000;
const PER_PHOTO = 4_500;

/** Keeps the screen from going to sleep. */
function useStayAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const hold = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, []);
}

/** For a screen at the venue: the last day's photos whose guests agreed to be shown. */
export default function VenueScreen() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const [now, setNow] = useState(() => Date.now());
  const since = startOfDay(now - DAY);
  const sessions = useWatch<SavedSession[]>(useCallback((onData, onError) => watchSessions(ownerId, since, onData, onError), [ownerId, since]));
  useEvery(60_000, () => setNow(Date.now()));
  useStayAwake();

  const photos = useMemo(() => (sessions.data ?? []).filter((s) => s.consent?.granted && s.compositeUrl && s.createdAt >= now - DAY), [sessions.data, now]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [full, setFull] = useState(false);

  // A photo that just came in is shown right away.
  const newest = photos[0]?.id;
  const [first, setFirst] = useState(newest);
  if (newest !== first) {
    setFirst(newest);
    setIndex(0);
  }

  useEffect(() => {
    if (!playing || photos.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % photos.length), PER_PHOTO);
    return () => clearInterval(timer);
  }, [playing, photos.length, first]);

  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const photo = photos[index % Math.max(1, photos.length)];
  const next = photos[(index + 1) % Math.max(1, photos.length)];
  const button = 'w-11 h-11 rounded border border-stage-muted/50 grid place-items-center cursor-pointer hover:bg-white/10';

  return (
    <main className="h-dvh bg-stage text-stage-ink font-display flex flex-col select-none overflow-hidden">
      {!full && (
        <header className="flex items-center justify-between gap-4 px-6 md:px-10 py-6">
          <DashLink href={dashboardHref('/gallery')} className="h-11 px-4 rounded border border-stage-muted/50 text-[16px] inline-flex items-center gap-2 hover:bg-white/10">
            <ArrowLeft className="w-4 h-4" /> {t('nav.gallery')}
          </DashLink>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPlaying(!playing)} aria-label={t(playing ? 'live.pause' : 'live.play')} className={button}>
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button type="button" onClick={() => void document.documentElement.requestFullscreen().catch(() => {})} aria-label={t('live.full')} className={button}>
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}
      <section className="flex-1 min-h-0 grid place-items-center p-6 md:p-10">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photo.id} src={smallPicture(photo.compositeUrl, 1600)} alt="" className="max-w-full max-h-full min-h-0 object-contain" />
        ) : sessions.data === undefined && !sessions.error ? (
          <Loader2 className="w-6 h-6 animate-spin text-stage-muted" />
        ) : (
          <p className="text-[clamp(28px,3vw,48px)] font-semibold tracking-[-0.02em]">{t(sessions.error ? 'common.loadFailed' : 'live.none')}</p>
        )}
        {/* Loads the next photo ahead of its turn. */}
        {next && next !== photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`next-${next.id}`} src={smallPicture(next.compositeUrl, 1600)} alt="" className="hidden" />
        )}
      </section>
    </main>
  );
}
