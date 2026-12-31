'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Download, Play, Share2 } from 'lucide-react';
import { spacedCode, type Pickup } from '@/lib/booth/pickup';
import { slideAt, type Slide } from '@/lib/guestGallery';
import { profileUrl } from '@/lib/sharing';
import { pathOf } from '@/lib/site/pages';
import type { WelcomeLanguage } from '@/types/photobooth';
import { guestButton, guestDate, GuestHeader, GuestPage, type Look } from './guest';

const COPY: Record<WelcomeLanguage, { save: string; saveAll: string; saving: string; share: string; copied: string; more: string; pickup: string; anywhere: (day: string) => string; here: (day: string) => string; keptUntil: (day: string) => string; privacy: string; review: string }> = {
  en: { save: 'Save', saveAll: 'Save all', saving: 'Saving…', share: 'Share', copied: 'Link copied', more: 'More photos are on their way.', pickup: 'Your print is waiting', anywhere: (d) => `Tap “Collect a print” on any of our photobooths and type this code. Free, until ${d}.`, here: (d) => `Once the printer works again, tap “Collect a print” on the same photobooth and type this code. Until ${d}.`, keptUntil: (d) => `Kept until ${d}.`, privacy: 'Privacy', review: 'Review us on Google Maps' },
  id: { save: 'Simpan', saveAll: 'Simpan semua', saving: 'Menyimpan…', share: 'Bagikan', copied: 'Tautan disalin', more: 'Foto lainnya segera menyusul.', pickup: 'Cetakan Anda menunggu', anywhere: (d) => `Ketuk “Ambil cetakan” di salah satu photobooth kami, lalu ketik kode ini. Gratis, sampai ${d}.`, here: (d) => `Setelah printer berfungsi lagi, ketuk “Ambil cetakan” di photobooth yang sama, lalu ketik kode ini. Sampai ${d}.`, keptUntil: (d) => `Disimpan sampai ${d}.`, privacy: 'Privasi', review: 'Beri ulasan di Google Maps' },
};

const SLIDE = 'max-w-full max-h-full min-h-0 shadow-[0_12px_32px_rgb(0_0_0/0.35)]';
const tilt = (i: number) => (i % 2 ? 'rotate-[1.2deg]' : '-rotate-[1.5deg]');

interface GuestPhotosProps {
  look: Look | null;
  language: WelcomeLanguage;
  boothName?: string;
  takenAt: number;
  /** 0 when the photos stay. */
  keptUntil: number;
  slides: Slide[];
  /** The booth is still sending the rest. */
  more?: boolean;
  /** A print that failed, and that the guest can still collect. */
  pickup?: Pick<Pickup, 'code' | 'anywhere' | 'until'> | null;
  saving?: boolean;
  copied?: boolean;
  /** The first picture is on the screen. */
  onShown?: () => void;
  /** Saves the slides at these places. */
  onSave: (which: number[]) => void;
  onShare: () => void;
}

/** A clip that moves while it is the slide on the screen. Nothing of it is loaded before. Its still picture is, as soon as it has one. */
function Clip({ url, still, playing, className }: { url: string; still?: string; playing: boolean; className: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (playing) void ref.current?.play().catch(() => {});
    else ref.current?.pause();
  }, [playing]);
  return <video ref={ref} src={url} poster={still} preload="none" loop muted playsInline className={className} />;
}

