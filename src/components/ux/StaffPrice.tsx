'use client';

import { useState } from 'react';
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
      <p role="status" className="text-[clamp(40px,5vw,72px)] leading-none font-semibold tracking-[-0.03em] tabular-nums">
        {rupiah(price)}
      </p>
      <KeyPad left="000" onPress={press} />
      <div className="w-[312px] grid gap-3">
        <button
          type="button"
          disabled={price < MIN_PRICE}
          onClick={() => onPaid(price, who)}
          className="h-16 rounded bg-accent hover:bg-accent-press text-white text-[20px] font-medium cursor-pointer active:translate-y-px disabled:opacity-40 disabled:cursor-default"
        >
          {copy[action]}
        </button>
        {onSkip && (!who || who.canBypass) && (
          <button type="button" onClick={() => onSkip(price, who)} className="h-11 text-[16px] text-stage-muted underline underline-offset-4 cursor-pointer hover:text-stage-ink">
            {copy.skip}
          </button>
        )}
      </div>
    </PadScreen>
  );
}

/** The payment step where the booth shows no price. The pad stays closed until a User opens it: a guest's wrong tries would lock it. */
export function PayStaff({ language = 'en', onBack, ...pad }: Omit<StaffPriceProps, 'action' | 'onCancel'> & { onBack: () => void }) {
  const copy = COPY[language];
  const [typing, setTyping] = useState(false);
  if (typing) return <StaffPrice {...pad} language={language} action="start" onCancel={() => setTyping(false)} />;
  const button = 'h-16 px-8 rounded border border-stage-line bg-stage-2 hover:bg-stage-3 text-[20px] font-medium cursor-pointer';
  return (
    <div className="fixed inset-0 z-50 bg-stage text-stage-ink font-display flex flex-col items-center justify-center gap-10 px-6 text-center select-none">
      <h2 className="max-w-[16ch] text-[clamp(32px,3.4vw,56px)] leading-[1.05] font-semibold tracking-[-0.03em]">{copy.pay}</h2>
      <div className="flex gap-3">
        <button type="button" onClick={onBack} className={button}>
          {copy.back}
        </button>
        <button type="button" onClick={() => setTyping(true)} className={button}>
          {copy.pin}
        </button>
      </div>
    </div>
  );
}
