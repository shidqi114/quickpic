'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { getPhotoSession as getSupabasePhotoSession, getLocalSessions as getSupabaseLocalSessions } from '@/lib/supabase/client';
import { getPhotoSession as getFirebasePhotoSession } from '@/lib/firebase';
import { PhotoSession, WelcomeLanguage } from '@/types/photobooth';
import Link from 'next/link';
import { boothHref } from '@/lib/routes';
import confetti from 'canvas-confetti';
import { getBoothName, getSharing } from '@/lib/booth/sharingRepo';
import { lookVars, profileUrl, type SharingLook } from '@/lib/sharing';
import { GUEST_DARK, guestSlides, isExpired, slideAt, type Slide } from '@/lib/guestGallery';

const COPY: Record<WelcomeLanguage, {
  loadingTitle: string;
  loadingBody: string;
  notFoundTitle: string;
  notFoundBody: string;
  retry: string;
  retrying: string;
  back: string;
  save: string;
  saveAll: string;
  saving: string;
  copied: string;
  share: string;
  expiredTitle: string;
  expiredOn: (d: string) => string;
  keptUntil: (d: string) => string;
  footer: string;
  review: string;
  locale: string;
}> = {
  en: {
    loadingTitle: 'Finding your photos',
    loadingBody: 'This takes a few seconds.',
    notFoundTitle: 'Your photos are not ready yet',
    notFoundBody: 'The booth may still be uploading them. Try again in a moment.',
    retry: 'Check again',
    retrying: 'Checking…',
    back: 'Booth',
    save: 'Save',
    saveAll: 'Save all',
    saving: 'Saving…',
    copied: 'Link copied',
    share: 'Share',
    expiredTitle: 'These photos have expired',
    expiredOn: (d) => `Removed on ${d}.`,
    keptUntil: (d) => `Kept until ${d}.`,
    footer: 'QuickPic',
    review: 'Review us on Google Maps',
    locale: 'en-GB',
  },
  id: {
    loadingTitle: 'Mencari foto Anda',
    loadingBody: 'Ini memakan beberapa detik.',
    notFoundTitle: 'Foto Anda belum siap',
    notFoundBody: 'Booth mungkin masih mengunggah foto. Coba lagi sebentar lagi.',
    retry: 'Periksa lagi',
    retrying: 'Memeriksa…',
    back: 'Booth',
    save: 'Simpan',
    saveAll: 'Simpan semua',
    saving: 'Menyimpan…',
    copied: 'Tautan disalin',
    share: 'Bagikan',
    expiredTitle: 'Foto ini sudah kedaluwarsa',
    expiredOn: (d) => `Dihapus pada ${d}.`,
    keptUntil: (d) => `Disimpan sampai ${d}.`,
    footer: 'QuickPic',
    review: 'Beri ulasan di Google Maps',
    locale: 'id-ID',
  },
};

const fmtDate = (at: number, locale: string) =>
  new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** Fetches a slide into a File, for the share sheet or a download. */
