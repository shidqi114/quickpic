'use client';

import React, { use, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { getEventSessions, type ExtendedPhotoSession } from '@/lib/firebase';

/** Every photo from an event whose guests agreed to share it. */
export default function EventPage({ params }: { params: Promise<{ ownerId: string; eventId: string }> }) {
  const { ownerId, eventId } = use(params);
  const [list, setList] = useState<ExtendedPhotoSession[] | null>(null);

  useEffect(() => {
    void getEventSessions(decodeURIComponent(ownerId), decodeURIComponent(eventId)).then(setList);
  }, [ownerId, eventId]);

  return (
    <main className="min-h-screen bg-paper text-ink font-display px-5 md:px-10 py-8">
      <h1 className="text-[clamp(26px,2.6vw,36px)] font-semibold tracking-[-0.02em] pb-6 border-b border-paper-line">{decodeURIComponent(eventId).replace(/-/g, ' ')}</h1>
      {list === null ? (
        <p className="mt-6 text-[16px] text-muted">…</p>
      ) : list.length === 0 ? (
        <p className="mt-6 text-[16px] text-muted">No photos shared yet.</p>
      ) : (
        <div className="mt-6 grid gap-4 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          {list.map((s) => (
            <figure key={s.id} className="grid gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.compositeUrl} alt="" className="w-full aspect-[3/4] object-contain bg-paper-surface" />
              <a href={s.compositeUrl} download={`quickpic-${s.id}.jpg`} target="_blank" rel="noreferrer" className="h-10 rounded border border-paper-control inline-flex items-center justify-center gap-2 text-[15px] hover:bg-paper-surface">
                <Download className="w-4 h-4" /> Download
              </a>
            </figure>
          ))}
        </div>
      )}
    </main>
  );
}
