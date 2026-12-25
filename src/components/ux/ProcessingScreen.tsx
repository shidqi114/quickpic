'use client';

import type { WelcomeLanguage } from '@/types/photobooth';

export type ProcessingStage = 'compose' | 'print' | 'upload';

const COPY: Record<WelcomeLanguage, Record<ProcessingStage, string>> = {
  en: { compose: 'Making your photos', print: 'Printing', upload: 'Almost there' },
  id: { compose: 'Menyiapkan foto', print: 'Mencetak', upload: 'Sedikit lagi' },
};

interface ProcessingScreenProps {
  stage: ProcessingStage;
  language: WelcomeLanguage;
  /** Strips are printed, so the picture comes out of a slot. */
  prints: boolean;
  /** Width / height of the strip. */
  aspect: number;
  strip: React.ReactNode;
}

export function ProcessingScreen({ stage, language, prints, aspect, strip }: ProcessingScreenProps) {
  const text = COPY[language][stage];
  return (
    <section className="pop absolute inset-0 bg-stage text-stage-ink grid landscape:grid-cols-2 portrait:grid-rows-[auto_minmax(0,1fr)] items-center justify-items-center gap-8 p-8">
      <h1 role="status" className="poster text-[6rem] portrait:text-[5rem] max-w-[9ch] portrait:max-w-none portrait:pt-20 text-center landscape:text-left">
        <span key={text} className="block animate-pop-in">
          {text}
        </span>
      </h1>
      <div className="[--tall:36rem] portrait:[--tall:56rem] h-full min-h-0 grid grid-rows-[auto_minmax(0,1fr)] justify-items-center" style={{ width: `min(100%, calc(${aspect} * var(--tall) + 5rem))` }}>
        {prints ? (
          <>
            <div className="relative z-10 w-full h-6 rounded-full bg-black/80 shadow-[0_0.4rem_1rem_rgb(0_0_0/0.35)]" />
            <div className="-mt-3 w-full px-10 overflow-hidden min-h-0 h-full">
              <div className="h-full animate-print">{strip}</div>
            </div>
          </>
        ) : (
          <div className="row-span-2 w-full h-full p-6 -rotate-2 animate-pop-in">{strip}</div>
        )}
      </div>
    </section>
  );
}
