'use client';

import { useContext, useEffect, useState } from 'react';
import { Camera, Eye, EyeOff, FlipHorizontal2, RotateCcw } from 'lucide-react';
import { CameraViewfinder } from '@/components/CameraViewfinder';
import { behind, Countdown, OwnLook, PhotoGrid, Print, PushButton, Shout, TILE } from '@/components/ui/kiosk';
import type { WelcomeLanguage } from '@/types/photobooth';

const COPY = {
  en: {
    pose: (n: number, total: number) => `Pose ${n} of ${total}`,
    taken: (n: number) => (n === 1 ? '1 photo' : `${n} photos`),
    ready: 'Look at the camera',
    smile: 'Smile!',
    words: ['Nice!', 'Love it!', 'So cute!', 'Wow!', 'Perfect!'],
    check: 'Happy with these?',
    hint: 'Tap a photo to retake it.',
    retake: 'Retake',
    shoot: 'Take a photo',
    mirror: 'Mirror',
    match: 'Match your old photo',
    old: 'Your old photo',
    next: 'Next',
  },
  id: {
    pose: (n: number, total: number) => `Pose ${n} dari ${total}`,
    taken: (n: number) => `${n} foto`,
    ready: 'Lihat ke kamera',
    smile: 'Senyum!',
    words: ['Keren!', 'Mantap!', 'Gemas!', 'Wow!', 'Cakep!'],
    check: 'Sudah oke semua?',
    hint: 'Ketuk foto untuk mengulangnya.',
    retake: 'Ulangi',
    shoot: 'Ambil foto',
    mirror: 'Cermin',
    match: 'Samakan dengan foto lama',
    old: 'Foto lama Anda',
    next: 'Lanjut',
  },
} satisfies Record<WelcomeLanguage, unknown>;

/** How long a tapped photo offers its retake while the camera runs on. */
const OFFER_MS = 4000;

interface CameraSessionPanelProps {
  language: WelcomeLanguage;
  /** Seconds to the next photo, 0 while it is taken, null in between. */
  countdown: number | null;
  /** What the countdown starts from. */
  countFrom: number;
  /** The Canon is taking its photo: its live view stands still. */
  shutterFiring: boolean;
  /** True while photos are taken, also in between two. */
  shooting: boolean;
  /** Seconds until this screen goes on by itself, null when it doesn't. */
  reviewLeft: number | null;
  reviewSeconds: number;
  mirror: boolean;
  playAudio: boolean;
  cameraDeviceId?: string;
  useDslr: boolean;
  daemonUrl: string;
  /** One place for every photo of the session; null is still to be taken. */
  photos: (string | null)[];
  /** Shown over the camera's picture, so the guest can take the same pose. */
  oldPhoto: string | null;
  /** The guest takes as many as they like, one at a time. */
  unlimited: boolean;
  onToggleAudio: () => void;
  onToggleMirror: () => void;
  onShoot: () => void;
  onRetake: (index: number) => void;
  /** The guest is looking at a photo: don't go on by yourself. */
  onStay: () => void;
  onNext: () => void;
}

