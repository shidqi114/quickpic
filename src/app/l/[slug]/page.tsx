'use client';

import React, { use, useEffect, useState } from 'react';
import { getBioPage } from '@/lib/bioRepo';
import { getSharing } from '@/lib/booth/sharingRepo';
import type { BioPage } from '@/lib/bio';
import { DEFAULT_LOOK, lookVars, profileUrl, type SharingLook } from '@/lib/sharing';

/** Public Link-in-Bio page, in the owner's Sharing colours. */
export default function BioPageView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [page, setPage] = useState<BioPage | null | undefined>(undefined);
  const [look, setLook] = useState<SharingLook | null>(null);

  useEffect(() => {
    void (async () => {
      const p = await getBioPage(slug);
      setPage(p);
      if (p) setLook(await getSharing(p.ownerId));
    })();
  }, [slug]);

  if (page === undefined) return <main className="min-h-screen bg-paper" />;
  if (!page) {
    return (
      <main className="min-h-screen bg-paper text-ink font-display grid place-items-center px-5">
        <p className="text-[18px]">This page does not exist.</p>
      </main>
    );
  }
  const theme = lookVars(look ?? { ownerId: page.ownerId, ...DEFAULT_LOOK });
  const ig = profileUrl('instagram', look?.instagram);
  const tt = profileUrl('tiktok', look?.tiktok);
  const links = [...page.links, ...(ig ? [{ label: 'Instagram', url: ig }] : []), ...(tt ? [{ label: 'TikTok', url: tt }] : [])];
  return (
    <main className="min-h-screen bg-paper text-ink font-display" style={theme as React.CSSProperties}>
      <div className="max-w-md mx-auto px-5 py-12 grid gap-8 justify-items-center text-center">
        {look?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.logoUrl} alt="" className="h-20 w-auto max-w-[70%] object-contain" />
        )}
        {page.title && <h1 className="text-[28px] font-semibold tracking-[-0.02em]">{page.title}</h1>}
        <ul className="grid gap-3 w-full">
          {links.map((l) => (
            <li key={l.label + l.url}>
              <a href={l.url} target="_blank" rel="noreferrer" className="h-14 rounded bg-accent hover:bg-accent-press text-[17px] font-medium grid place-items-center" style={{ color: 'var(--on-accent)' }}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
