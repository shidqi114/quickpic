'use client';

import React, { useState } from 'react';
import { validateCustomer, type Customer } from '@/lib/booth/transaction';
import type { WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; name: string; wa: string; waBad: string; next: string; back: string }> = {
  en: { title: 'Your details', name: 'Name (optional)', wa: 'WhatsApp number', waBad: 'Enter a valid number', next: 'Continue', back: 'Back' },
  id: { title: 'Data Anda', name: 'Nama (opsional)', wa: 'Nomor WhatsApp', waBad: 'Masukkan nomor yang valid', next: 'Lanjut', back: 'Kembali' },
};

/** Shown before payment when the booth collects customer details. */
export function CustomerForm({ language, onSubmit, onBack }: { language: WelcomeLanguage; onSubmit: (c: Customer) => void; onBack: () => void }) {
  const copy = COPY[language];
  const [name, setName] = useState('');
  const [wa, setWa] = useState('');
  const [bad, setBad] = useState(false);
  const field = 'h-[64px] px-4 rounded border border-stage-line bg-stage-2 text-stage-ink text-[24px] w-full';
  return (
    <form
      className="fixed inset-0 z-50 bg-stage text-stage-ink font-display grid place-items-center px-6"
      onSubmit={(e) => {
        e.preventDefault();
        const r = validateCustomer(name, wa);
        if (r.ok) onSubmit(r.customer);
        else setBad(true);
      }}
    >
      <div className="grid gap-5 w-full max-w-[560px]">
        <h1 className="text-[clamp(32px,3.4vw,56px)] font-semibold tracking-[-0.03em]">{copy.title}</h1>
        <label className="grid gap-2 text-[18px] text-stage-muted">
          {copy.name}
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={field} />
        </label>
        <label className="grid gap-2 text-[18px] text-stage-muted">
          {copy.wa}
          <input
            autoFocus
            value={wa}
            inputMode="tel"
            autoComplete="off"
            onChange={(e) => {
              setWa(e.target.value);
              setBad(false);
            }}
            className={`${field} ${bad ? 'border-negative' : ''}`}
          />
          {bad && <span className="text-[16px] text-negative">{copy.waBad}</span>}
        </label>
        <div className="flex gap-3 justify-end pt-2">
          <button type="button" onClick={onBack} className="h-[64px] px-8 rounded border border-stage-line text-[20px] font-medium cursor-pointer hover:bg-stage-2">
            {copy.back}
          </button>
          <button type="submit" className="h-[64px] px-10 rounded bg-accent hover:bg-accent-press text-white text-[20px] font-medium cursor-pointer">
            {copy.next}
          </button>
        </div>
      </div>
    </form>
  );
}