/** The camera, with every photo of the session beside it. Once all are taken, the photos get the whole screen. */
export function CameraSessionPanel(p: CameraSessionPanelProps) {
  const copy = COPY[p.language];
  const own = useContext(OwnLook);
  const [picked, setPicked] = useState<number | null>(null);
  const [ghost, setGhost] = useState(true);

  const next = p.photos.findIndex((photo) => !photo);
  const taken = p.photos.filter(Boolean).length;
  const done = !p.shooting && next === -1;
  // Without a fixed number, only the next place is shown.
  const places = p.unlimited && next !== -1 ? Math.max(next, p.photos.findLastIndex(Boolean)) + 1 : p.photos.length;
  const counting = p.countdown !== null && p.countdown > 0;

  useEffect(() => {
    if (picked === null || done) return;
    const id = setTimeout(() => setPicked(null), OFFER_MS);
    return () => clearTimeout(id);
  }, [picked, done]);

  const title = done ? copy.check : own.title || (p.unlimited ? (taken ? copy.taken(taken) : copy.ready) : copy.pose((next === -1 ? p.photos.length - 1 : next) + 1, p.photos.length));

  return (
    <section
      style={behind(own.background)}
      className={`absolute inset-0 p-8 grid gap-6 bg-stage bg-cover bg-center text-stage-ink ${
        done
          ? 'grid-rows-[auto_minmax(0,1fr)_auto]'
          : `landscape:gap-x-8 landscape:grid-rows-[auto_minmax(0,1fr)_auto] portrait:grid-rows-[auto_minmax(0,6fr)_minmax(0,7fr)_auto] ${
              places > 6 ? 'landscape:grid-cols-[minmax(0,1fr)_23rem]' : 'landscape:grid-cols-[minmax(0,1fr)_19rem]'
            }`
      }`}
    >
      <header className={`min-h-12 pr-32 flex flex-col justify-center gap-2 ${done ? '' : 'landscape:col-start-2'}`}>
        <h1 className={`poster ${done ? 'text-[3.25rem]' : 'text-[2.6rem]'}`}>{title}</h1>
        {(done || p.oldPhoto) && <p className="text-[1.4rem] text-stage-muted">{done ? copy.hint : copy.match}</p>}
      </header>

      {/* Stays loaded while the photos are checked: starting a camera again takes seconds. */}
      <div
        className={
          done
            ? 'absolute w-8 h-6 overflow-hidden opacity-0 pointer-events-none'
            : 'relative min-h-0 rounded-[2rem] overflow-hidden landscape:row-start-1 landscape:row-span-3 landscape:col-start-1 [--color-stage:#111] [--color-stage-ink:#fff] [--color-stage-muted:#a3a3a3]'
        }
      >
        <CameraViewfinder
          language={p.language}
          countdown={p.countdown === 0 ? 0 : null}
          shutterFiring={p.shutterFiring}
          isCapturing={p.shooting}
          filter="none"
          mirror={p.mirror}
          playAudio={p.playAudio}
          onToggleAudio={p.onToggleAudio}
          preferredDeviceId={p.cameraDeviceId}
          preferDslr={p.useDslr}
          daemonUrl={p.daemonUrl}
        />
        <button
          type="button"
          onClick={p.onToggleMirror}
          aria-label={copy.mirror}
          aria-pressed={p.mirror}
          title={copy.mirror}
          className="absolute top-[4.5rem] right-4 z-20 w-11 h-11 rounded bg-stage border border-stage-muted/50 text-white flex items-center justify-center cursor-pointer"
        >
          <FlipHorizontal2 className={`w-5 h-5 ${p.mirror ? '' : 'text-stage-muted'}`} />
        </button>

        {p.oldPhoto && (
          <>
            {/* As large as the camera's picture and of the same shape, so both lie on each other. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {ghost && <img src={p.oldPhoto} alt="" className="absolute inset-0 z-10 w-full h-full object-cover opacity-40 pointer-events-none" />}
            <button type="button" aria-pressed={ghost} aria-label={copy.old} onClick={() => setGhost(!ghost)} className="absolute z-20 left-6 bottom-6 w-48 aspect-[4/3] cursor-pointer active:scale-95 transition-transform">
              <Print src={p.oldPhoto}>
                <span className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-white text-ink grid place-items-center">{ghost ? <Eye className="w-6 h-6" /> : <EyeOff className="w-6 h-6" />}</span>
              </Print>
            </button>
          </>
        )}

        {/* On top, where the camera is, and clear of faces. */}
        <div className="absolute z-[45] top-6 inset-x-0 grid justify-items-center pointer-events-none text-white">
          {counting && (p.shutterFiring ? <Shout>{copy.smile}</Shout> : <Countdown left={p.countdown!} from={p.countFrom} />)}
          {p.shooting && p.countdown === null && taken > 0 && <Shout>{copy.words[(taken - 1) % copy.words.length]}</Shout>}
        </div>

        {!p.shooting && next !== -1 && (
          <button
            type="button"
            onClick={p.onShoot}
            aria-label={copy.shoot}
            title={copy.shoot}
            className="absolute z-20 bottom-6 left-1/2 -translate-x-1/2 w-36 h-36 rounded-full border-[0.45rem] border-white grid place-items-center cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-28 h-28 rounded-full bg-accent text-accent-ink grid place-items-center">
              <Camera className="w-14 h-14" />
            </span>
          </button>
        )}
      </div>

      <div className={`min-h-0 ${done ? '' : 'landscape:col-start-2'}`} onClick={() => setPicked(null)}>
        <PhotoGrid count={places + (done && p.oldPhoto ? 1 : 0)}>
          {done && p.oldPhoto && (
            <div aria-label={copy.old} role="img" className={`${TILE} cursor-default`}>
              <Print src={p.oldPhoto} index={5} />
            </div>
          )}
          {Array.from({ length: places }, (_, i) => {
            const photo = p.photos[i];
            if (!photo) {
              const now = i === next && p.shooting;
              return (
                <div key={i} className={`${TILE} cursor-default rounded-2xl poster text-[min(2.5rem,calc(var(--tile)/3))] grid place-items-center ${now ? 'bg-accent text-accent-ink' : 'bg-stage-2 text-stage-muted'}`}>
                  {i + 1}
                </div>
              );
            }
            return (
              <div
                key={i}
                className={`${TILE} animate-pop-in`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (done) p.onStay();
                  setPicked(picked === i ? null : i);
                }}
              >
                <Print src={photo} index={i}>
                  {picked === i && (
                    <span className="absolute inset-0 bg-black/55 grid place-items-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPicked(null);
                          p.onRetake(i);
                        }}
                        className="max-w-[92%] h-12 px-4 rounded-xl bg-white text-ink text-[1.25rem] font-semibold flex items-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-6 h-6 shrink-0" />
                        {copy.retake}
                      </button>
                    </span>
                  )}
                </Print>
              </div>
            );
          })}
        </PhotoGrid>
      </div>

      <footer className={`flex justify-end ${done ? '' : 'landscape:col-start-2'}`}>
        {!p.shooting && taken > 0 && (
          <PushButton tone="main" onClick={p.onNext} className={`relative overflow-hidden ${done ? 'min-w-[16rem]' : 'w-full'}`}>
            {p.reviewLeft !== null && <span className="absolute inset-y-0 left-0 bg-accent-press transition-[width] duration-1000 ease-linear" style={{ width: `${(1 - (p.reviewLeft - 1) / p.reviewSeconds) * 100}%` }} />}
            <span className="relative">{copy.next}</span>
          </PushButton>
        )}
      </footer>
    </section>
  );
}