/** A guest's strip and photos, one at a time. The dashboard shows it too, as the preview of an Owner's look. */
export function GuestPhotos({ look, language, boothName, takenAt, keptUntil, slides, more, pickup, saving, copied, onShown, onSave, onShare }: GuestPhotosProps) {
  const copy = COPY[language];
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  /** On mobile data the strip has to itself what the connection can carry. The rest follows once it is there. */
  const [shown, setShown] = useState(false);
  const first = useRef<HTMLImageElement>(null);
  const showRest = useEffectEvent(() => {
    setShown(true);
    onShown?.();
  });
  useEffect(() => {
    // The strip can be there before the page runs, so its "load" may have passed. One that doesn't come holds nothing up.
    void Promise.resolve(first.current?.decode()).catch(() => {}).then(() => showRest());
  }, []);
  const total = slides.length;
  const profiles = (['instagram', 'tiktok'] as const).flatMap((site) => {
    const href = profileUrl(site, look?.[site]);
    return href ? [{ href, name: site === 'instagram' ? 'Instagram' : 'TikTok' }] : [];
  });

  return (
    <GuestPage look={look} className="max-w-md py-5 flex flex-col gap-4 select-none">
      <GuestHeader look={look} boothName={boothName} when={guestDate(takenAt, language)} />

      <div className="relative flex-1 min-h-[calc(var(--phone,100dvh)*0.52)]">
        <div
          ref={track}
          onScroll={(e) => setIndex(slideAt(e.currentTarget.scrollLeft, e.currentTarget.clientWidth, total))}
          className="absolute inset-0 flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory [scrollbar-width:none]"
        >
          {slides.map((slide, i) => (
            <div key={slide.url} className="w-full h-full shrink-0 snap-center px-8 pt-4 pb-11 grid grid-rows-1 grid-cols-1 place-items-center">
              {/* The strip comes with its own paper; a pose gets a white edge. */}
              {slide.kind === 'video' ? (
                <Clip url={slide.url} still={shown ? slide.still : undefined} playing={i === index} className={`${SLIDE} ${tilt(i)} p-2.5 bg-white`} />
              ) : (
                (shown || i === 0) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img ref={i ? undefined : first} src={slide.url} alt="" fetchPriority={i ? 'auto' : 'high'} className={`${SLIDE} ${tilt(i)} ${i ? 'p-2.5 bg-white' : 'animate-pop-in'}`} />
                )
              )}
            </div>
          ))}
        </div>
        {total > 1 && (
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 px-3 h-7 rounded-full bg-ink text-paper text-[14px] leading-7 font-semibold tabular-nums">
            {index + 1}/{total}
          </span>
        )}
      </div>

      {total > 1 && (
        <div className="flex gap-2.5 overflow-x-auto px-5 py-2 [scrollbar-width:none]">
          {slides.map((slide, i) => (
            <button
              key={slide.url}
              type="button"
              onClick={() => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' })}
              aria-label={`${i + 1}/${total}`}
              aria-current={i === index}
              className={`relative shrink-0 w-14 h-[68px] p-1 bg-white shadow-[0_2px_8px_rgb(0_0_0/0.3)] cursor-pointer transition-[rotate,scale,opacity] ${i % 2 ? 'rotate-2' : '-rotate-2'} ${i === index ? 'scale-110' : 'opacity-60'}`}
            >
              {(shown || i === 0) && (slide.kind === 'image' || slide.still) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={slide.still ?? slide.url} alt="" className="w-full h-full object-cover" />
              )}
              {slide.kind === 'video' && <Play className="absolute inset-0 m-auto w-7 h-7 p-1.5 rounded-full bg-white text-[#111] fill-current" />}
            </button>
          ))}
        </div>
      )}

      {pickup && (
        <section role="status" className="mx-5 px-5 py-4 rounded-2xl bg-white text-[#111] grid gap-1">
          <h2 className="text-[17px] font-semibold">{copy.pickup}</h2>
          <p className="poster text-[40px] tabular-nums select-text">{spacedCode(pickup.code)}</p>
          <p className="text-[15px] leading-normal">{(pickup.anywhere ? copy.anywhere : copy.here)(guestDate(pickup.until, language))}</p>
        </section>
      )}

      <div className="px-5 grid gap-3">
        {more && <p className="text-[15px] text-center text-muted">{copy.more}</p>}
        <button type="button" onClick={() => onSave([index])} disabled={saving || total === 0} className={guestButton.main}>
          <Download className="w-5 h-5" /> {saving ? copy.saving : copy.save}
        </button>
        <div className="grid grid-flow-col auto-cols-fr gap-3">
          {total > 1 && (
            <button type="button" onClick={() => onSave(slides.map((_, i) => i))} disabled={saving} className={guestButton.plain}>
              {copy.saveAll} ({total})
            </button>
          )}
          <button type="button" onClick={onShare} className={guestButton.plain}>
            <Share2 className="w-4 h-4" /> {copied ? copy.copied : copy.share}
          </button>
        </div>
        {look?.askReview && look.reviewUrl && (
          <a href={look.reviewUrl} target="_blank" rel="noreferrer" className={guestButton.plain}>
            {copy.review}
          </a>
        )}
        <p className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-[14px] text-muted">
          {profiles.map((p) => (
            <a key={p.name} href={p.href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
              {p.name}
            </a>
          ))}
          {keptUntil > 0 && <span>{copy.keptUntil(guestDate(keptUntil, language))}</span>}
          <a href={pathOf('privacy', language)} target="_blank" className="underline underline-offset-4">
            {copy.privacy}
          </a>
        </p>
      </div>
    </GuestPage>
  );
}
