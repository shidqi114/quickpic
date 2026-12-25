'use client';

import { useEffect } from 'react';
import { guestButton, GuestPage, useGuestLanguage } from '@/components/ui/guest';

const COPY = {
  en: { text: 'This page didn’t work.', again: 'Try again' },
  id: { text: 'Halaman ini gagal dibuka.', again: 'Coba lagi' },
};

/** A fault on a page that guests open. */
export default function GuestFault({ error }: { error: Error }) {
  const copy = COPY[useGuestLanguage()];
  useEffect(() => console.error('The page stopped:', error), [error]);
  return (
    <GuestPage className="max-w-md px-5 grid content-center gap-8 text-center">
      <p role="alert" className="poster text-[44px]">
        {copy.text}
      </p>
      <button type="button" onClick={() => window.location.reload()} className={guestButton.main}>
        {copy.again}
      </button>
    </GuestPage>
  );
}
