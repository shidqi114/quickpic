'use client';

import React from 'react';
import { WelcomeLanguage } from '@/types/photobooth';

export type ProcessingStage = 'compose' | 'print' | 'upload';

const COPY: Record<WelcomeLanguage, Record<ProcessingStage, string>> = {
  en: { compose: 'Making your photos', print: 'Printing', upload: 'Uploading' },
  id: { compose: 'Menyiapkan foto', print: 'Mencetak', upload: 'Mengunggah' },
};

const ORDER: ProcessingStage[] = ['compose', 'print', 'upload'];

export function ProcessingScreen({
  stage,
  steps = ORDER,
  language = 'en',
}: {
  stage: ProcessingStage;
  steps?: ProcessingStage[];
  language?: WelcomeLanguage;
}) {
  const copy = COPY[language];
  const at = steps.indexOf(stage);
  return (
    <div className="fixed inset-0 z-50 bg-stage text-stage-ink font-display select-none grid place-items-center p-8">
      <div className="w-full max-w-[560px] grid gap-8">
        <h2 className="text-[clamp(36px,3.4vw,56px)] leading-none font-semibold tracking-[-0.03em]">{copy[stage]}</h2>
        <div className="h-1 rounded bg-stage-3 overflow-hidden" role="progressbar" aria-label={copy[stage]}>
          <div className="h-full w-2/5 bg-accent animate-line" />
        </div>
        <ol className="flex gap-6 text-[17px]">
          {steps.map((s, i) => (
            <li key={s} className={i <= at ? 'text-stage-ink' : 'text-stage-muted'}>
              {copy[s]}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
