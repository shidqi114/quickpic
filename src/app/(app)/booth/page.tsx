'use client';

import { useEffect, useState } from 'react';
import { BoothPairingScreen } from '@/components/ux/BoothPairingScreen';
import { SettingsWait } from '@/components/ux/SettingsWait';
import { Kiosk } from '@/components/ui/kiosk';
import { askPass, enterBooth, NEXT_TRY_MS } from '@/lib/booth/pass';
import { getLocalPairing } from '@/lib/booth/repo';
import { DEFAULT_BOOTH_CONFIG } from '@/lib/booth/settings';

const AGAIN_MS = 3_000;

/**
 * What everybody sees at /booth, except a paired photobox: that one gets the booth itself (src/proxy.ts).
 * So nothing of the booth may be used here. It pairs this computer, or gets a new pass for one that is paired.
 */
export default function BoothDoor() {
  const [door, setDoor] = useState<'wait' | 'pair' | 'noCookies'>('wait');
  /** Goes up when somebody has paired this computer. */
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const ask = async () => {
      const answer = getLocalPairing() ? await askPass() : 'unpaired';
      if (gone) return;
      if (answer === 'unknown') timer = setTimeout(ask, AGAIN_MS);
      else if (answer === 'unpaired') setDoor('pair');
      else if (!enterBooth()) {
        setDoor('noCookies');
        timer = setTimeout(ask, NEXT_TRY_MS);
      }
    };
    void ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [asked]);

  return (
    <Kiosk colors={DEFAULT_BOOTH_CONFIG}>
      {door === 'wait' && <SettingsWait />}
      {door === 'pair' && <BoothPairingScreen onPaired={() => { setDoor('wait'); setAsked((n) => n + 1); }} />}
      {door === 'noCookies' && (
        <section role="alert" className="pop absolute inset-0 bg-stage text-stage-ink p-8 grid place-content-center gap-4 text-center text-[2rem] font-medium">
          <p>This browser keeps no cookies, and the photobox needs one. Please allow them.</p>
          <p>Browser ini tidak menyimpan cookie, padahal photobox memerlukannya. Mohon izinkan cookie.</p>
        </section>
      )}
    </Kiosk>
  );
}
