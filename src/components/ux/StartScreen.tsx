'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rupiah, startPrice } from '@/lib/booth/pricing';
import type { BoothConfig } from '@/lib/booth/settings';
import { welcomeStyleOf, type WelcomeStyle } from '@/lib/booth/welcomeStyles';
import { EmptyWindow } from '@/components/ui/FramePreview';
import { Fit } from '@/components/ui/kiosk';
import { LiveBackdrop } from '@/components/ui/LiveBackdrop';
import type { WelcomeLanguage } from '@/types/photobooth';

const IDLE_AD_MS = 45_000;

const COPY: Record<WelcomeLanguage, { start: string; free: string; from: string; collect: string; other: string }> = {
  en: { start: 'Start', free: 'Free', from: 'From', collect: 'Collect a print', other: 'Bahasa Indonesia' },
  id: { start: 'Mulai', free: 'Gratis', from: 'Mulai dari', collect: 'Ambil cetakan', other: 'English' },
};

export interface StartScreenProps {
  title: string;
  subtitle?: string;
  logoUrl?: string;
  startLabel?: string;
  backgroundUrl?: string;
  /** Left out where a User types it. */
  price?: ReturnType<typeof startPrice>;
  daemonUrl: string;
  preferDslr: boolean;
  cameraDeviceId?: string;
  mirror: boolean;
  language: WelcomeLanguage;
  onLanguageChange: (l: WelcomeLanguage) => void;
  onStart: () => void;
  styleId?: string;
  liveCamera?: boolean;
  hideLogo?: boolean;
  hideStart?: boolean;
  /** Replaces the start button with a picture. */
  startImageUrl?: string;
  /** Full-screen picture shown after a quiet spell; a tap brings the start screen back. */
  idleAdUrl?: string;
  /** Top-left corner slot (staff access) */
  corner?: React.ReactNode;
  /** Given while a failed print waits that a guest can collect here. */
  onCollect?: () => void;
}

/** What an Owner chose for the start screen. */
export const startLook = (config: BoothConfig, packages: Parameters<typeof startPrice>[1]) => ({
  title: config.eventTitle || 'QuickPic',
  subtitle: config.eventSubtitle,
  logoUrl: config.logoUrl || undefined,
  startLabel: config.startLabel || undefined,
  backgroundUrl: config.backgroundUrl || undefined,
  price: startPrice(config, packages),
  styleId: config.welcomeStyle,
  liveCamera: config.welcomeLiveCamera,
  hideLogo: config.hideLogo,
  hideStart: config.hideStartButton,
  startImageUrl: config.startImageUrl || undefined,
  idleAdUrl: config.idleAdUrl || undefined,
});

/** The booth's start screen. A tap anywhere starts. */
export function StartScreen(p: StartScreenProps) {
  const style = welcomeStyleOf(p.styleId);
  const [adOn, setAdOn] = useState(false);
  useEffect(() => {
    if (!p.idleAdUrl) return;
    let timer = setTimeout(() => setAdOn(true), IDLE_AD_MS);
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setAdOn(true), IDLE_AD_MS);
    };
    window.addEventListener('pointerdown', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', wake);
    };
  }, [p.idleAdUrl]);

  return (
    <div onClick={p.onStart} lang={p.language} className="absolute inset-0 overflow-hidden cursor-pointer">
      {style.strip ? <StripStart {...p} /> : <PictureStart {...p} style={style} />}

      {p.corner && (
        <div className="absolute top-0 left-0 z-20" onClick={(e) => e.stopPropagation()}>
          {p.corner}
        </div>
      )}

      {p.idleAdUrl && adOn && (
        <div
          className="absolute inset-0 z-30 bg-black"
          onClick={(e) => {
            e.stopPropagation();
            setAdOn(false);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.idleAdUrl} alt="" className="w-full h-full object-cover" />
        </div>
      )}
    </div>
  );
}

/** The price as a sticker beside the start button. */
function PriceTag({ price, language, className }: StartScreenProps & { className: string }) {
  if (!price) return null;
  const copy = COPY[language];
  return (
    <span className={`shrink-0 poster text-[2.3rem] px-4 py-2.5 -rotate-6 whitespace-nowrap tabular-nums ${className}`}>
      {price.from && <span className="block text-[1.4rem]">{copy.from}</span>}
      {price.amount ? rupiah(price.amount) : copy.free}
    </span>
  );
}

