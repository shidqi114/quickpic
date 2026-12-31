'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { SessionClock } from '@/components/ux/SessionClock';
import { CODE_LENGTH } from '@/lib/booth/pickup';
import { findPickup, printOwed, type NoPickup } from '@/lib/booth/pickupRepo';
import { afterMiss, lockedFor, NO_LOCK, readLock, writeLock } from '@/lib/booth/pinLock';
import type { LocalPairing } from '@/lib/booth/pairing';
import type { BoothConfig } from '@/lib/booth/settings';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import { useLeftAlone } from '@/lib/booth/useLeftAlone';
import type { WelcomeLanguage } from '@/types/photobooth';
import { KeyPad } from './KeyPad';

const COPY = {
  en: {
    title: 'Collect your print',
    hint: 'Type the 8 digits from your phone or from the photobooth.',
    locked: (s: number) => `Too many tries. Try again in ${s}s.`,
    unknown: 'We can’t find this code. Check the digits, or try again in a few minutes.',
    used: (when: string) => `This print was already collected on ${when}.`,
    old: 'This code has expired.',
    elsewhere: 'This code only works on the photobooth that took your photos.',
    notOnline: 'Your strip has not arrived here yet. Try again in a few minutes.',
    offline: 'No internet right now. Try again in a moment. Your code still works.',
    sending: 'One moment.',
    printing: 'Your print is on its way.',
    failed: 'This printer has a problem too. Your code still works. Try another photobooth, or ask staff.',
    back: 'Back',
    done: 'Done',
    alt: 'Your photo strip',
    code: 'Code',
  },
  id: {
    title: 'Ambil cetakan Anda',
    hint: 'Ketik 8 angka dari HP Anda atau dari photobooth.',
    locked: (s: number) => `Terlalu banyak percobaan. Coba lagi dalam ${s} detik.`,
    unknown: 'Kode ini tidak ditemukan. Periksa angkanya, atau coba lagi beberapa menit lagi.',
    used: (when: string) => `Cetakan ini sudah diambil pada ${when}.`,
    old: 'Kode ini sudah kedaluwarsa.',
    elsewhere: 'Kode ini hanya berlaku di photobooth tempat Anda berfoto.',
    notOnline: 'Strip Anda belum sampai di sini. Coba lagi beberapa menit lagi.',
    offline: 'Sedang tidak ada internet. Coba lagi sebentar. Kode Anda tetap berlaku.',
    sending: 'Tunggu sebentar.',
    printing: 'Cetakan Anda segera keluar.',
    failed: 'Printer ini juga bermasalah. Kode Anda tetap berlaku. Coba photobooth lain, atau tanya staf.',
    back: 'Kembali',
    done: 'Selesai',
    alt: 'Strip foto Anda',
    code: 'Kode',
  },
};

const WAIT_SECONDS = 60;
/** The next guest is waiting. */
const DONE_SECONDS = 20;
/** Guessing codes locks this pad, not the staff's. */
const LOCK = 'quickpic_pickup_lock';

