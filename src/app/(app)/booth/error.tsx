'use client';

import { useEffect } from 'react';
import { Kiosk, Screen } from '@/components/ui/kiosk';
import { DEFAULT_BOOTH_CONFIG } from '@/lib/booth/settings';

const AGAIN_MS = 4_000;
let last = -Infinity;

/** A fault on the photobox. Nobody may be near, so it goes back to the start by itself. */
export default function BoothFault({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error('The photobox stopped:', error);
    const timer = setTimeout(() => {
      const before = last;
      last = performance.now();
      // The start screen needs no internet; reading the page again does. That comes second.
      if (last - before > 60_000 || !navigator.onLine) reset();
      else window.location.reload();
    }, AGAIN_MS);
    return () => clearTimeout(timer);
  }, [error, reset]);
  return (
    <Kiosk colors={DEFAULT_BOOTH_CONFIG}>
      <Screen pop title="One moment">
        <p role="alert" className="h-full grid place-items-center text-center text-[2rem] font-medium">
          The booth is starting again.
          <br />
          Booth sedang dimulai ulang.
        </p>
      </Screen>
    </Kiosk>
  );
}
