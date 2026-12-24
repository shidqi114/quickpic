'use client';

import React, { useState } from 'react';
import type { FrameTemplate, SlotAdjustment, StripFooter, WelcomeLanguage } from '@/types/photobooth';
import { FramePreview } from '@/components/ui/FramePreview';
import { allSlotsFilled, nextEmptySlot, slotFilled } from '@/lib/booth/frames';

const COPY: Record<WelcomeLanguage, {
  title: string;
  hint: string;
  autoFill: string;
  remove: string;
  empty: string;
  pose: (n: number) => string;
  slot: (n: number) => string;
  changeFrame: string;
  retake: string;
  next: string;
}> = {
  en: {
    title: 'Pick a photo for each window',
    hint: 'Tap a window, then a photo.',
    autoFill: 'Fill in order',
    remove: 'Remove',
    empty: 'Empty',
    pose: (n) => `Pose ${n}`,
    slot: (n) => `Window ${n}`,
    changeFrame: 'Change frame',
    retake: 'Retake photos',
    next: 'NEXT',
  },
  id: {
    title: 'Pilih foto untuk setiap jendela',
    hint: 'Ketuk jendela, lalu foto.',
    autoFill: 'Isi berurutan',
    remove: 'Hapus',
    empty: 'Kosong',
    pose: (n) => `Pose ${n}`,
    slot: (n) => `Jendela ${n}`,
    changeFrame: 'Ganti bingkai',
    retake: 'Foto ulang',
    next: 'LANJUT',
  },
};

interface PhotoPickSlotsProps {
  language?: WelcomeLanguage;
  capturedPhotos: string[];
  template: FrameTemplate;
  slotAdjustments: Record<string, SlotAdjustment>;
  onUpdateSlotPhoto: (slotId: string, photoIndex: number) => void;
  onAutoFillInOrder: () => void;
  onProceedToEditor: () => void;
  /** True when the camera comes before this screen, false when it is the frames. */
  afterCamera: boolean;
  onBack: () => void;
  footer: StripFooter;
}

export const PhotoPickSlots: React.FC<PhotoPickSlotsProps> = ({
  language = 'en',
  capturedPhotos,
  template,
  slotAdjustments,
  onUpdateSlotPhoto,
  onAutoFillInOrder,
  onProceedToEditor,
  afterCamera,
  onBack,
  footer,
}) => {
  const copy = COPY[language];
  const slotIds = template.slots.map((s) => s.id);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(slotIds[0] || 's1');
  const selectedIndex = Math.max(0, slotIds.indexOf(selectedSlotId));
  const selectedFilled = slotFilled(slotAdjustments[selectedSlotId], capturedPhotos);
  const ready = allSlotsFilled(slotIds, slotAdjustments, capturedPhotos);

  const slotPhotos = slotIds.map((id) => {
    const adj = slotAdjustments[id];
    return slotFilled(adj, capturedPhotos) ? capturedPhotos[adj.photoIndex] : null;
  });

  const placePhoto = (idx: number) => {
    onUpdateSlotPhoto(selectedSlotId, idx);
    const after = { ...slotAdjustments, [selectedSlotId]: { ...slotAdjustments[selectedSlotId], photoIndex: idx } };
    setSelectedSlotId(nextEmptySlot(slotIds, selectedSlotId, after, capturedPhotos));
  };

  return (
    <section className="min-h-screen bg-stage text-stage-ink font-display select-none p-6 md:p-10 pt-20 md:pt-20 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col items-center gap-5">
        <FramePreview
          template={template}
          slotPhotos={slotPhotos}
          width={template.category === 'strip' ? 'min(240px, 34vw, 22vh)' : 'min(340px, 40vw, 44vh)'}
          footer={footer}
          emptyLabel={copy.empty}
          selectedSlotId={selectedSlotId}
          showNumbers
          onSlotClick={setSelectedSlotId}
        />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onUpdateSlotPhoto(selectedSlotId, -1)}
            disabled={!selectedFilled}
            className="h-12 px-5 rounded border border-stage-muted/50 text-[16px] cursor-pointer hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {copy.remove} · {copy.slot(selectedIndex + 1)}
          </button>
          <button
            type="button"
            onClick={onAutoFillInOrder}
            className="h-12 px-5 rounded border border-stage-muted/50 text-[16px] cursor-pointer hover:bg-white/10"
          >
            {copy.autoFill}
          </button>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-8 min-w-0">
        <div className="grid gap-5">
          <div>
            <h1 className="text-[clamp(32px,3vw,52px)] leading-none font-semibold tracking-[-0.03em]">{copy.title}</h1>
            <p className="text-[18px] text-stage-muted mt-3">{copy.hint}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {capturedPhotos.map((photo, idx) =>
              photo ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => placePhoto(idx)}
                  aria-pressed={slotAdjustments[selectedSlotId]?.photoIndex === idx}
                  aria-label={`${copy.pose(idx + 1)} → ${copy.slot(selectedIndex + 1)}`}
                  className={`relative aspect-[4/3] overflow-hidden cursor-pointer bg-stage-2 ${
                    slotAdjustments[selectedSlotId]?.photoIndex === idx
                      ? 'outline-4 outline-white -outline-offset-4'
                      : 'outline-1 outline-stage-line -outline-offset-1 hover:outline-stage-muted'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt="" className="w-full h-full object-cover" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-stage text-[14px] text-white tabular-nums">
                    {copy.pose(idx + 1)}
                  </span>
                </button>
              ) : null
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-stage-line">
          <button
            type="button"
            onClick={onBack}
            className="h-16 px-6 rounded border border-stage-muted/50 text-[18px] cursor-pointer hover:bg-white/10"
          >
            {afterCamera ? copy.retake : copy.changeFrame}
          </button>
          <button
            type="button"
            onClick={onProceedToEditor}
            disabled={!ready}
            className="h-16 px-10 rounded bg-accent hover:bg-accent-press text-white text-[18px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-accent"
          >
            {copy.next}
          </button>
        </div>
      </div>
    </section>
  );
};
