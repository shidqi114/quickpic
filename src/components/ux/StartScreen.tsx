'use client';

import React, { useEffect, useState } from 'react';
import { rupiah } from '@/lib/booth/pricing';
import { welcomeStyleOf } from '@/lib/booth/welcomeStyles';
import { LiveBackdrop } from '@/components/ui/LiveBackdrop';
import type { WelcomeLanguage } from '@/types/photobooth';

const IDLE_AD_MS = 45_000;

const COPY: Record<WelcomeLanguage, { start: string; free: string; from: (p: string) => string; other: string }> = {
  en: { start: 'Start', free: 'Free', from: (p) => `From ${p}`, other: 'Bahasa Indonesia' },
  id: { start: 'Mulai', free: 'Gratis', from: (p) => `Mulai ${p}`, other: 'English' },
};

export interface StartScreenProps {
  title: string;
  subtitle?: string;
  logoUrl?: string;
  startLabel?: string;
  backgroundUrl?: string;
  /** Shown under the button. 0 is free; left out where a User types the price. */
  price?: number;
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
}

/** Booth start screen: live camera picture full-screen, event text on top. Tap anywhere starts. */
export function StartScreen(p: StartScreenProps) {
  const copy = COPY[p.language];
  const st = welcomeStyleOf(p.styleId);
  const live = p.liveCamera !== false;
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
  const left = st.align === 'left';
  const btnClass =
    st.button === 'outline'
      ? 'border-2 border-white text-white hover:bg-white/10 rounded'
      : st.button === 'pill'
        ? 'bg-accent hover:bg-accent-press text-white rounded-full'
        : 'bg-accent hover:bg-accent-press text-white rounded';
  return (
    <div
      onClick={p.onStart}
      lang={p.language}
      className="relative w-full h-screen overflow-hidden bg-black text-white font-display select-none cursor-pointer"
    >
      {live ? (
        <LiveBackdrop
          daemonUrl={p.daemonUrl}
          preferDslr={p.preferDslr}
          cameraDeviceId={p.cameraDeviceId}
          mirror={p.mirror}
          fallbackImageUrl={p.backgroundUrl}
        />
      ) : (
        p.backgroundUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.backgroundUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
        )
      )}
      {st.scrim === 'gradient' && <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/40 pointer-events-none" />}
      {st.scrim === 'light' && <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent pointer-events-none" />}
      {st.scrim === 'panel' && <div className="absolute inset-0 bg-black/35 pointer-events-none" />}

      {p.corner && (
        <div className="absolute top-0 left-0 z-20" onClick={(e) => e.stopPropagation()}>
          {p.corner}
        </div>
      )}

      <div
        className={`relative z-10 h-full flex flex-col px-6 gap-6 ${left ? 'items-start text-left sm:px-[6vw]' : 'items-center text-center'} ${
          st.place === 'middle' ? 'justify-center' : 'justify-end pb-[9vh]'
        }`}
      >
        <div className={`flex flex-col gap-6 ${left ? 'items-start' : 'items-center'} ${st.scrim === 'panel' ? 'bg-black/55 rounded px-[4vw] py-[5vh]' : ''}`}>
        {p.logoUrl && !p.hideLogo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logoUrl} alt="" className="max-h-[14vh] max-w-[40vw] object-contain mb-2" />
        )}
        <h1 className={`text-[clamp(48px,6.5vw,140px)] leading-[0.92] font-semibold tracking-[-0.04em] max-w-[18ch] break-words [text-shadow:0_2px_24px_rgb(0_0_0/0.4)] ${st.caps ? 'uppercase' : ''}`}>
          {p.title}
        </h1>
        {p.subtitle && (
          <p className="text-[clamp(20px,2vw,38px)] leading-[1.2] tracking-[-0.01em] max-w-[36ch] [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]">
            {p.subtitle}
          </p>
        )}
        {!p.hideStart && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              p.onStart();
            }}
            className={`mt-4 cursor-pointer active:translate-y-px ${
              p.startImageUrl ? 'p-0 bg-transparent' : `h-[72px] min-w-[240px] px-10 text-[24px] font-medium ${btnClass}`
            }`}
          >
            {p.startImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.startImageUrl} alt={p.startLabel || copy.start} className="max-h-[14vh] max-w-[60vw] object-contain" />
            ) : (
              p.startLabel || copy.start
            )}
          </button>
        )}
        {p.price !== undefined && <span className="text-[18px] text-white/80 tabular-nums">{p.price ? copy.from(rupiah(p.price)) : copy.free}</span>}
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          p.onLanguageChange(p.language === 'en' ? 'id' : 'en');
        }}
        className="absolute bottom-6 right-6 z-20 h-10 px-3 rounded border border-white/40 text-white text-[15px] cursor-pointer hover:bg-white/10"
      >
        {copy.other}
      </button>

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
