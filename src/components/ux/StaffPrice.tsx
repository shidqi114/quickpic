'use client';

import { useState } from 'react';
import { Banknote } from 'lucide-react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { rupiah } from '@/lib/booth/pricing';
import { MAX_PRICE } from '@/lib/booth/settings';
import type { StaffMember } from '@/lib/booth/staff';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import type { WelcomeLanguage } from '@/types/photobooth';
import { KeyPad, PadScreen } from './KeyPad';
import { StaffPinPad } from './StaffAccess';

/** Catches 35 typed for 35.000. */
const MIN_PRICE = 1000;

const COPY = {
  en: { pay: 'Pay our staff to start', pin: 'Staff PIN', back: 'Back', price: 'Price', skip: 'Skip payment', start: 'Start', save: 'Save', print: 'Print' },
  id: { pay: 'Bayar ke staf kami untuk mulai', pin: 'PIN staf', back: 'Kembali', price: 'Harga', skip: 'Lewati pembayaran', start: 'Mulai', save: 'Simpan', print: 'Cetak' },
};

interface StaffPriceProps {
  language?: WelcomeLanguage;
  /** What happens once the price is typed. */
  action: 'start' | 'save' | 'print';
  pin: string;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  /** `who` is null for the booth's own PIN. */
  onPaid: (price: number, who: StaffMember | null) => void;
  /** Offered to Users with the Bypass switch. The price is 0 when none was typed. */
  onSkip?: (price: number, who: StaffMember | null) => void;
  onCancel: () => void;
}

/** A User types the price a guest paid them: first their PIN, then the amount. */
export function StaffPrice({ pin, staff, reloadStaff, ...pad }: StaffPriceProps) {
  const [who, setWho] = useState<StaffMember | null>();
  if (who === undefined) {
    return <StaffPinPad language={pad.language} pin={pin} staff={staff} reloadStaff={reloadStaff} onSuccess={setWho} onCancel={pad.onCancel} />;
  }
  return <PricePad {...pad} who={who} />;
}

function PricePad({ language = 'en', action, who, onPaid, onSkip, onCancel }: Omit<StaffPriceProps, 'pin' | 'staff' | 'reloadStaff'> & { who: StaffMember | null }) {
  const copy = COPY[language];
  const [price, setPrice] = useState(0);
  const press = (key: string) =>
    setPrice((now) => {
      const next = key === 'del' ? Math.floor(now / 10) : Number(`${now}${key}`);
      return next > MAX_PRICE ? now : next;
    });
  useDigitKeys(press);
  return (
    <PadScreen title={copy.price} onClose={onCancel}>
      <p role="status" className="poster text-[4.5rem] tabular-nums">
        {rupiah(price)}
      </p>
      <KeyPad left="000" onPress={press} />
      <div className="flex gap-4">
        {onSkip && (!who || who.canBypass) && <PushButton onClick={() => onSkip(price, who)}>{copy.skip}</PushButton>}
        <PushButton tone="main" disabled={price < MIN_PRICE} onClick={() => onPaid(price, who)} className="min-w-[12rem]">
          {copy[action]}
        </PushButton>
      </div>
    </PadScreen>
  );
}

/** The payment step where the booth shows no price. The pad stays closed until a User opens it: a guest's wrong tries would lock it. */
export function PayStaff({ language = 'en', onBack, ...pad }: Omit<StaffPriceProps, 'action' | 'onCancel'> & { onBack: () => void }) {
  const copy = COPY[language];
  const [typing, setTyping] = useState(false);
  if (typing) return <StaffPrice {...pad} language={language} action="start" onCancel={() => setTyping(false)} />;
  return (
    <Screen
      pop
      title=""
      back={<PushButton onClick={onBack}>{copy.back}</PushButton>}
      next={
        <PushButton tone="main" onClick={() => setTyping(true)}>
          {copy.pin}
        </PushButton>
      }
    >
      <div className="h-full flex flex-col items-center justify-center gap-8 text-center">
        <Banknote className="w-36 h-36 -rotate-6 animate-pop-in" strokeWidth={1.25} />
        <h1 className="poster text-[6.5rem] portrait:text-[5rem] max-w-[13ch]">{copy.pay}</h1>
      </div>
    </Screen>
  );
}
