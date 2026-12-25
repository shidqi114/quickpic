'use client';

import { useState } from 'react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { LetterKeys } from '@/components/ux/KeyPad';
import { MAX_NAME } from '@/lib/booth/transaction';
import { timeNow } from '@/lib/clock';
import type { SocialConsent, WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; body: string; handle: string; keep: string; share: string; note: string }> = {
  en: {
    title: 'Share your photo?',
    body: 'May we feature your photo on our Instagram and on the venue screen?',
    handle: '@handle, if we may tag you',
    keep: 'Keep private',
    share: 'Yes, share it',
    note: 'Your photos print either way.',
  },
  id: {
    title: 'Bagikan foto Anda?',
    body: 'Boleh kami tampilkan foto Anda di Instagram kami dan di layar venue?',
    handle: '@akun, jika boleh kami tandai',
    keep: 'Simpan privat',
    share: 'Ya, bagikan',
    note: 'Foto Anda tetap dicetak.',
  },
};

interface ConsentModalProps {
  language: WelcomeLanguage;
  onConfirmConsent: (consent: SocialConsent) => void;
  /** The owner's own question, from the dashboard. */
  body?: string;
  /** True when this session is printed. */
  prints: boolean;
  /** The guest's strip. */
  strip: React.ReactNode;
}

/** Loaded for one guest at a time, so the next one never sees this one's @handle. */
export function ConsentModal({ language, onConfirmConsent, body, prints, strip }: ConsentModalProps) {
  const copy = COPY[language];
  const [handle, setHandle] = useState('');
  const [typing, setTyping] = useState(false);
  const type = (value: string) => setHandle(value.slice(0, MAX_NAME));
  const answer = (granted: boolean) => onConfirmConsent({ granted, ...(granted ? { customerHandle: handle } : {}), timestamp: timeNow() });

  return (
    <Screen pop title={copy.title}>
      <div className="h-full grid gap-10 landscape:grid-rows-1 landscape:grid-cols-2 portrait:grid-rows-[minmax(0,1fr)_auto]">
        <div className={`min-h-0 min-w-0 ${typing ? 'grid gap-5 content-center justify-items-center portrait:order-last' : 'p-4'}`}>
          {typing ? (
            // A tap on a key must not take the cursor out of the field.
            <div className="contents" onPointerDown={(e) => e.preventDefault()}>
              <LetterKeys value={handle} onChange={type} signs="@._" />
            </div>
          ) : (
            <div className="h-full -rotate-2 drop-shadow-[0_1rem_2rem_rgb(0_0_0/0.35)]">{strip}</div>
          )}
        </div>

        <div className="flex flex-col justify-center gap-8 landscape:max-w-[34rem]">
          <p className="text-[1.75rem] leading-[1.3] font-medium">{body || copy.body}</p>
          <input
            id="consent-handle"
            type="text"
            inputMode="none"
            autoComplete="off"
            value={handle}
            onChange={(e) => type(e.target.value)}
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            placeholder={copy.handle}
            aria-label={copy.handle}
            className="h-16 px-5 rounded-2xl bg-white text-ink text-[1.5rem] placeholder:text-muted outline-0 focus:outline-[0.3rem] focus:outline-stage-ink/40"
          />
          <div className="flex flex-wrap gap-4">
            <PushButton className="flex-1" onClick={() => answer(false)}>
              {copy.keep}
            </PushButton>
            <PushButton tone="main" className="flex-1" onClick={() => answer(true)}>
              {copy.share}
            </PushButton>
          </div>
          {prints && <p className="text-[1.25rem] text-stage-muted">{copy.note}</p>}
        </div>
      </div>
    </Screen>
  );
}
