'use client';

import React, { useMemo, useState } from 'react';
import type { FrameTemplate, WelcomeLanguage } from '@/types/photobooth';
import { FramePreview } from '@/components/ui/FramePreview';
import { frameCategories, framesIn, previewPhotos } from '@/lib/booth/frames';

const COPY: Record<WelcomeLanguage, {
  title: string;
  all: string;
  back: string;
  next: string;
  retake: string;
  slots: (n: number) => string;
  cats: Record<string, string>;
}> = {
  en: {
    title: 'Pick a frame',
    all: 'All',
    back: 'Back',
    next: 'NEXT',
    retake: 'Retake photos',
    slots: (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`,
    cats: { strip: 'Strip', '4r': '4R', a4: 'A4', square: 'Square' },
  },
  id: {
    title: 'Pilih bingkai',
    all: 'Semua',
    back: 'Kembali',
    next: 'LANJUT',
    retake: 'Foto ulang',
    slots: (n) => `${n} foto`,
    cats: { strip: 'Strip', '4r': '4R', a4: 'A4', square: 'Persegi' },
  },
};

interface FramePickerProps {
  language?: WelcomeLanguage;
  frames: FrameTemplate[];
  selectedId: string;
  capturedPhotos: (string | null)[];
  eventName?: string;
  eventDate?: string;
  onPick: (frame: FrameTemplate) => void;
  onBackToCamera: () => void;
}

export const FramePicker: React.FC<FramePickerProps> = ({
  language = 'en',
  frames,
  selectedId,
  capturedPhotos,
  eventName,
  eventDate,
  onPick,
  onBackToCamera,
}) => {
  const copy = COPY[language];
  const categories = useMemo(() => frameCategories(frames), [frames]);
  const [category, setCategory] = useState<string | null>(null);
  const [preview, setPreview] = useState<FrameTemplate | null>(null);
  const shown = framesIn(frames, category);

  const tab = (value: string | null, label: string) => (
    <button
      key={value ?? 'all'}
      type="button"
      onClick={() => setCategory(value)}
      aria-pressed={category === value}
      className={`h-12 px-5 rounded text-[16px] cursor-pointer ${
        category === value ? 'bg-white text-stage font-medium' : 'border border-stage-muted/50 hover:bg-white/10'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="min-h-screen bg-stage text-stage-ink font-display select-none p-6 md:p-10 flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4 flex-wrap pt-10">
        <h1 className="text-[clamp(32px,3vw,52px)] leading-none font-semibold tracking-[-0.03em]">{copy.title}</h1>
        {categories.length > 1 && (
          <div className="flex gap-2 flex-wrap">
            {tab(null, copy.all)}
            {categories.map((c) => tab(c, copy.cats[c] || c))}
          </div>
        )}
      </div>

      <div className="flex-1 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-5 content-start">
        {shown.map((frame) => (
          <button
            key={frame.id}
            type="button"
            onClick={() => setPreview(frame)}
            aria-pressed={frame.id === selectedId}
            className={`flex flex-col items-center gap-3 p-4 rounded bg-stage-2 cursor-pointer hover:bg-stage-3 ${
              frame.id === selectedId ? 'outline-4 outline-accent -outline-offset-4' : 'outline-1 outline-stage-line -outline-offset-1'
            }`}
          >
            <div className="h-[220px] flex items-center justify-center">
              <FramePreview
                template={frame}
                slotPhotos={previewPhotos(frame.slots.length, capturedPhotos)}
                width={frame.category === 'strip' ? '74px' : '130px'}
              />
            </div>
            <span className="text-[16px] leading-tight text-center">{frame.name}</span>
            <span className="text-[14px] text-stage-muted tabular-nums">{copy.slots(frame.slots.length)}</span>
          </button>
        ))}
      </div>

      <div className="pt-6 border-t border-stage-line">
        <button
          type="button"
          onClick={onBackToCamera}
          className="h-16 px-6 rounded border border-stage-muted/50 text-[18px] cursor-pointer hover:bg-white/10"
        >
          {copy.retake}
        </button>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 bg-stage/95 backdrop-blur-sm flex flex-col items-center justify-center gap-8 p-6" role="dialog" aria-label={preview.name}>
          <FramePreview
            template={preview}
            slotPhotos={previewPhotos(preview.slots.length, capturedPhotos)}
            width={preview.category === 'strip' ? 'min(220px, 22vh)' : 'min(400px, 44vh)'}
            eventName={eventName}
            eventDate={eventDate}
          />
          <p className="text-[18px]">{preview.name}</p>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="h-16 px-8 rounded border border-stage-muted/50 text-[18px] cursor-pointer hover:bg-white/10"
            >
              {copy.back}
            </button>
            <button
              type="button"
              onClick={() => onPick(preview)}
              className="h-16 px-10 rounded bg-accent hover:bg-accent-press text-white text-[18px] font-medium cursor-pointer"
            >
              {copy.next}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
