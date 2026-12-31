import { Loader2 } from 'lucide-react';
import type { WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, string> = {
  en: 'One moment. We are fixing this photobooth.',
  id: 'Sebentar. Photobooth ini sedang kami perbaiki.',
};

/** Covers the start screen while the photobox does what the dashboard asked for, so that no guest starts meanwhile. */
export function Repairing({ language }: { language: WelcomeLanguage }) {
  return (
    <section role="status" className="pop absolute inset-0 z-[100] bg-stage text-stage-ink p-8 grid place-content-center justify-items-center gap-10 text-center">
      <Loader2 className="w-16 h-16 animate-spin" />
      <p className="max-w-[22ch] text-[2.5rem] leading-[1.2] font-semibold">{COPY[language]}</p>
    </section>
  );
}
