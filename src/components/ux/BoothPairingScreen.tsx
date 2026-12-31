'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { HoldButton, PushButton, Tabs } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';
import { askToBePaired, type Shown } from '@/lib/booth/pairingRequest';
import { redeemCode, type LocalPairing, type RedeemError } from '@/lib/booth/repo';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import { setOperatorLang, useOperatorLang, type OperatorLang } from '@/lib/operatorLang';
import { problemOf } from '@/lib/problem';
import { dashboardHref } from '@/lib/routes';
import { KeyPad } from './KeyPad';

type Trouble = RedeemError | 'offline' | 'failed';

const WORDS: Record<OperatorLang, Record<Trouble | 'title' | 'browser' | 'again' | 'scan' | 'number' | 'type' | 'back' | 'where' | 'exit', string>> = {
  en: {
    title: 'Pair this booth',
    browser: 'Your browser has opened. Sign in there, and the booth goes on by itself.',
    again: 'Open the browser again',
    scan: 'Scan with your phone',
    number: 'Your phone shows this number too:',
    type: 'Type a code',
    back: 'Scan the QR code',
    where: 'Dashboard → Photobox → Pair',
    exit: 'Hold to exit',
    format: 'Enter all 10 digits.',
    notFound: 'Code not found.',
    expired: 'Code expired. Make a new one in the dashboard.',
    offline: 'No connection. Try again.',
    failed: 'Pairing failed. Try again.',
  },
  id: {
    title: 'Pasangkan photobox ini',
    browser: 'Browser sudah terbuka. Masuk di sana, lalu photobox lanjut sendiri.',
    again: 'Buka lagi browsernya',
    scan: 'Pindai dengan ponsel',
    number: 'Nomor ini juga muncul di ponsel:',
    type: 'Ketik kode',
    back: 'Pindai kode QR',
    where: 'Dashboard → Photobox → Pasangkan',
    exit: 'Tahan untuk keluar',
    format: 'Isi semua 10 angka.',
    notFound: 'Kode tidak ditemukan.',
    expired: 'Kode kedaluwarsa. Buat yang baru di dashboard.',
    offline: 'Tidak ada koneksi. Coba lagi.',
    failed: 'Gagal memasangkan. Coba lagi.',
  },
};

/** What to scan: the dashboard's page for a photobox that asks. */
const scanUrl = (id: string) => new URL(`${dashboardHref('/photobox/pair')}#ask=${id}`, window.location.origin).href;

/**
 * Three ways to pair: this computer's browser, right after installing the app; a phone that scans the QR code; and
 * ten digits typed by hand.
 */
