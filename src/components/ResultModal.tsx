'use client';

import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { PhotoGrid, Print, PushButton, Screen, Tabs, TILE } from '@/components/ui/kiosk';
import { spacedCode, type Pickup } from '@/lib/booth/pickup';
import type { SavedSession } from '@/lib/sessionRecord';
import type { WelcomeLanguage } from '@/types/photobooth';

type Tab = 'live' | 'gif' | 'frame' | 'photos';

/** Then the screen returns to start on its own. */
const DONE_SECONDS = 60;

const COPY: Record<WelcomeLanguage, { title: string; stuck: string; printing: string; printFailed: string; callStaff: string; anywhere: string; here: string; onPhone: string; wait: string; done: string; more: string; tabs: Record<Tab, string>; alt: string }> = {
  en: {
    title: 'Scan to get your photos',
    stuck: 'Your photos appear once the booth is back online.',
    printing: 'Your print is on its way.',
    printFailed: 'Your print didn’t come out.',
    callStaff: 'Please call staff.',
    anywhere: 'Ask staff, or print it free on any of our photobooths:',
    here: 'Ask staff, or type this code here once the printer works again:',
    onPhone: 'The code is on your phone too.',
    wait: 'Printing',
    done: 'Done',
    more: 'Next session',
    tabs: { live: 'Live', gif: 'GIF', frame: 'Strip', photos: 'Photos' },
    alt: 'Your photo strip',
  },
  id: {
    title: 'Pindai untuk mendapat foto',
    stuck: 'Foto muncul setelah booth kembali online.',
    printing: 'Cetakan Anda segera keluar.',
    printFailed: 'Foto gagal dicetak.',
    callStaff: 'Silakan panggil staf.',
    anywhere: 'Tanya staf, atau cetak gratis di semua photobooth kami:',
    here: 'Tanya staf, atau ketik kode ini di sini setelah printer berfungsi:',
    onPhone: 'Kode ini juga ada di HP Anda.',
    wait: 'Mencetak',
    done: 'Selesai',
    more: 'Sesi berikutnya',
    tabs: { live: 'Live', gif: 'GIF', frame: 'Strip', photos: 'Foto' },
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
    <PhotoGrid count={1}>
      <span className={`${TILE} cursor-default`}>
        <Print src={frames[i % frames.length]} />
      </span>
    </PhotoGrid>
  );
}

interface ResultModalProps {
  session: SavedSession;
  guestUrl: string;
  /** The photos can't go online for now. */
  stuck: boolean;
  language: WelcomeLanguage;
  /** For a print that failed: how the guest still gets it. */
  pickup: Pickup | null;
  /** The guest paid for one more session, so the screen waits for them. */
  more: boolean;
  onReset: () => void;
}

/** Loaded for one session at a time: a countdown that ran out must not close the next guest's screen. */
export function ResultModal({ session, guestUrl, stuck, language, pickup, more, onReset }: ResultModalProps) {
  const copy = COPY[language];
  const [tab, setTab] = useState<Tab>(session.compositeUrl ? 'frame' : 'photos');
  const [left, setLeft] = useState(DONE_SECONDS);
  const [leaving, setLeaving] = useState(false);
  const { printStatus } = session;
  // The printer answers within seconds. Whoever leaves before that would miss that nothing comes out.
  const waiting = leaving && printStatus === 'queued';

  useEffect(() => {
    void confetti({ particleCount: 140, spread: 100, startVelocity: 55, scalar: 1.6, origin: { y: 0.7 }, colors: ['#1a4be0', '#ffffff', '#111111'], disableForReducedMotion: true });
  }, []);

  useEffect(() => {
    if (more) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [more]);

  useEffect(() => {
    if (left === 0 || (leaving && printStatus === 'printed')) onReset();
  }, [left, leaving, printStatus, onReset]);

  const shots = session.rawPhotos.filter(Boolean);
  const clips = (session.livePhotos || []).map((l) => l.videoUrl || l.gifUrl).filter(Boolean);
  const tabs: Tab[] = [...(session.compositeUrl ? (['frame'] as const) : []), ...(shots.length ? (['photos'] as const) : []), ...(shots.length > 1 ? (['gif'] as const) : []), ...(clips.length ? (['live'] as const) : [])];
  const failed = printStatus === 'failed';

  return (
    <Screen pop title={copy.title} tools={tabs.length > 1 && <Tabs value={tab} options={tabs.map((id): [Tab, string] => [id, copy.tabs[id]])} onChange={setTab} />}>
      <div className="h-full grid gap-10 landscape:grid-rows-1 landscape:grid-cols-[minmax(0,1fr)_22.5rem] portrait:grid-rows-[minmax(0,1fr)_auto]">
        <div className="min-h-0">
          {tab === 'frame' && (
            <div className="h-full p-3 grid place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={session.compositeUrl} alt={copy.alt} className="max-w-full max-h-full min-h-0 -rotate-2 shadow-[0_1rem_2.5rem_rgb(0_0_0/0.4)] animate-pop-in" />
            </div>
          )}
          {tab === 'gif' && <GifLoop frames={shots} />}
          {tab === 'photos' && (
            <PhotoGrid count={shots.length}>
              {shots.map((src, i) => (
                <span key={i} className={`${TILE} cursor-default`}>
                  <Print src={src} index={i} />
                </span>
              ))}
            </PhotoGrid>
          )}
          {tab === 'live' && (
            <PhotoGrid count={clips.length}>
              {clips.map((src, i) => (
                <video key={i} src={src} autoPlay loop muted playsInline className={`${TILE} cursor-default object-cover bg-black border-[0.4rem] border-white`} />
              ))}
            </PhotoGrid>
          )}
        </div>

        <div className="min-h-0 gap-6 landscape:flex landscape:flex-col portrait:grid portrait:content-between portrait:grid-cols-[17rem_1fr] portrait:gap-x-8">
          {/* Makes room for whatever the guest has to read. */}
          <div className="landscape:basis-[22.5rem] landscape:min-h-0 landscape:self-center portrait:row-span-2 aspect-square p-2 rounded-[2rem] overflow-hidden bg-white text-ink grid place-items-center">
            <QRCodeSVG value={guestUrl} level="M" marginSize={4} className="w-full h-full" />
          </div>
          <div className="landscape:flex-1 landscape:shrink-0 portrait:self-start grid content-start gap-4 text-[1.5rem] leading-[1.25] font-medium">
            {failed ? (
              <div role="alert" className="px-6 py-5 rounded-2xl bg-white text-ink grid gap-2">
                <p className="text-negative font-semibold">{copy.printFailed}</p>
                <p className="text-[1.25rem]">{!pickup ? copy.callStaff : pickup.anywhere ? copy.anywhere : copy.here}</p>
                {pickup && (
                  <>
                    <p className="poster text-[3.25rem] tabular-nums">{spacedCode(pickup.code)}</p>
                    {!stuck && <p className="text-[1.25rem]">{copy.onPhone}</p>}
                  </>
                )}
              </div>
            ) : (
              <p>{session.prints ? copy.printing : ''}</p>
            )}
            {stuck && <p role="status">{copy.stuck}</p>}
          </div>
          <PushButton tone="main" onClick={() => (printStatus === 'queued' ? setLeaving(true) : onReset())} disabled={waiting} className="landscape:shrink-0 portrait:self-end">
            {waiting && <Loader2 className="w-7 h-7 animate-spin" />}
            {waiting ? copy.wait : more ? copy.more : copy.done}
            {!more && !waiting && <span className="tabular-nums opacity-60">{left}</span>}
          </PushButton>
        </div>
      </div>
    </Screen>
  );
}
