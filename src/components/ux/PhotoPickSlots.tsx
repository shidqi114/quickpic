'use client';

import { useState } from 'react';
import { ListOrdered, Shuffle, Sparkles } from 'lucide-react';
import { FramePreview } from '@/components/ui/FramePreview';
import { PhotoGrid, Print, PushButton, Screen, TILE } from '@/components/ui/kiosk';
import { fillOrder, windowPhotos, type Fill } from '@/lib/booth/frames';
import { takenShots } from '@/lib/booth/timeout';
import { useSharpest } from '@/lib/booth/useSharpest';
import type { FrameTemplate, SlotAdjustment, StripFooter, WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; order: string; shuffle: string; sharpest: string; pose: (n: number) => string; frame: string; retake: string; next: string }> = {
  en: { title: 'Pick your photos', order: 'In order', shuffle: 'Shuffle', sharpest: 'Sharpest', pose: (n) => `Photo ${n}`, frame: 'Change frame', retake: 'Retake photos', next: 'Next' },
  id: { title: 'Pilih foto', order: 'Berurutan', shuffle: 'Acak', sharpest: 'Paling tajam', pose: (n) => `Foto ${n}`, frame: 'Ganti bingkai', retake: 'Foto ulang', next: 'Lanjut' },
};

interface PhotoPickSlotsProps {
  language: WelcomeLanguage;
  photos: (string | null)[];
  template: FrameTemplate;
  adjustments: Record<string, SlotAdjustment>;
  onPlace: (slotId: string, photoIndex: number) => void;
  /** Puts these photos in the windows, one after the other. */
  onFill: (photos: number[]) => void;
  footer: StripFooter;
  /** True when the camera comes before this screen, false when it is the frames. */
  afterCamera: boolean;
  /** Marks the sharpest photo, and offers to fill the windows with the sharpest. */
  smartPick: boolean;
  /** The first photo is an old one: it stays in the first window. */
  hasOldPhoto: boolean;
  onBack: () => void;
  onNext: () => void;
}

/** The strip with its windows, and all photos to put in them. A photo goes in the marked window, and the next window is marked. */
export function PhotoPickSlots({ language, photos, template, adjustments, onPlace, onFill, footer, afterCamera, smartPick, hasOldPhoto, onBack, onNext }: PhotoPickSlotsProps) {
  const copy = COPY[language];
  const windows = template.slots.map((s) => s.id);
  const [at, setAt] = useState(0);
  const taken = takenShots(photos);
  const pinned = hasOldPhoto ? 1 : 0;
  const sharpest = useSharpest(photos, smartPick).filter((i) => i >= pinned);
  const fill = (how: Fill) => onFill(fillOrder(how, taken, windows.length, { pinned, sharpest }));

  return (
    <Screen
      title={copy.title}
      back={<PushButton onClick={onBack}>{afterCamera ? copy.retake : copy.frame}</PushButton>}
      next={
        <PushButton tone="main" onClick={onNext}>
          {copy.next}
        </PushButton>
      }
    >
      <div className="h-full grid gap-8 landscape:grid-rows-1 landscape:grid-cols-[24rem_minmax(0,1fr)] portrait:grid-rows-[33rem_minmax(0,1fr)]">
        <div className="min-h-0 p-2">
          <FramePreview template={template} photos={windowPhotos(windows, adjustments, photos)} footer={footer} selectedSlotId={windows[at]} showNumbers onSlotClick={(id) => setAt(windows.indexOf(id))} />
        </div>
        <div className="min-h-0 flex flex-col gap-6">
          <div className="flex-1 min-h-0">
            <PhotoGrid count={taken.length}>
              {taken.map((index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`${copy.pose(index + 1)}${index === sharpest[0] ? `, ${copy.sharpest}` : ''}`}
                  onClick={() => {
                    onPlace(windows[at], index);
                    setAt((at + 1) % windows.length);
                  }}
                  className={`${TILE} active:scale-95 transition-transform`}
                >
                  <Print src={photos[index]!} index={index}>
                    {index === sharpest[0] && (
                      <span className="absolute top-2 right-2 poster h-10 px-3 rounded-full bg-white text-ink text-[1.25rem] flex items-center gap-1.5">
                        <Sparkles className="w-5 h-5" /> {copy.sharpest}
                      </span>
                    )}
                    <span className="absolute top-2 left-2 flex gap-1.5">
                      {windows.map(
                        (id, n) =>
                          adjustments[id]?.photoIndex === index && (
                            <span key={id} className="poster w-10 h-10 rounded-full bg-accent text-accent-ink text-[1.5rem] grid place-items-center">
                              {n + 1}
                            </span>
                          )
                      )}
                    </span>
                  </Print>
                </button>
              ))}
            </PhotoGrid>
          </div>
          {taken.length > 1 && (
            <div className="flex flex-wrap justify-center gap-4">
              {sharpest.length > 1 && (
                <PushButton className="h-14 text-[1.25rem]" onClick={() => fill('sharpest')}>
                  <Sparkles className="w-6 h-6" /> {copy.sharpest}
                </PushButton>
              )}
              <PushButton className="h-14 text-[1.25rem]" onClick={() => fill('order')}>
                <ListOrdered className="w-6 h-6" /> {copy.order}
              </PushButton>
              <PushButton className="h-14 text-[1.25rem]" onClick={() => fill('shuffle')}>
                <Shuffle className="w-6 h-6" /> {copy.shuffle}
              </PushButton>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
