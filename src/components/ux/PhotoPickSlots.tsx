'use client';

import { useState } from 'react';
import { ListOrdered, Shuffle } from 'lucide-react';
import { FramePreview } from '@/components/ui/FramePreview';
import { PhotoGrid, Print, PushButton, Screen, TILE } from '@/components/ui/kiosk';
import { windowPhotos } from '@/lib/booth/frames';
import type { FrameTemplate, SlotAdjustment, StripFooter, WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; order: string; shuffle: string; pose: (n: number) => string; frame: string; retake: string; next: string }> = {
  en: { title: 'Pick your photos', order: 'In order', shuffle: 'Shuffle', pose: (n) => `Photo ${n}`, frame: 'Change frame', retake: 'Retake photos', next: 'Next' },
  id: { title: 'Pilih foto', order: 'Berurutan', shuffle: 'Acak', pose: (n) => `Foto ${n}`, frame: 'Ganti bingkai', retake: 'Foto ulang', next: 'Lanjut' },
};

interface PhotoPickSlotsProps {
  language: WelcomeLanguage;
  photos: (string | null)[];
  template: FrameTemplate;
  adjustments: Record<string, SlotAdjustment>;
  onPlace: (slotId: string, photoIndex: number) => void;
  onFill: (how: 'order' | 'shuffle') => void;
  footer: StripFooter;
  /** True when the camera comes before this screen, false when it is the frames. */
  afterCamera: boolean;
  onBack: () => void;
  onNext: () => void;
}

/** The strip with its windows, and all photos to put in them. A photo goes in the marked window, and the next window is marked. */
export function PhotoPickSlots({ language, photos, template, adjustments, onPlace, onFill, footer, afterCamera, onBack, onNext }: PhotoPickSlotsProps) {
  const copy = COPY[language];
  const windows = template.slots.map((s) => s.id);
  const [at, setAt] = useState(0);
  const taken = photos.flatMap((photo, index) => (photo ? [{ photo, index }] : []));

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
              {taken.map(({ photo, index }) => (
                <button
                  key={index}
                  type="button"
                  aria-label={copy.pose(index + 1)}
                  onClick={() => {
                    onPlace(windows[at], index);
                    setAt((at + 1) % windows.length);
                  }}
                  className={`${TILE} active:scale-95 transition-transform`}
                >
                  <Print src={photo} index={index}>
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
            <div className="flex justify-center gap-4">
              <PushButton className="h-14 text-[1.25rem]" onClick={() => onFill('order')}>
                <ListOrdered className="w-6 h-6" /> {copy.order}
              </PushButton>
              <PushButton className="h-14 text-[1.25rem]" onClick={() => onFill('shuffle')}>
                <Shuffle className="w-6 h-6" /> {copy.shuffle}
              </PushButton>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
