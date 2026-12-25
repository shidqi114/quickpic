'use client';

import { use, useEffect, useState } from 'react';
import { BioView, guestButton, GuestPage, useGuestLanguage } from '@/components/ui/guest';
import type { BioPage } from '@/lib/bio';
import { getBioPage } from '@/lib/bioRepo';
import { getSharing } from '@/lib/booth/sharingRepo';
import type { SharingLook } from '@/lib/sharing';

const COPY = {
  en: { none: 'This page does not exist', failed: 'Couldn’t load the page', retry: 'Try again' },
  id: { none: 'Halaman ini tidak ada', failed: 'Halaman gagal dimuat', retry: 'Coba lagi' },
};

/** Public Link-in-Bio page, in the Owner's Sharing colours. */
export default function BioPageView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const copy = COPY[useGuestLanguage()];
  const [page, setPage] = useState<BioPage | null | undefined>(undefined);
  const [look, setLook] = useState<SharingLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const found = await getBioPage(slug);
      const colours = found && (await getSharing(found.ownerId));
      if (!live) return;
      setLook(colours);
      setPage(found);
    };
    load().catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [slug, attempt]);

  if (failed) {
    return (
      <GuestPage className="max-w-md px-5 grid content-center justify-items-center gap-6 text-center">
        <h1 className="poster text-[40px]">{copy.failed}</h1>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
          className={`${guestButton.main} px-8`}
        >
          {copy.retry}
        </button>
      </GuestPage>
    );
  }
  if (page === undefined) return <GuestPage>{null}</GuestPage>;
  return <BioView look={look} page={page ?? { title: copy.none, links: [] }} />;
}
