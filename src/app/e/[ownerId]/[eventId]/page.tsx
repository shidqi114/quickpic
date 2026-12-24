'use client';

import { use, useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { downloadUrl } from '@/lib/download';
import { getEventSessions, type SavedSession } from '@/lib/sessions';

const COPY = {
  en: { title: 'Event photos', empty: 'No photos shared yet.', failed: 'Couldn’t load the photos.', retry: 'Try again', save: 'Save' },
  id: { title: 'Foto acara', empty: 'Belum ada foto yang dibagikan.', failed: 'Foto gagal dimuat.', retry: 'Coba lagi', save: 'Simpan' },
};

const never = () => () => {};
const isIndonesian = () => navigator.language.toLowerCase().startsWith('id');

/** Every photo from an event whose guests agreed to share it. */
export default function EventPage({ params }: { params: Promise<{ ownerId: string; eventId: string }> }) {
  const { ownerId, eventId } = use(params);
  const copy = COPY[useSyncExternalStore(never, isIndonesian, () => false) ? 'id' : 'en'];
  const [list, setList] = useState<SavedSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    getEventSessions(decodeURIComponent(ownerId), decodeURIComponent(eventId)).then(
      (found) => live && setList(found),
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
    <main className="min-h-screen bg-paper text-ink font-display px-5 md:px-10 py-8">
      <h1 className="text-[clamp(26px,2.6vw,36px)] font-semibold tracking-[-0.02em] pb-6 border-b border-paper-line">
        {list?.find((s) => s.eventTitle)?.eventTitle ?? copy.title}
      </h1>
      {failed ? (
        <div className="mt-6 grid gap-3 justify-items-start">
          <p className="text-[16px] text-muted">{copy.failed}</p>
          <button type="button" onClick={retry} className="h-11 px-5 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
            {copy.retry}
          </button>
        </div>
      ) : list === null ? (
        <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />
      ) : list.length === 0 ? (
        <p className="mt-6 text-[16px] text-muted">{copy.empty}</p>
      ) : (
        <div className="mt-6 grid gap-4 grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
          {list.map((s) => (
            <figure key={s.id} className="grid gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.compositeUrl} alt="" loading="lazy" className="w-full aspect-[3/4] object-contain bg-paper-surface" />
              <button
                type="button"
                onClick={() => void downloadUrl(s.compositeUrl!, `quickpic-${s.id}.jpg`)}
                className="h-11 rounded border border-paper-control inline-flex items-center justify-center gap-2 text-[16px] cursor-pointer hover:bg-paper-surface"
              >
                <Download className="w-4 h-4" /> {copy.save}
              </button>
            </figure>
          ))}
        </div>
      )}
    </main>
  );
}
