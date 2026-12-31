'use client';

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { guestButton, guestDate, GuestHeader, GuestPage, useGuestLanguage } from '@/components/ui/guest';
import { GuestPhotos } from '@/components/ui/GuestPhotos';
import { toPickup, type Pickup } from '@/lib/booth/pickup';
import { emptied, hasPhotos } from '@/lib/booth/sessionAssets';
import { getSharing } from '@/lib/booth/sharingRepo';
import type { Raw } from '@/lib/clean';
import { storeOf } from '@/lib/cloud';
import { saveBlob } from '@/lib/download';
import { guestSlides, isExpired, linkedStrip, type Slide } from '@/lib/guestGallery';
import type { AnySession, ShownSession } from '@/lib/sessionRecord';
import { getPhotoSession } from '@/lib/sessions';
import type { SharingLook } from '@/lib/sharing';

const COPY = {
  en: {
    loadingTitle: 'Finding your photos',
    loadingBody: 'This takes a few seconds.',
    notFoundTitle: 'Your photos are not ready yet',
    notFoundBody: 'The booth may still be uploading them. They appear here by themselves.',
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
    notFoundBody: 'Booth mungkin masih mengunggah foto. Foto akan muncul sendiri di sini.',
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

/** While photos are on their way the page looks again this often, for about five minutes. */
const AGAIN_MS = 8_000;
const TRIES = 40;

/** What the page shows for a link that carries only the strip's address. */
const stripOnly = (id: string, url: string): ShownSession => ({ id, eventId: '', createdAt: 0, expiresAt: 0, rawPhotos: [], compositeUrl: url });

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

const same = (a: AnySession | null, b: AnySession | null) => JSON.stringify(a) === JSON.stringify(b);

/** A guest's photos. `cloud` is our account at the picture storage. */
export function GuestGallery({ id, cloud }: { id: string; cloud: string }) {
  const linked = linkedStrip(useSearchParams().get('img'), id, cloud);

  const [session, setSession] = useState<AnySession | null>(null);
  const [look, setLook] = useState<SharingLook | null>(null);
  const ownerId = session?.ownerId;
  const kept = session && hasPhotos(session) ? session : null;
  const boothName = kept?.boothName;
  const [files, setFiles] = useState<File[] | null>(null);
  const [saving, setSaving] = useState(false);
  const slides = useMemo(() => (kept ? guestSlides(kept) : []), [kept]);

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
  // It comes by itself when the printer fails while the guest is looking, and goes once it is collected.
  const [pickup, setPickup] = useState<Pickup | null>(null);
  useEffect(
    () =>
      storeOf('firestore').watch<Raw>(`pickups/${id}`, (raw) => {
        const found = raw && toPickup({ ...raw, id });
        setPickup(found?.open && found.until > Date.now() ? found : null);
      }),
    [id]
  );
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const language = useGuestLanguage();
  const copy = COPY[language];

  /** `tries` how often to look, a second apart: the booth may be sending the record right now. */
  const load = useCallback(
    async (tries: number) => {
      if (linked) {
        setSession((now) => now ?? stripOnly(id, linked));
        setLoading(false);
      }
      let found: AnySession | null = null;
      for (let attempt = 0; !found && attempt < tries; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 1000));
        found = await getPhotoSession(id);
      }
      if (!found && linked) found = await fromLink(id, linked);
      if (found) setSession((now) => (same(now, found) ? now : found));
      setLoading(false);
      setRetrying(false);
    },
    [id, linked]
  );

  useEffect(() => {
    void load(3);
  }, [load]);

  const gone = session && goneSince(session);
  const ready = slides.length > 0 && !gone;
  const waiting = !loading && !gone && (!ready || !!kept?.uploading);
  const lookAgain = useEffectEvent(() => void load(1));
  useEffect(() => {
    if (!waiting) return;
    let left = TRIES;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (left-- > 0) lookAgain();
      else clearInterval(timer);
    }, AGAIN_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  const cheered = useRef(false);
  useEffect(() => {
    if (!ready || cheered.current) return;
    cheered.current = true;
    void confetti({ particleCount: 60, spread: 70, origin: { y: 0.4 }, colors: ['#1a4be0', '#ffffff', '#111111'] });
  }, [ready]);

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
      for (const i of which) window.open(slides[i].url, '_blank', 'noopener');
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
    void load(1);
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

  if (!session || (!ready && !gone)) {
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

  if (gone) {
    return (
      <GuestPage look={look} className="max-w-md py-5 flex flex-col">
        <GuestHeader look={look} boothName={boothName} when={guestDate(session.createdAt, language)} />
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
      more={!!kept?.uploading}
      pickup={pickup}
      saving={saving}
      copied={copied}
      onSave={(which) => void saveSlides(which)}
      onShare={() => void handleShare()}
    />
  );
}
