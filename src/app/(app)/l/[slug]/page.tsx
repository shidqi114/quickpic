'use client';

import { use, useEffect, useState } from 'react';
import { BioView, GuestPage, useGuestLanguage } from '@/components/ui/guest';
import type { BioPage } from '@/lib/bio';
import { getBioPage } from '@/lib/bioRepo';
import { getSharing } from '@/lib/booth/sharingRepo';
import type { SharingLook } from '@/lib/sharing';

const NONE = { en: 'This page does not exist', id: 'Halaman ini tidak ada' };

/** Public Link-in-Bio page, in the Owner's Sharing colours. */
export default function BioPageView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const none = NONE[useGuestLanguage()];
  const [page, setPage] = useState<BioPage | null | undefined>(undefined);
  const [look, setLook] = useState<SharingLook | null>(null);

  useEffect(() => {
    void (async () => {
      const found = await getBioPage(slug);
      if (found) setLook(await getSharing(found.ownerId));
      setPage(found);
    })();
  }, [slug]);

  if (page === undefined) return <GuestPage>{null}</GuestPage>;
  return <BioView look={look} page={page ?? { title: none, links: [] }} />;
}
