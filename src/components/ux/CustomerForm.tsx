'use client';

import { useState } from 'react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { MAX_NAME, validateCustomer, type Customer } from '@/lib/booth/transaction';
import type { WelcomeLanguage } from '@/types/photobooth';
import { KeyPad, LetterKeys } from './KeyPad';

const COPY: Record<WelcomeLanguage, { title: string; name: string; wa: string; waBad: string; next: string; back: string }> = {
  en: { title: 'Your details', name: 'Name (optional)', wa: 'WhatsApp number', waBad: 'Enter a valid number', next: 'Next', back: 'Back' },
  id: { title: 'Data Anda', name: 'Nama (opsional)', wa: 'Nomor WhatsApp', waBad: 'Masukkan nomor yang valid', next: 'Lanjut', back: 'Kembali' },
};

/** Shown before payment when the booth collects customer details. */
export function CustomerForm({ language, typed, onSubmit, onBack }: {
  language: WelcomeLanguage;
  /** What this guest typed before, when they come back from the payment. */
  typed: Customer | null;
  onSubmit: (c: Customer) => void;
  onBack: () => void;
}) {
  const copy = COPY[language];
  const [at, setAt] = useState<'wa' | 'name'>('wa');
  const [name, setName] = useState(typed?.name ?? '');
  const [wa, setNumber] = useState(typed?.whatsapp ?? '');
  const [bad, setBad] = useState(false);
  const setWa = (value: string) => {
    setNumber(value.slice(0, 20));
    setBad(false);
  };
  const typeName = (value: string) => setName(value.slice(0, MAX_NAME));
  const field = (id: typeof at, label: string, value: string, onChange: (v: string) => void) => (
    <label className="grid gap-3 text-[1.4rem] font-medium">
      {label}
      <input
        autoFocus={id === 'wa'}
        value={value}
        inputMode="none"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setAt(id)}
        className={`w-full h-20 px-6 rounded-2xl bg-white text-ink text-[2rem] font-semibold outline-0 ${at === id ? 'outline-[0.3rem] outline-accent' : ''}`}
      />
    </label>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const r = validateCustomer(name, wa);
        if (r.ok) onSubmit(r.customer);
        else setBad(true);
      }}
    >
      <Screen
        title={copy.title}
        back={<PushButton onClick={onBack}>{copy.back}</PushButton>}
        next={
          <PushButton type="submit" tone="main">
            {copy.next}
          </PushButton>
        }
      >
        <div className="h-full grid gap-10 landscape:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] portrait:content-center items-center">
          <div className="grid gap-7">
            {field('wa', copy.wa, wa, setWa)}
            {bad && (
              <p role="alert" className="-mt-3 text-[1.4rem]">
                {copy.waBad}
              </p>
            )}
            {field('name', copy.name, name, typeName)}
          </div>
          {/* A tap on a key must not take the cursor out of the field. */}
          <div className="grid justify-items-center" onPointerDown={(e) => e.preventDefault()}>
            {at === 'wa' ? <KeyPad left="+" onPress={(k) => setWa(k === 'del' ? wa.slice(0, -1) : wa + k)} /> : <LetterKeys value={name} onChange={typeName} caps="words" />}
          </div>
        </div>
      </Screen>
    </form>
  );
}
