'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { PhotoSession, WelcomeLanguage } from '@/types/photobooth';

interface ResultModalProps {
  session: PhotoSession | null;
  /** Empty until the session has uploaded. */
  guestUrl: string;
  language?: WelcomeLanguage;
  /** Seconds before the screen returns to start on its own. */
  doneSeconds?: number;
  onReset: () => void;
}

type Tab = 'live' | 'gif' | 'frame' | 'photos';

const COPY: Record<WelcomeLanguage, {
  title: string;
  waiting: string;
  printFailed: string;
  done: string;
  tabs: Record<Tab, string>;
  alt: string;
}> = {
  en: {
    title: 'Scan to get your photos',
    waiting: 'The QR appears once the booth is back online.',
    printFailed: 'Your print didn’t come out. Please call staff.',
    done: 'DONE',
    tabs: { live: 'Live', gif: 'GIF', frame: 'Frame', photos: 'Photos' },
    alt: 'Your photo strip',
  },
  id: {
    title: 'Pindai untuk mendapat foto',
    waiting: 'QR muncul setelah booth kembali online.',
    printFailed: 'Foto gagal dicetak. Silakan panggil staf.',
    done: 'SELESAI',
    tabs: { live: 'Live', gif: 'GIF', frame: 'Frame', photos: 'Foto' },
    alt: 'Strip foto Anda',
  },
};

function GifLoop({ frames }: { frames: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % frames.length), 450);
    return () => clearInterval(t);
  }, [frames.length]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={frames[i % frames.length]} alt="" className="max-h-[78vh] w-auto object-contain" />
  );
}

export const ResultModal: React.FC<ResultModalProps> = ({
  session,
  guestUrl,
  language = 'en',
  doneSeconds = 60,
  onReset,
}) => {
  const copy = COPY[language];
  const [tab, setTab] = useState<Tab>('frame');
  const [left, setLeft] = useState(doneSeconds);

  useEffect(() => {
    if (!session) return;
    setTab('frame');
    setLeft(doneSeconds);
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#1a4be0', '#ffffff', '#111111'],
    });
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [session, doneSeconds]);

  useEffect(() => {
    if (session && left === 0) onReset();
  }, [session, left, onReset]);

  if (!session) return null;

  const shots = session.rawPhotos.filter(Boolean);
  const clips = (session.livePhotos || []).map((l) => l.videoUrl || l.gifUrl).filter(Boolean);
  const tabs: Tab[] = [
    ...(clips.length ? (['live'] as Tab[]) : []),
    ...(shots.length > 1 ? (['gif'] as Tab[]) : []),
    'frame',
    ...(shots.length ? (['photos'] as Tab[]) : []),
  ];

  return (
    <div className="fixed inset-0 z-50 bg-stage text-stage-ink font-display select-none overflow-y-auto">
      <div className="min-h-screen grid lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="bg-stage-2 p-8 grid grid-rows-[auto_1fr] gap-6 min-h-[60vh]">
          {tabs.length > 1 && (
            <div className="flex gap-2 justify-center" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`h-12 px-6 rounded text-[17px] cursor-pointer ${
                    tab === t ? 'bg-stage-ink text-stage' : 'border border-stage-line text-stage-muted hover:text-stage-ink'
                  }`}
                >
                  {copy.tabs[t]}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-center min-h-0">
            {tab === 'frame' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={session.compositeUrl} alt={copy.alt} className="max-h-[78vh] w-auto object-contain" />
            )}
            {tab === 'gif' && <GifLoop frames={shots} />}
            {tab === 'live' && (
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 w-full">
                {clips.map((src, i) => (
                  <video key={i} src={src} autoPlay loop muted playsInline className="w-full rounded bg-black" />
                ))}
              </div>
            )}
            {tab === 'photos' && (
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 w-full">
                {shots.map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt="" className="w-full rounded object-cover" />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-8 md:p-10 flex flex-col justify-between gap-10 border-t lg:border-t-0 lg:border-l border-stage-line">
          <div className="grid gap-5">
            <h2 className="text-[clamp(36px,3.4vw,56px)] leading-none font-semibold tracking-[-0.03em]">{copy.title}</h2>
            <div className="bg-white text-ink p-6 rounded grid justify-items-center gap-3 min-h-[268px] content-center">
              {guestUrl ? (
                <QRCodeSVG value={guestUrl} size={220} level="M" includeMargin={false} />
              ) : (
                <p className="text-[17px] text-center text-muted max-w-[260px]">{copy.waiting}</p>
              )}
            </div>
            {session.printStatus === 'failed' && (
              <p role="alert" className="text-[20px] font-medium border border-stage-line rounded px-5 py-4">{copy.printFailed}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="h-16 rounded bg-accent hover:bg-accent-press text-white text-[19px] font-medium cursor-pointer active:translate-y-px flex items-center justify-center gap-3"
          >
            {copy.done}
            <span className="tabular-nums opacity-70">{left}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
