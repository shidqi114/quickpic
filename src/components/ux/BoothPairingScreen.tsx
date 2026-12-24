'use client';

import { useState } from 'react';
import { Delete, Loader2 } from 'lucide-react';
import { redeemCode, type LocalPairing, type RedeemError } from '@/lib/booth/repo';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import { problemOf } from '@/lib/problem';

const ERRORS: Record<RedeemError, string> = {
  format: 'Enter all 10 digits.',
  notFound: 'Code not found.',
  expired: 'Code expired. Make a new one in the dashboard.',
};

export function BoothPairingScreen({ onPaired }: { onPaired: (p: LocalPairing) => void }) {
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
    <main className="min-h-screen bg-stage text-stage-ink font-display flex flex-col items-center justify-center gap-8 p-6 select-none">
      <div className="text-center space-y-2">
        <h1 className="text-[32px] font-semibold">Pair this booth</h1>
        <p className="text-[16px] text-stage-muted">Dashboard → Photobox → Pair</p>
      </div>

      <div className="flex gap-2" aria-label="Pairing code">
        {Array.from({ length: 10 }, (_, i) => (
          <div
            key={i}
            className={`${i === 5 ? 'ml-3 ' : ''}w-11 h-14 rounded border flex items-center justify-center text-[28px] font-semibold tabular-nums ${
              i === code.length && !busy ? 'border-accent' : 'border-stage-line'
            } bg-stage-2`}
          >
            {code[i] ?? ''}
          </div>
        ))}
      </div>

      <p className="h-6 text-[16px] text-negative" role="alert">
        {busy ? <Loader2 className="w-5 h-5 animate-spin text-stage-muted" /> : error}
      </p>

      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => press(k)}
              aria-label={k === 'del' ? 'Delete' : k}
              className="w-24 h-[64px] rounded bg-stage-2 hover:bg-stage-3 border border-stage-line text-[24px] font-medium flex items-center justify-center cursor-pointer"
            >
              {k === 'del' ? <Delete className="w-6 h-6" /> : k}
            </button>
          )
        )}
      </div>
    </main>
  );
}
