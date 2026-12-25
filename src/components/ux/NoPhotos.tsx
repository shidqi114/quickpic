'use client';

import { PushButton, Screen } from '@/components/ui/kiosk';
import type { WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; staff: string; done: string }> = {
  en: { title: 'No photos were taken', staff: 'Please call staff.', done: 'Done' },
  id: { title: 'Tidak ada foto yang diambil', staff: 'Silakan panggil staf.', done: 'Selesai' },
};

/** A paid session that ended without a picture from the camera. */
export function NoPhotos({ language, onDone }: { language: WelcomeLanguage; onDone: () => void }) {
  const copy = COPY[language];
  return (
    <Screen
      pop
      title={copy.title}
      next={
        <PushButton tone="main" onClick={onDone}>
          {copy.done}
        </PushButton>
      }
    >
      <p role="alert" className="h-full grid place-items-center text-center text-[2rem] font-medium">
        {copy.staff}
      </p>
    </Screen>
  );
}
