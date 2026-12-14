'use client';

import React from 'react';
import { LiveBackdrop } from '@/components/ui/LiveBackdrop';
import type { WelcomeLanguage } from '@/types/photobooth';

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
  /** Shown under the button in regular mode; omitted in event mode */
  price?: number;
  daemonUrl: string;
  preferDslr: boolean;
  cameraDeviceId?: string;
  mirror: boolean;
  language: WelcomeLanguage;
  onLanguageChange: (l: WelcomeLanguage) => void;
  onStart: () => void;
  /** Top-left corner slot (staff access) */
  corner?: React.ReactNode;
}

/** Booth start screen: live camera picture full-screen, event text on top. Tap anywhere starts. */
export function StartScreen(p: StartScreenProps) {
  const copy = COPY[p.language];
  const priceText = p.price ? `Rp ${p.price.toLocaleString('id-ID')}` : '';
  return (
    <div
      onClick={p.onStart}
      lang={p.language}
      className="relative w-full h-screen overflow-hidden bg-black text-white font-display select-none cursor-pointer"
    >
      <LiveBackdrop
        daemonUrl={p.daemonUrl}
        preferDslr={p.preferDslr}
        cameraDeviceId={p.cameraDeviceId}
        mirror={p.mirror}
        fallbackImageUrl={p.backgroundUrl}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/40 pointer-events-none" />

      {p.corner && (
        <div className="absolute top-0 left-0 z-20" onClick={(e) => e.stopPropagation()}>
          {p.corner}
        </div>
      )}

      <div className="relative z-10 h-full flex flex-col items-center justify-end text-center px-6 pb-[9vh] gap-6">
        {p.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logoUrl} alt="" className="max-h-[14vh] max-w-[40vw] object-contain mb-2" />
        )}
        <h1 className="text-[clamp(48px,6.5vw,140px)] leading-[0.92] font-semibold tracking-[-0.04em] max-w-[18ch] break-words [text-shadow:0_2px_24px_rgb(0_0_0/0.4)]">
          {p.title}
        </h1>
        {p.subtitle && (
          <p className="text-[clamp(20px,2vw,38px)] leading-[1.2] tracking-[-0.01em] max-w-[36ch] [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]">
            {p.subtitle}
          </p>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            p.onStart();
          }}
          className="mt-4 h-[72px] min-w-[240px] px-10 rounded bg-accent hover:bg-accent-press text-white text-[24px] font-medium cursor-pointer active:translate-y-px"
        >
          {p.startLabel || copy.start}
        </button>
        <span className="text-[18px] text-white/80 tabular-nums">{priceText ? copy.from(priceText) : copy.free}</span>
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
    </div>
  );
}
