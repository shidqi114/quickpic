'use client';

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { FramePreview } from '@/components/ui/FramePreview';
import { PushButton, Screen, Tabs } from '@/components/ui/kiosk';
import { categoryName, frameCategories, framesIn, previewPhotos } from '@/lib/booth/frames';
import type { FrameTemplate, StripFooter, WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; all: string; back: string; next: string; retake: string }> = {
  en: { title: 'Pick a frame', all: 'All', back: 'Back', next: 'Next', retake: 'Retake photos' },
  id: { title: 'Pilih bingkai', all: 'Semua', back: 'Kembali', next: 'Lanjut', retake: 'Foto ulang' },
};

const ALL = '';

interface FramePickerProps {
  language: WelcomeLanguage;
  frames: FrameTemplate[];
  selectedId: string;
  photos: (string | null)[];
  footer: StripFooter;
  onPick: (frame: FrameTemplate) => void;
  /** Left out when there is no way back, as after paying. */
  onBack?: () => void;
}

export function FramePicker({ language, frames, selectedId, photos, footer, onPick, onBack }: FramePickerProps) {
  const copy = COPY[language];
  const categories = useMemo(() => frameCategories(frames), [frames]);
  const [category, setCategory] = useState(ALL);
  const [pickedId, setPickedId] = useState(selectedId);
  const picked = frames.find((f) => f.id === pickedId) ?? frames[0];

  return (
    <Screen
      title={copy.title}
      tools={categories.length > 1 && <Tabs value={category} options={[[ALL, copy.all], ...categories.map((c): [string, string] => [c, categoryName(c, language)])]} onChange={setCategory} />}
      back={onBack && <PushButton onClick={onBack}>{photos.some(Boolean) ? copy.retake : copy.back}</PushButton>}
      next={
        <PushButton tone="main" onClick={() => onPick(picked)}>
          {copy.next}
        </PushButton>
      }
    >
      <div className="h-full grid gap-8 landscape:grid-rows-1 landscape:grid-cols-[24rem_minmax(0,1fr)] portrait:grid-rows-[33rem_minmax(0,1fr)]">
        <div key={picked.id} className="min-h-0 animate-pop-in">
          <FramePreview template={picked} photos={previewPhotos(picked.slots.length, photos)} footer={footer} />
        </div>
        <div className="min-h-0 -m-2 p-2 overflow-y-auto grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-4 content-start">
          {framesIn(frames, category || null).map((frame) => {
            const on = frame.id === picked.id;
            return (
              <button
                key={frame.id}
                type="button"
                onClick={() => setPickedId(frame.id)}
                aria-pressed={on}
                className={`relative h-[19rem] p-4 rounded-3xl flex flex-col gap-3 cursor-pointer ${on ? 'bg-stage-ink text-stage' : 'bg-stage-2'}`}
              >
                <span className="flex-1 min-h-0">
                  <FramePreview template={frame} photos={previewPhotos(frame.slots.length, photos)} />
                </span>
                <span className="text-[1.15rem] leading-tight font-medium line-clamp-2">{frame.name}</span>
                {on && (
                  <span className="absolute top-3 right-3 w-10 h-10 rounded-full bg-accent text-accent-ink grid place-items-center">
                    <Check className="w-6 h-6" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </Screen>
  );
}
