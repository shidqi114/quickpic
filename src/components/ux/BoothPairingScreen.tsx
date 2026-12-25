'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HoldButton } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';
import { redeemCode, type LocalPairing, type RedeemError } from '@/lib/booth/repo';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import { problemOf } from '@/lib/problem';
import { KeyPad } from './KeyPad';

const ERRORS: Record<RedeemError, string> = {
  format: 'Enter all 10 digits.',
  notFound: 'Code not found.',
  expired: 'Code expired. Make a new one in the dashboard.',
};

export function BoothPairingScreen({ onPaired }: { onPaired: (p: LocalPairing) => void }) {
  // The desktop app locks the screen, and before pairing there is no staff PIN to leave it with.
  const app = electron();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await redeemCode(value);
      if (typeof res === 'string') {
        setError(ERRORS[res]);
        setCode('');
      } else {
        onPaired(res);
      }
    } catch (err) {
      setError(problemOf(err) === 'offline' ? 'No connection. Try again.' : 'Pairing failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const enter = (digits: string) => {
    if (busy) return;
    setError(null);
    setCode(digits);
    if (digits.length === 10) void submit(digits);
  };
  const press = (d: string) => enter(d === 'del' ? code.slice(0, -1) : (code + d).slice(0, 10));
  useDigitKeys(press, (pasted) => enter(pasted.slice(0, 10)));

  return (
    <section className="pop absolute inset-0 bg-stage text-stage-ink p-8 flex flex-col items-center justify-center gap-7">
      <div className="text-center grid gap-3">
        <h1 className="poster text-[5rem]">Pair this booth</h1>
        <p className="text-[1.5rem] font-medium">Dashboard → Photobox → Pair</p>
      </div>

      <div className="flex gap-2.5" aria-label="Pairing code">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`poster ${i === 5 ? 'ml-4 ' : ''}w-14 portrait:w-[3.4rem] h-[4.75rem] rounded-2xl grid place-items-center text-[2.75rem] tabular-nums ${i < code.length ? 'bg-white text-ink' : 'bg-stage-3'}`}>
            {code[i] ?? ''}
          </span>
        ))}
      </div>

      <p className="min-h-8 text-[1.4rem] font-medium" role="alert">
        {busy ? <Loader2 className="w-8 h-8 animate-spin" /> : error}
      </p>

      <KeyPad onPress={press} />
      {app && <HoldButton onHeld={() => void app.quitApp()}>Hold to exit</HoldButton>}
    </section>
  );
}