async function toFile(slide: Slide, sessionId: string): Promise<File> {
  const blob = await (await fetch(slide.url)).blob();
  return new File([blob], `quickpic-${sessionId}-${slide.name}`, { type: blob.type || (slide.kind === 'video' ? 'video/mp4' : 'image/jpeg') });
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const subscribeNever = () => () => {};

function serverLanguage(): WelcomeLanguage {
  return 'en';
}

function detectLanguage(): WelcomeLanguage {
  const fromQuery = new URLSearchParams(window.location.search).get('lang');
  if (fromQuery === 'id' || fromQuery === 'en') return fromQuery;
  return navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export default function GuestGalleryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = typeof params?.id === 'string' ? params.id : '';
  const queryImg = searchParams?.get('img') || '';

  const [session, setSession] = useState<PhotoSession | null>(null);
  const [look, setLook] = useState<SharingLook | null>(null);
  const ownerId = (session as { ownerId?: string } | null)?.ownerId;
  const boothId = (session as { boothId?: string } | null)?.boothId;
  const [boothName, setBoothName] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [files, setFiles] = useState<File[] | null>(null);
  const [saving, setSaving] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const slides = useMemo(() => (session ? guestSlides(session) : []), [session]);

  useEffect(() => {
    if (!boothId) return;
    let live = true;
    getBoothName(boothId).then((n) => { if (live) setBoothName(n); });
    return () => { live = false; };
  }, [boothId]);

  // Files are fetched ahead so the share sheet opens inside the tap (iOS needs that).
  useEffect(() => {
    if (!session || slides.length === 0) return;
    let live = true;
    setFiles(null);
    Promise.all(slides.map((sl) => toFile(sl, session.id)))
      .then((f) => { if (live) setFiles(f); })
      .catch(() => {});
    return () => { live = false; };
  }, [session, slides]);

  useEffect(() => {
    if (!ownerId) return;
    let live = true;
    getSharing(ownerId).then((found) => { if (live) setLook(found); }).catch(() => {});
    return () => { live = false; };
  }, [ownerId]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const lang = useSyncExternalStore(subscribeNever, detectLanguage, serverLanguage);
  const copy = COPY[lang];

  const loadSessionResilient = async (isManual = false) => {
    if (!id && !queryImg) {
      setLoading(false);
      return;
    }

    const isDirectImage = Boolean(
      queryImg ||
      (id && (id.startsWith('http') || id.includes('cloudinary') || id.includes('res.cloudinary.com')))
    );
    const directUrl = queryImg || (id && (id.startsWith('http') || id.includes('cloudinary')) ? id : '');

    // Immediately instantiate fallback session if direct image or cloudinary URL is provided
    if (directUrl) {
      const immediateSession: PhotoSession = {
        id: id || 'direct_url_session',
        createdAt: Date.now(),
        eventId: 'quickpic-guest',
        packageId: 'standard-strip',
        rawPhotos: [directUrl],
        compositeUrl: directUrl,
        layout: 'strip-3',
        filter: 'none',
        themeId: 'classic-white',
        selectedTemplateId: 'tpl-strip-3-classic',
        payment: {
          method: 'cash_bypass',
          amount: 0,
          transactionId: 'DIRECT',
          status: 'settled',
        },
        consent: { granted: true, timestamp: Date.now() },
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        printStatus: 'printed',
      };
      setSession((prev) => prev || immediateSession);
      setLoading(false);
    }

    try {
      let foundSession: PhotoSession | null = null;
      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        // Source 1: Firebase Cloud Firestore
        if (id) {
          try {
            foundSession = await getFirebasePhotoSession(id);
          } catch (firebaseErr) {
            console.warn(`[Gallery] Firebase fetch attempt ${attempt} failed:`, firebaseErr);
          }
        }

        // Source 2: Cloud Fallback
        if (!foundSession && id) {
          try {
            foundSession = await getSupabasePhotoSession(id);
          } catch (cloudErr) {
            console.warn(`[Gallery] Cloud fetch attempt ${attempt} failed:`, cloudErr);
          }
        }

        // Source 3: Offline LocalStorage Cache
        if (!foundSession && id) {
          const localSupa = getSupabaseLocalSessions();
          if (localSupa && localSupa[id]) {
            foundSession = localSupa[id];
          } else if (typeof window !== 'undefined') {
            try {
              const raw = localStorage.getItem('quickpic_sessions_cache');
              if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed[id]) {
                  foundSession = parsed[id];
                }
              }
            } catch {}
          }
        }

        if (foundSession) {
          break;
        }

        // Auto-retry delay: wait 1 second before next attempt if cloud sync was in flight
        if (attempt < maxAttempts && !foundSession) {
          await new Promise((res) => setTimeout(res, 1000));
        }
      }

      // Source 4: Direct Cloudinary / Image URL parameter fallback
      if (!foundSession && directUrl) {
        foundSession = {
          id: id || 'direct_url_session',
          createdAt: Date.now(),
          eventId: 'quickpic-guest',
          packageId: 'standard-strip',
          rawPhotos: [directUrl],
          compositeUrl: directUrl,
          layout: 'strip-3',
          filter: 'none',
          themeId: 'classic-white',
          selectedTemplateId: 'tpl-strip-3-classic',
          payment: {
            method: 'cash_bypass',
            amount: 0,
            transactionId: 'DIRECT',
            status: 'settled',
          },
          consent: { granted: true, timestamp: Date.now() },
          expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
          printStatus: 'printed',
        };
      }

      if (foundSession) {
        setSession(foundSession);
        confetti({
          particleCount: 60,
          spread: 70,
          origin: { y: 0.4 },
          colors: ['#1a4be0', '#ffffff', '#111111'],
        });
      } else if (!isDirectImage) {
        setSession(null);
      }
    } catch (err) {
      console.error('[Gallery] Unexpected error resolving session:', err);
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  };

  useEffect(() => {
    loadSessionResilient();
  }, [id, queryImg]);

  const saveSlides = async (which: number[]) => {
    if (!session) return;
    setSaving(true);
    try {
      const picked = files ? which.map((i) => files[i]) : await Promise.all(which.map((i) => toFile(slides[i], session.id)));
      // Phones: the share sheet's Save Image puts them in Photos. Desktops just download.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: picked })) {
        try {
          await navigator.share({ files: picked });
          return;
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
        }
      }
      for (const f of picked) {
        downloadFile(f);
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      // Fetch failed (offline or blocked): let the browser open the files instead.
      for (const i of which) window.open(slides[i].url, '_blank');
    } finally {
      setSaving(false);
    }
  };

  const goTo = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share && session) {
      try {
        await navigator.share({ title: boothName || 'QuickPic', url: shareUrl });
      } catch {
        // Fallback to clipboard
        navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } else {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleManualRetry = () => {
    setRetrying(true);
    loadSessionResilient();
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-paper text-ink font-display flex flex-col items-center justify-center gap-2 p-6 select-none text-center" style={lookVars(GUEST_DARK)}>
        <h1 className="text-[28px] font-semibold tracking-tight">{copy.loadingTitle}</h1>
        <p className="text-[16px] text-muted">{copy.loadingBody}</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="min-h-screen bg-paper text-ink font-display select-none" style={lookVars(GUEST_DARK)}>
      <div className="min-h-screen flex flex-col justify-center gap-6 p-6 max-w-md mx-auto">
        <div className="grid gap-3">
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{copy.notFoundTitle}</h1>
          <p className="text-[16px] text-muted leading-normal">{copy.notFoundBody}</p>
        </div>
        <div className="grid gap-3">
          <button
            type="button"
            onClick={handleManualRetry}
            disabled={retrying}
            className="h-14 rounded bg-accent hover:bg-accent-press disabled:opacity-50 text-[18px] font-medium cursor-pointer"
            style={{ color: 'var(--on-accent, #fff)' }}
          >
            {retrying ? copy.retrying : copy.retry}
          </button>
          <Link href={boothHref()} className="h-14 rounded border border-paper-control text-[18px] flex items-center justify-center no-underline">
            {copy.back}
          </Link>
        </div>
      </div>
      </main>
    );
  }

  const theme = lookVars(look ?? GUEST_DARK);
  const when = fmtDate(session.createdAt, copy.locale);
  const meta = [boothName, when].filter(Boolean).join(' · ');

  const header = (
    <header className="grid gap-1">
      {look?.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={look.logoUrl} alt="" className="h-8 w-auto object-contain justify-self-start" />
      ) : (
        <span className="text-[18px] font-semibold tracking-tight">{copy.footer}</span>
      )}
      <p className="text-[15px] text-muted">{meta}</p>
    </header>
  );

  if (isExpired(session, Date.now())) {
    return (
      <main className="min-h-screen bg-paper text-ink font-display select-none" style={theme}>
        <div className="max-w-md mx-auto px-5 py-6 flex flex-col gap-10 min-h-screen">
          {header}
          <div className="grid gap-2 my-auto">
            <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{copy.expiredTitle}</h1>
            <p className="text-[16px] text-muted">{copy.expiredOn(fmtDate(session.expiresAt, copy.locale))}</p>
          </div>
        </div>
      </main>
    );
  }

  const total = slides.length;
  const all = slides.map((_, i) => i);

  return (
    <main className="min-h-screen bg-paper text-ink font-display select-none" style={theme}>
      <div className="max-w-md mx-auto py-6 flex flex-col gap-5 min-h-screen">
        <div className="px-5">{header}</div>

        <div className="relative">
          <div
            ref={track}
            onScroll={(e) => setIndex(slideAt(e.currentTarget.scrollLeft, e.currentTarget.clientWidth, total))}
            className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {slides.map((sl, i) => (
              <div key={sl.url} className="w-full shrink-0 snap-center h-[58vh] px-5 flex items-center justify-center">
                {sl.kind === 'video' ? (
                  <video src={sl.url} autoPlay loop muted playsInline className="max-h-full max-w-full object-contain" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sl.url} alt={sl.name} loading={i < 2 ? 'eager' : 'lazy'} className="max-h-full max-w-full object-contain" />
                )}
              </div>
            ))}
          </div>
          {total > 1 && (
            <span className="absolute top-2 right-7 px-2 h-7 leading-7 rounded bg-paper/80 text-[14px] tabular-nums">
              {index + 1}/{total}
            </span>
          )}
        </div>

        {total > 1 && (
          <div className="flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {slides.map((sl, i) => (
              <button
                key={sl.url}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`${i + 1}/${total}`}
                className={`shrink-0 w-14 h-[72px] rounded overflow-hidden bg-paper-surface cursor-pointer outline-2 -outline-offset-2 ${i === index ? 'outline-accent' : 'outline-transparent'}`}
              >
                {sl.kind === 'video' ? (
                  <video src={sl.url} muted playsInline className="w-full h-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sl.url} alt="" loading="lazy" className="w-full h-full object-cover" />
                )}
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto px-5 grid gap-3">
          <button
            type="button"
            onClick={() => saveSlides([index])}
            disabled={saving || total === 0}
            className="h-14 rounded bg-accent hover:bg-accent-press disabled:opacity-50 text-[18px] font-medium cursor-pointer"
            style={{ color: 'var(--on-accent, #fff)' }}
          >
            {saving ? copy.saving : copy.save}
          </button>
          <div className="grid grid-cols-2 gap-3">
            {total > 1 && (
              <button
                type="button"
                onClick={() => saveSlides(all)}
                disabled={saving}
                className="h-12 rounded border border-paper-control text-[16px] font-medium cursor-pointer hover:bg-paper-surface disabled:opacity-50"
              >
                {copy.saveAll} ({total})
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              className={`h-12 rounded border border-paper-control text-[16px] font-medium cursor-pointer hover:bg-paper-surface ${total > 1 ? '' : 'col-span-2'}`}
            >
              {copied ? copy.copied : copy.share}
            </button>
          </div>
          {look?.askReview && look.reviewUrl && (
            <a href={look.reviewUrl} target="_blank" rel="noreferrer" className="h-12 rounded border border-paper-control text-[16px] font-medium grid place-items-center hover:bg-paper-surface">
              {copy.review}
            </a>
          )}
          {(profileUrl('instagram', look?.instagram) || profileUrl('tiktok', look?.tiktok)) && (
            <p className="text-[14px] text-center flex justify-center gap-4">
              {profileUrl('instagram', look?.instagram) && <a href={profileUrl('instagram', look?.instagram)!} target="_blank" rel="noreferrer" className="underline underline-offset-4">Instagram</a>}
              {profileUrl('tiktok', look?.tiktok) && <a href={profileUrl('tiktok', look?.tiktok)!} target="_blank" rel="noreferrer" className="underline underline-offset-4">TikTok</a>}
            </p>
          )}
          <p className="text-[14px] text-muted text-center">{copy.keptUntil(fmtDate(session.expiresAt, copy.locale))}</p>
        </div>
      </div>
    </main>
  );
}
