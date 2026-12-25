'use client';

import { use, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { GuestLogo, GuestPage, guestButton, useGuestLanguage } from '@/components/ui/guest';
import { getSharing } from '@/lib/booth/sharingRepo';
import { smallPicture } from '@/lib/dashboard/gallery';
import { downloadUrl } from '@/lib/download';
import { getSharedPhotos, type SharedPhotos } from '@/lib/sharedPhotos';
import type { SharingLook } from '@/lib/sharing';

const COPY = {
  en: { title: 'Event photos', empty: 'No photos shared yet', failed: 'Couldn’t load the photos', retry: 'Try again', save: 'Save' },
  id: { title: 'Foto acara', empty: 'Belum ada foto yang dibagikan', failed: 'Foto gagal dimuat', retry: 'Coba lagi', save: 'Simpan' },
};

const TILT = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2', 'rotate-[0.5deg]'];

/** Every photo from an event whose guests agreed to share it. */
export default function EventPage({ params }: { params: Promise<{ ownerId: string; eventId: string }> }) {
  const { ownerId, eventId } = use(params);
  const copy = COPY[useGuestLanguage()];
  const [shared, setShared] = useState<SharedPhotos | null>(null);
  const [look, setLook] = useState<SharingLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void getSharing(decodeURIComponent(ownerId)).then((found) => live && setLook(found));
    getSharedPhotos(decodeURIComponent(ownerId), decodeURIComponent(eventId)).then(
      (found) => live && setShared(found),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [ownerId, eventId, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <GuestPage look={look} className="max-w-[1400px] px-5 md:px-10 py-8 flex flex-col gap-8">
      <header className="flex items-start justify-between gap-6">
        <h1 className="poster text-[clamp(40px,7vw,88px)]">{shared?.title || copy.title}</h1>
        {look?.logoUrl && <GuestLogo look={look} className="h-12 md:h-16 max-w-[35%] object-right" />}
      </header>
      {failed || shared?.photos.length === 0 ? (
        <div className="my-auto grid justify-items-center gap-5 text-center">
          <p className="poster text-[32px]">{failed ? copy.failed : copy.empty}</p>
          {failed && (
            <button type="button" onClick={retry} className={`${guestButton.main} px-8`}>
              {copy.retry}
            </button>
          )}
        </div>
      ) : !shared ? (
        <Loader2 className="my-auto self-center w-8 h-8 animate-spin" />
      ) : (
        <div className="grid gap-x-5 gap-y-9 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">
          {shared.photos.map((p, i) => (
            <SharedStrip key={p.id} url={p.url} tilt={TILT[i % TILT.length]} save={copy.save} onSave={() => void downloadUrl(p.url, `quickpic-${p.id}.jpg`)} />
          ))}
        </div>
      )}
    </GuestPage>
  );
}

/** One strip. A photo that was just deleted can still be in the list for some minutes: it is left out. */
function SharedStrip({ url, tilt, save, onSave }: { url: string; tilt: string; save: string; onSave: () => void }) {
  const small = smallPicture(url, 400);
  const [src, setSrc] = useState(small);
  if (!src) return null;
  return (
    <figure className="grid justify-items-center gap-4">
      <div className="w-full aspect-[3/4] grid grid-rows-1 grid-cols-1 place-items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} onError={() => setSrc(src === small && small !== url ? url : '')} alt="" loading="lazy" className={`max-w-full max-h-full min-h-0 shadow-[0_8px_24px_rgb(0_0_0/0.3)] ${tilt}`} />
      </div>
      <button type="button" onClick={onSave} className={guestButton.plain}>
        <Download className="w-4 h-4" /> {save}
      </button>
    </figure>
  );
}
