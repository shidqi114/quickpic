'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Maximize, Pause, Play } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { GuestLogo } from '@/components/ui/guest';
import { hasPhotos } from '@/lib/booth/sessionAssets';
import { getSharing } from '@/lib/booth/sharingRepo';
import { smallPicture } from '@/lib/dashboard/gallery';
import { watchSessions } from '@/lib/dashboard/records';
import { useEvery, useLoad, useWatch } from '@/lib/dashboard/useLoad';
import { timeNow } from '@/lib/clock';
import { useDashT } from '@/lib/dashStrings';
import { startOfDay } from '@/lib/day';
import { dashboardHref } from '@/lib/routes';
import type { AnySession } from '@/lib/sessionRecord';
import { DEFAULT_LOOK, lookVars } from '@/lib/sharing';

const DAY = 24 * 60 * 60_000;
const PER_PHOTO = 4_500;
/** Photos on each side of the one in the middle. */
const SIDE = 3;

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
  const [now, setNow] = useState(timeNow);
  const since = startOfDay(now - DAY);
  const sessions = useWatch<AnySession[]>(useCallback((onData, onError) => watchSessions(ownerId, since, onData, onError), [ownerId, since]));
  const sharing = useLoad(useCallback(() => getSharing(ownerId), [ownerId]));
  const look = sharing.data;
  // Nobody stands beside this screen: it tries again by itself.
  useEvery(60_000, () => {
    setNow(timeNow());
    if (sessions.error) sessions.reload();
    if (sharing.error) sharing.reload();
  });
  useStayAwake();

  const photos = useMemo(() => (sessions.data ?? []).filter(hasPhotos).filter((s) => s.consent?.granted && s.compositeUrl && s.createdAt >= now - DAY), [sessions.data, now]);
  /** Counts on past the last photo, so each lap brings them in from the right again. */
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [full, setFull] = useState(false);

  // A photo that just came in is shown right away.
  const newest = photos[0]?.id;
  const [first, setFirst] = useState(newest);
  if (newest !== first) {
    setFirst(newest);
    setStep(0);
  }

  useEffect(() => {
    if (!playing || photos.length < 2) return;
    const timer = setInterval(() => setStep((n) => n + 1), PER_PHOTO);
    return () => clearInterval(timer);
  }, [playing, photos.length, first]);

  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const side = Math.min(SIDE, Math.floor((photos.length - 1) / 2));
  const shown = photos.length === 0 ? [] : Array.from({ length: 2 * side + 1 }, (_, i) => step - side + i);
  const button = 'w-12 h-12 rounded-2xl bg-paper-line grid place-items-center cursor-pointer hover:bg-paper-control';

  return (
    <main className="relative h-dvh bg-paper text-ink font-display select-none overflow-hidden" style={lookVars(look ?? DEFAULT_LOOK)}>
      {shown.map((place) => {
        const photo = photos[((place % photos.length) + photos.length) % photos.length];
        const at = place - step;
        return (
          <div
            key={`${place}-${photo.id}`}
            className="absolute inset-0 grid place-items-center transition-[translate,scale,rotate,opacity] duration-1000 ease-[cubic-bezier(0.3,1.2,0.5,1)] starting:opacity-0"
            style={{ translate: `${at * 25}vw 0`, scale: at === 0 ? 1 : 0.62, rotate: `${at === 0 ? -1.5 : at * 3 + (place % 2 ? 2 : -2)}deg`, zIndex: SIDE - Math.abs(at) }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={smallPicture(photo.compositeUrl, 1600)} alt="" className="h-[86dvh] max-w-[80vw] object-contain drop-shadow-[0_2vh_4vh_rgb(0_0_0/0.4)]" />
          </div>
        );
      })}

      {photos.length === 0 && (
        <div className="h-full p-10 grid place-items-center text-center">
          {sessions.data === undefined && !sessions.error ? (
            <Loader2 className="w-8 h-8 animate-spin" />
          ) : (
            <div className="grid gap-8 justify-items-center">
              <p className="poster text-[clamp(44px,7vw,120px)]">{t(sessions.error === 'denied' ? 'common.loadDenied' : sessions.error ? 'common.loadFailed' : 'live.none')}</p>
              {sessions.error && (
                <button type="button" onClick={sessions.reload} disabled={sessions.busy} className="h-12 px-5 rounded-2xl bg-paper-line text-[16px] font-medium cursor-pointer hover:bg-paper-control">
                  {t('common.retry')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {look?.logoUrl && <GuestLogo look={look} className="absolute z-10 left-10 bottom-10 h-[9dvh] max-w-[20vw] object-left" />}
      {!full && (
        <header className="absolute z-10 inset-x-0 top-0 p-6 flex items-center justify-between gap-4">
          <DashLink href={dashboardHref('/gallery')} className="h-12 px-5 rounded-2xl bg-paper-line text-[16px] font-medium inline-flex items-center gap-2 hover:bg-paper-control">
            <ArrowLeft className="w-4 h-4" /> {t('nav.gallery')}
          </DashLink>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPlaying(!playing)} aria-label={t(playing ? 'live.pause' : 'live.play')} className={button}>
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button type="button" onClick={() => void document.documentElement.requestFullscreen().catch(() => {})} aria-label={t('live.full')} className={button}>
              <Maximize className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}
    </main>
  );
}
