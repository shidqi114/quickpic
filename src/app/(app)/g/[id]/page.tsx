'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { guestButton, guestDate, GuestHeader, GuestPage, useGuestLanguage } from '@/components/ui/guest';
import { GuestPhotos } from '@/components/ui/GuestPhotos';
import { emptied, hasPhotos } from '@/lib/booth/sessionAssets';
import { getSharing } from '@/lib/booth/sharingRepo';
import { saveBlob } from '@/lib/download';
import { guestSlides, isExpired, type Slide } from '@/lib/guestGallery';
import { trustedImageUrl } from '@/lib/safeUrl';
import { getPhotoSession, type AnySession, type SavedSession } from '@/lib/sessions';
import type { SharingLook } from '@/lib/sharing';

const COPY = {
  en: {
    loadingTitle: 'Finding your photos',
    loadingBody: 'This takes a few seconds.',
    notFoundTitle: 'Your photos are not ready yet',
    notFoundBody: 'The booth may still be uploading them. Try again in a moment.',
    retry: 'Check again',
    retrying: 'Checking…',
    expiredTitle: 'These photos have expired',
    deletedTitle: 'These photos were deleted',
    goneOn: (d: string) => `Deleted on ${d}.`,
  },
  id: {
    loadingTitle: 'Mencari foto Anda',
    loadingBody: 'Ini memakan beberapa detik.',
    notFoundTitle: 'Foto Anda belum siap',
    notFoundBody: 'Booth mungkin masih mengunggah foto. Coba lagi sebentar lagi.',
    retry: 'Periksa lagi',
    retrying: 'Memeriksa…',
    expiredTitle: 'Foto ini sudah kedaluwarsa',
    deletedTitle: 'Foto ini sudah dihapus',
    goneOn: (d: string) => `Dihapus pada ${d}.`,
  },
};

/** Fetches a slide into a File, for the share sheet or a download. */
async function toFile(slide: Slide, sessionId: string): Promise<File> {
  const blob = await (await fetch(slide.url)).blob();
  return new File([blob], `quickpic-${sessionId}-${slide.name}`, { type: blob.type || (slide.kind === 'video' ? 'video/mp4' : 'image/jpeg') });
}

/** What the page shows for a link that carries only the strip's address. */
const stripOnly = (id: string, url: string): SavedSession => ({
  id: id || 'direct',
  createdAt: Date.now(),
  eventId: '',
  packageId: '',
  rawPhotos: [],
  compositeUrl: url,
  layout: 'strip-3',
  filter: 'none',
  themeId: '',
  selectedTemplateId: '',
  payment: { method: 'cash_bypass', amount: 0, transactionId: 'DIRECT', status: 'settled' },
  consent: { granted: false, timestamp: 0 },
  expiresAt: 0,
  printStatus: 'not_requested',
});

/** A link's strip without a record. When that picture is gone too, nobody knows since when. */
async function fromLink(id: string, url: string): Promise<AnySession> {
  const answer = await fetch(url, { method: 'HEAD' }).catch(() => null);
  return answer?.status === 404 ? emptied(stripOnly(id, url), 0) : stripOnly(id, url);
}

/** Why a session has no photos to show any more, and since when. */
function goneSince(session: AnySession): { title: 'expiredTitle' | 'deletedTitle'; at: number } | null {
  if (!hasPhotos(session)) return { title: 'deletedTitle', at: session.deletedAt };
  return isExpired(session, Date.now()) ? { title: 'expiredTitle', at: session.expiresAt } : null;
}

export default function GuestGalleryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = typeof params?.id === 'string' ? params.id : '';
  const queryImg = trustedImageUrl(searchParams?.get('img'));

  const [session, setSession] = useState<AnySession | null>(null);
  const [look, setLook] = useState<SharingLook | null>(null);
  const ownerId = session?.ownerId;
  const boothName = session && hasPhotos(session) ? session.boothName : undefined;
  const [files, setFiles] = useState<File[] | null>(null);
  const [saving, setSaving] = useState(false);
  const slides = useMemo(() => (session && hasPhotos(session) ? guestSlides(session) : []), [session]);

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
  const language = useGuestLanguage();
  const copy = COPY[language];

  const load = useCallback(async () => {
    const direct = queryImg || trustedImageUrl(id);
    if (direct) {
      setSession((prev) => prev ?? stripOnly(id, direct));
      setLoading(false);
    }
    // The booth may still be sending the record, so look a few times.
    let found: AnySession | null = null;
    for (let attempt = 0; id && !found && attempt < 3; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 1000));
      found = await getPhotoSession(id);
    }
    if (!found && direct) found = await fromLink(id, direct);
    if (found) setSession(found);
    if (found && !goneSince(found)) confetti({ particleCount: 60, spread: 70, origin: { y: 0.4 }, colors: ['#1a4be0', '#ffffff', '#111111'] });
    setLoading(false);
    setRetrying(false);
  }, [id, queryImg]);

  useEffect(() => {
    void load();
  }, [load]);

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
        saveBlob(f, f.name);
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      // Fetch failed (offline or blocked): let the browser open the files instead.
      for (const i of which) window.open(slides[i].url, '_blank');
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title: boothName || 'QuickPic', url });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleManualRetry = () => {
    setRetrying(true);
    void load();
  };

  if (loading) {
    return (
      <GuestPage className="max-w-md p-6 grid content-center justify-items-center gap-8 text-center">
        <span className="w-44 aspect-[3/4] p-3 pb-10 -rotate-3 bg-white shadow-[0_12px_32px_rgb(0_0_0/0.35)]">
          <span className="block w-full h-full bg-neutral-300 animate-pulse" />
        </span>
        <div className="grid gap-2">
          <h1 className="poster text-[40px]">{copy.loadingTitle}</h1>
          <p className="text-[16px] text-muted">{copy.loadingBody}</p>
        </div>
      </GuestPage>
    );
  }

  if (!session) {
    return (
      <GuestPage className="max-w-md p-6 grid content-center gap-8">
        <div className="grid gap-3">
          <h1 className="poster text-[40px]">{copy.notFoundTitle}</h1>
          <p className="text-[17px] text-muted leading-normal">{copy.notFoundBody}</p>
        </div>
        <button type="button" onClick={handleManualRetry} disabled={retrying} className={guestButton.main}>
          {retrying ? copy.retrying : copy.retry}
        </button>
      </GuestPage>
    );
  }

  const gone = goneSince(session);
  if (gone) {
    return (
      <GuestPage look={look} className="max-w-md py-5 flex flex-col">
        <GuestHeader look={look} boothName={boothName} when={gone.at ? guestDate(session.createdAt, language) : ''} />
        <div className="my-auto px-5 grid gap-3">
          <h1 className="poster text-[40px]">{copy[gone.title]}</h1>
          {gone.at > 0 && <p className="text-[17px] text-muted">{copy.goneOn(guestDate(gone.at, language))}</p>}
        </div>
      </GuestPage>
    );
  }

  return (
    <GuestPhotos
      look={look}
      language={language}
      boothName={boothName}
      takenAt={session.createdAt}
      keptUntil={session.expiresAt}
      slides={slides}
      saving={saving}
      copied={copied}
      onSave={(which) => void saveSlides(which)}
      onShare={() => void handleShare()}
    />
  );
}