/** Beside the start: another language, and a print that failed earlier. */
function MoreButtons({ language, onLanguageChange, onCollect, className = '' }: StartScreenProps & { className?: string }) {
  const button = `h-12 px-5 rounded-full border-[0.12rem] border-current text-[1.25rem] font-semibold cursor-pointer ${className}`;
  return (
    <div className="absolute z-20 bottom-8 right-8 flex gap-4" onClick={(e) => e.stopPropagation()}>
      {onCollect && (
        <button type="button" onClick={onCollect} className={button}>
          {COPY[language].collect}
        </button>
      )}
      <button type="button" onClick={() => onLanguageChange(language === 'en' ? 'id' : 'en')} className={button}>
        {COPY[language].other}
      </button>
    </div>
  );
}

function StartPicture({ startImageUrl, startLabel, language, className = '' }: StartScreenProps & { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={startImageUrl} alt={startLabel || COPY[language].start} className={`max-h-[9rem] max-w-[24rem] object-contain ${className}`} />
  );
}

/** Milliseconds between two shots. A strip takes six of them: it comes in, fills in four, and hangs for a moment. */
const BEAT = 1700;
const BEATS = 6;
const WINDOWS = 4;

const livePicture = (box: HTMLElement | null) => {
  const el = box?.querySelector<HTMLVideoElement | HTMLImageElement>('video:not(.hidden), img');
  const [width, height] = el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight] : [el?.naturalWidth ?? 0, el?.naturalHeight ?? 0];
  return el && width ? { el, width, height } : null;
};