const moment = (at: number, language: WelcomeLanguage) =>
  new Date(at).toLocaleString(language === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** A guest whose print failed, here or on another booth, types the code and gets it. */
export function CollectPrint({ language, pairing, config, onBack }: { language: WelcomeLanguage; pairing: LocalPairing; config: BoothConfig; onBack: () => void }) {
  const copy = COPY[language];
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [wait, setWait] = useState(() => lockedFor(readLock(LOCK)));
  /** The print that was found, and whether the printer has it. */
  const [found, setFound] = useState<{ strip: string; state: 'sending' | 'printed' | 'failed' } | null>(null);
  const busy = useRef(false);
  const here = useRef(true);
  const waiting = found?.state === 'sending' || (code.length === CODE_LENGTH && !note);
  const patience = found ? DONE_SECONDS : WAIT_SECONDS;
  const left = useLeftAlone(!waiting, onBack, patience);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  useEffect(() => {
    if (!wait) return;
    const id = setInterval(() => setWait(lockedFor(readLock(LOCK))), 1000);
    return () => clearInterval(id);
  }, [wait]);

  const no = (why: NoPickup, at = 0) => {
    if (why === 'unknown') {
      const lock = afterMiss(readLock(LOCK));
      writeLock(lock, LOCK);
      setWait(lockedFor(lock));
    }
    setFound(null);
    setNote(why === 'used' ? copy.used(moment(at, language)) : copy[why]);
    setCode('');
  };

  const submit = async (typed: string) => {
    const owed = await findPickup(pairing, config, typed);
    if (!here.current) return;
    if ('no' in owed) return no(owed.no, owed.at);
    writeLock(NO_LOCK, LOCK);
    setFound({ strip: owed.strip, state: 'sending' });
    const printed = await printOwed(pairing, config, owed);
    if (!here.current) return;
    if (printed.ok) return setFound({ strip: owed.strip, state: 'printed' });
    if (printed.reason === 'used') return no('used', Date.now());
    if (printed.reason === 'offline') return no('offline');
    // A link to a picture that is gone, or doesn't load.
    if (printed.reason === 'image') return no('notOnline');
    setFound({ strip: owed.strip, state: 'failed' });
  };

  const enter = (digits: string) => {
    if (busy.current || found) return;
    if (lockedFor(readLock(LOCK))) return setWait(lockedFor(readLock(LOCK)));
    setNote('');
    setCode(digits);
    if (digits.length < CODE_LENGTH) return;
    busy.current = true;
    void submit(digits).finally(() => {
      busy.current = false;
    });
  };
  const press = (k: string) => enter(k === 'del' ? code.slice(0, -1) : (code + k).slice(0, CODE_LENGTH));
  useDigitKeys(press, (pasted) => enter(pasted.slice(0, CODE_LENGTH)));

  return (
    <>
      <Screen
        pop={found?.state === 'printed'}
        title={copy.title}
        back={!found && <PushButton onClick={onBack}>{copy.back}</PushButton>}
        next={
          found && (
            <PushButton tone="main" disabled={found.state === 'sending'} onClick={onBack}>
              {copy.done}
            </PushButton>
          )
        }
      >
        {found ? (
          <div className="h-full grid gap-10 items-center landscape:grid-rows-1 landscape:grid-cols-2 portrait:grid-rows-[minmax(0,1fr)_auto]">
            <div className="h-full min-h-0 p-3 grid place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={found.strip} alt={copy.alt} className="max-w-full max-h-full min-h-0 -rotate-2 shadow-[0_1rem_2.5rem_rgb(0_0_0/0.4)] animate-pop-in" />
            </div>
            <p role={found.state === 'failed' ? 'alert' : 'status'} className="max-w-[22ch] text-[2.25rem] leading-[1.2] font-semibold flex items-start gap-5">
              {found.state === 'sending' && <Loader2 className="w-11 h-11 shrink-0 animate-spin" />}
              {found.state === 'printed' ? copy.printing : copy[found.state]}
            </p>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-7">
            <div className="flex gap-2.5" role="group" aria-label={copy.code}>
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <span key={i} className={`poster ${i === CODE_LENGTH / 2 ? 'ml-4 ' : ''}w-14 portrait:w-[3.4rem] h-[4.75rem] rounded-2xl grid place-items-center text-[2.75rem] tabular-nums ${i < code.length ? 'bg-white text-ink' : 'bg-stage-3'}`}>
                  {code[i] ?? ''}
                </span>
              ))}
            </div>
            <div className="min-h-[4rem] max-w-[46rem] landscape:min-h-[2rem] landscape:max-w-[66rem] text-center text-[1.5rem] leading-[1.3] grid place-items-center">
              {waiting ? <Loader2 className="w-9 h-9 animate-spin" /> : wait > 0 ? <p role="alert">{copy.locked(wait)}</p> : note ? <p role="alert">{note}</p> : <p className="text-stage-muted">{copy.hint}</p>}
            </div>
            <KeyPad onPress={press} />
          </div>
        )}
      </Screen>
      {left !== null && <SessionClock left={left} total={patience} />}
    </>
  );
}