export function BoothPairingScreen({ onPaired }: { onPaired: (p: LocalPairing) => void }) {
  // The desktop app locks the screen, and before pairing there is no staff PIN to leave it with.
  const app = electron();
  const lang = useOperatorLang();
  const words = WORDS[lang];
  const [code, setCode] = useState('');
  const [error, setError] = useState<Trouble | null>(null);
  const [busy, setBusy] = useState(false);
  const [browser, setBrowser] = useState(false);
  /** Goes up when somebody wants to see the browser again. */
  const [asked, setAsked] = useState(0);
  /** Null when there is nothing to scan. Undefined while that isn't known yet. */
  const [request, setRequest] = useState<Shown | null | undefined>(() => (app ? undefined : null));
  /** Somebody would rather type the code. */
  const [typing, setTyping] = useState(false);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await redeemCode(value);
      if (typeof res === 'string') {
        setError(res);
        setCode('');
      } else {
        onPaired(res);
      }
    } catch (err) {
      setError(problemOf(err) === 'offline' ? 'offline' : 'failed');
    } finally {
      setBusy(false);
    }
  };

  const enter = (digits: string) => {
    if (busy) return;
    setTyping(true);
    setError(null);
    setCode(digits);
    if (digits.length === 10) void submit(digits);
  };
  const press = (d: string) => enter(d === 'del' ? code.slice(0, -1) : (code + d).slice(0, 10));
  useDigitKeys(press, (pasted) => enter(pasted.slice(0, 10)));

  const arrived = useEffectEvent(enter);
  useEffect(() => void app?.isSettingUp?.().then(setBrowser, () => {}), [app]);
  // The dashboard may be open in this computer's browser.
  useEffect(() => {
    let gone = false;
    app?.pairHere?.(asked > 0).then(
      (found) => found && !gone && arrived(found),
      (err) => console.warn('Pairing through the browser failed:', err)
    );
    return () => {
      gone = true;
    };
  }, [app, asked]);
  // Only the app asks for a phone. Whoever opens this page in a browser would leave a request in the cloud each time.
  useEffect(() => (app ? askToBePaired(setRequest, (found) => arrived(found)) : undefined), [app]);

  const scan = request !== null && !typing;
  /** With something to scan, or a browser that has opened, the title stands beside it. */
  const beside = request !== null || browser;
  /** Whoever types the code has given up on the browser, unless there is nothing else to do. */
  const inBrowser = browser && !(typing && request);
  return (
    <section className="pop absolute inset-0 bg-stage text-stage-ink p-8 flex portrait:flex-col items-center justify-center gap-x-[min(6rem,7vw)] gap-y-10">
      <div className="absolute right-8 top-8">
        <Tabs
          value={lang}
          options={[
            ['en', 'EN'],
            ['id', 'ID'],
          ]}
          onChange={setOperatorLang}
        />
      </div>

      {beside && (
        <div className="max-w-[32rem] grid gap-7 justify-items-start portrait:justify-items-center portrait:text-center">
          <h1 className="poster text-[5rem]">{words.title}</h1>
          {inBrowser && <p className="text-[1.75rem] font-medium">{words.browser}</p>}
          <div className="flex flex-wrap gap-4 portrait:justify-center">
            {inBrowser && <PushButton onClick={() => setAsked((n) => n + 1)}>{words.again}</PushButton>}
            {request && <PushButton onClick={() => setTyping(!typing)}>{typing ? words.back : words.type}</PushButton>}
          </div>
        </div>
      )}

      {scan ? (
        <div className="shrink-0 grid gap-4 justify-items-center text-center whitespace-nowrap">
          <h2 className="text-[2rem] font-semibold">{words.scan}</h2>
          <span className="w-[19.5rem] h-[19.5rem] rounded-3xl bg-white text-ink grid place-items-center">
            {request ? <QRCodeSVG value={scanUrl(request.id)} size={256} className="block w-[17rem] h-[17rem]" /> : <Loader2 className="w-10 h-10 animate-spin" />}
          </span>
          <p className="mt-2 text-[1.5rem] font-medium">{words.number}</p>
          <p className="min-h-[4rem] poster text-[4rem] tabular-nums tracking-[0.08em]">{request?.number}</p>
        </div>
      ) : (
        <div className="shrink-0 grid gap-6 justify-items-center text-center">
          {!beside && <h1 className="poster text-[4.5rem]">{words.title}</h1>}
          <p className="text-[1.5rem] font-medium">{words.where}</p>
          <div className="flex gap-2.5" aria-label="Pairing code">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className={`poster ${i === 5 ? 'ml-4 ' : ''}w-[min(3.5rem,4.4vw)] portrait:w-[3.4rem] h-[4.75rem] rounded-2xl grid place-items-center text-[2.75rem] tabular-nums ${i < code.length ? 'bg-white text-ink' : 'bg-stage-3'}`}>
                {code[i] ?? ''}
              </span>
            ))}
          </div>
          <p className="min-h-8 text-[1.4rem] font-medium" role="alert">
            {busy ? <Loader2 className="w-8 h-8 animate-spin" /> : error && words[error]}
          </p>
          <KeyPad onPress={press} />
        </div>
      )}

      {app && <HoldButton onHeld={() => void app.quitApp()}>{words.exit}</HoldButton>}
    </section>
  );
}