/** What the camera sees at the moment this appears, or a face when there is no camera. */
function Still({ camera, index, mirror }: { camera: React.RefObject<HTMLDivElement | null>; index: number; mirror: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [face, setFace] = useState(false);
  useLayoutEffect(() => {
    const picture = livePicture(camera.current);
    const ctx = canvas.current?.getContext('2d');
    if (!picture || !ctx) return setFace(true);
    const { width: w, height: h } = ctx.canvas;
    const scale = Math.max(w / picture.width, h / picture.height);
    ctx.setTransform(mirror ? -scale : scale, 0, 0, scale, w / 2, h / 2);
    ctx.drawImage(picture.el, -picture.width / 2, -picture.height / 2);
  }, [camera, mirror]);
  return face ? <EmptyWindow index={index} /> : <canvas ref={canvas} width={480} height={360} className="w-full h-full" />;
}

/** The camera's picture as a big print. It flashes, and each shot lands on a strip: what the booth does, with whoever stands in front of it. */
function StripStart(p: StartScreenProps) {
  const copy = COPY[p.language];
  const camera = useRef<HTMLDivElement>(null);
  const [beat, setBeat] = useState(0);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      setLive(Boolean(livePicture(camera.current)));
      setBeat((b) => b + 1);
    }, BEAT);
    return () => clearInterval(id);
  }, []);
  const taken = beat % BEATS;
  const label = p.startLabel || copy.start;

  return (
    <div className="pop absolute inset-0 bg-stage text-stage-ink">
      {p.backgroundUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.backgroundUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-stage/55" />
        </>
      )}

      <div className="absolute landscape:left-[4.5%] landscape:top-1/2 landscape:-translate-y-1/2 landscape:w-[min(36rem,41vw)] portrait:left-[2.5rem] portrait:top-[5.5rem] portrait:w-[35rem]">
        <div className="relative p-[1.1rem] pb-[4.2rem] bg-white shadow-[0_1.2rem_3rem_rgb(0_0_0/0.35)] -rotate-3">
          <div ref={camera} className="relative aspect-[4/3] overflow-hidden bg-black">
            {p.liveCamera !== false && <LiveBackdrop daemonUrl={p.daemonUrl} preferDslr={p.preferDslr} cameraDeviceId={p.cameraDeviceId} mirror={p.mirror} />}
            {!live && (
              <div className="absolute inset-0">
                <EmptyWindow index={Math.floor(beat / 2)} />
              </div>
            )}
            {taken > 0 && taken <= WINDOWS && <div key={beat} className="absolute inset-0 bg-white animate-flash pointer-events-none" />}
          </div>
        </div>
        <div className="absolute right-[-7.5rem] portrait:right-[-3rem] top-[-1.5rem] w-[11.5rem] rotate-6">
          <div key={Math.floor(beat / BEATS)} className="grid gap-[0.7rem] p-[0.7rem] pb-[2.6rem] bg-[#111] shadow-[0_1rem_2.5rem_rgb(0_0_0/0.4)] animate-strip" style={{ animationDuration: `${BEAT * BEATS}ms` }}>
            {Array.from({ length: WINDOWS }, (_, i) => (
              <div key={i} className="aspect-[4/3] overflow-hidden bg-white/15">
                {taken > i && <Still camera={camera} index={i} mirror={p.mirror} />}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute flex flex-col landscape:right-[4.5%] landscape:top-[3rem] landscape:bottom-[6rem] landscape:w-[min(27rem,35vw)] landscape:justify-center landscape:gap-8 portrait:inset-x-[2.5rem] portrait:top-[43rem] portrait:bottom-[6.5rem] portrait:justify-between portrait:gap-4">
        <div className="min-h-0 flex flex-col gap-4 landscape:max-h-[24rem] portrait:flex-1">
          {p.logoUrl && !p.hideLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logoUrl} alt="" className="max-h-[6rem] max-w-[18rem] object-contain object-left shrink-0" />
          )}
          <Fit max={14} className="landscape:h-[15rem] landscape:content-end portrait:flex-1 portrait:content-center">
            {p.title}
          </Fit>
          {p.subtitle && <p className="shrink-0 text-[1.75rem] leading-[1.2] font-medium line-clamp-2">{p.subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-5 shrink-0">
          {!p.hideStart &&
            (p.startImageUrl ? (
              <button type="button" className="cursor-pointer">
                <StartPicture {...p} />
              </button>
            ) : label.length <= 7 ? (
              <button type="button" className="relative shrink-0 w-[12.5rem] h-[12.5rem] rounded-full cursor-pointer active:scale-95 transition-transform">
                <span className="absolute inset-0 rounded-full bg-accent animate-beacon" />
                <span className="absolute inset-0 rounded-full border-[0.45rem] border-accent" />
                <span className="absolute inset-[1rem] rounded-full bg-accent text-accent-ink poster text-[3.4rem] grid place-items-center">{label}</span>
              </button>
            ) : (
              <button type="button" className="push px-10 py-6 bg-accent text-accent-ink [--edge:var(--color-accent-press)] poster text-[3rem] text-left">
                {label}
              </button>
            ))}
          <PriceTag {...p} className="bg-stage-ink text-stage" />
        </div>
      </div>
      <MoreButtons {...p} />
    </div>
  );
}

/** The camera's picture over the whole screen, with the text on top of it. */
function PictureStart({ style, ...p }: StartScreenProps & { style: WelcomeStyle }) {
  const copy = COPY[p.language];
  const left = style.align === 'left';
  const button = {
    outline: 'rounded-2xl border-[0.2rem] border-white',
    pill: 'rounded-full bg-accent text-accent-ink',
    solid: 'push bg-accent text-accent-ink [--edge:var(--color-accent-press)]',
  }[style.button];
  return (
    <div className="absolute inset-0 bg-black text-white">
      {p.liveCamera !== false ? (
        <LiveBackdrop daemonUrl={p.daemonUrl} preferDslr={p.preferDslr} cameraDeviceId={p.cameraDeviceId} mirror={p.mirror} fallbackImageUrl={p.backgroundUrl} />
      ) : (
        p.backgroundUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.backgroundUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
        )
      )}
      {style.scrim === 'gradient' && <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />}
      {style.scrim === 'light' && <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />}

      <div className={`relative h-full flex flex-col p-10 ${left ? 'items-start text-left' : 'items-center text-center'} ${style.place === 'middle' ? 'justify-center' : 'justify-end'}`}>
        <div className={`flex flex-col gap-5 max-w-full ${left ? 'items-start' : 'items-center'} ${style.scrim === 'panel' ? 'bg-black/60 rounded-3xl px-14 py-12' : ''}`}>
          {p.logoUrl && !p.hideLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logoUrl} alt="" className="max-h-[6.5rem] max-w-[20rem] object-contain" />
          )}
          <h1 className={`poster text-[clamp(4rem,9vw,7.5rem)] max-w-[14ch] [overflow-wrap:anywhere] [text-shadow:0_0.1rem_1.2rem_rgb(0_0_0/0.45)] ${style.caps ? 'uppercase' : ''}`}>{p.title}</h1>
          {p.subtitle && <p className="text-[1.75rem] leading-[1.2] font-medium max-w-[32ch] [text-shadow:0_0.05rem_0.7rem_rgb(0_0_0/0.6)]">{p.subtitle}</p>}
          <div className="flex items-center gap-6 pt-2">
            {!p.hideStart && (
              <button type="button" className={p.startImageUrl ? 'cursor-pointer' : `h-[5.5rem] min-w-[16rem] px-12 poster text-[2.75rem] cursor-pointer active:scale-95 transition-transform ${button}`}>
                {p.startImageUrl ? <StartPicture {...p} /> : p.startLabel || copy.start}
              </button>
            )}
            <PriceTag {...p} className="bg-white text-ink text-left" />
          </div>
        </div>
      </div>
      <MoreButtons {...p} className="bg-black/30" />
    </div>
  );
}
