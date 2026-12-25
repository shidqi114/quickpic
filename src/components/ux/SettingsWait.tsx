'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HoldButton } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';

const SLOW_MS = 5_000;

/** In place of the start screen until the photobox knows its own settings: without them it can't tell what a session costs. */
export function SettingsWait() {
  const app = electron();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <section className="pop absolute inset-0 bg-stage text-stage-ink p-8 grid place-content-center justify-items-center gap-8 text-center">
      <Loader2 className="w-16 h-16 animate-spin" />
      {slow && (
        <p role="alert" className="text-[2rem] font-medium">
          Check the internet connection.
          <br />
          Periksa koneksi internet.
        </p>
      )}
      {slow && app && <HoldButton onHeld={() => void app.quitApp()}>Hold to exit</HoldButton>}
    </section>
  );
}
