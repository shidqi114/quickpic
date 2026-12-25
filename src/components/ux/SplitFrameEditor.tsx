'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { FramePreview } from '@/components/ui/FramePreview';
import { PushButton, Screen, Tabs } from '@/components/ui/kiosk';
import { StickerCanvasLayer } from '@/components/ui/StickerCanvasLayer';
import { allFilters, filterCss, filterGrain, filterName, filtersFor, type FilterDef } from '@/lib/booth/filters';
import { windowPhotos } from '@/lib/booth/frames';
import { grainStyle } from '@/lib/booth/grain';
import { frameAspect, PRINT_SIZE } from '@/lib/booth/printSize';
import { EMOJI, LABELS, newSticker } from '@/lib/booth/stickers';
import type { FrameTemplate, SlotAdjustment, StickerItem, StripFooter, WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, { title: string; filters: string; stickers: string; remove: string; clear: string; back: string; next: string }> = {
  en: { title: 'Decorate', filters: 'Filters', stickers: 'Stickers', remove: 'Remove', clear: 'Remove all', back: 'Back', next: 'Next' },
  id: { title: 'Hias foto', filters: 'Filter', stickers: 'Stiker', remove: 'Hapus', clear: 'Hapus semua', back: 'Kembali', next: 'Lanjut' },
};

interface SplitFrameEditorProps {
  language: WelcomeLanguage;
  photos: (string | null)[];
  template: FrameTemplate;
  adjustments: Record<string, SlotAdjustment>;
  onAdjust: (slotIds: string[], change: Partial<SlotAdjustment>) => void;
  footer: StripFooter;
  /** The Owner's filters. */
  customFilters: FilterDef[];
  /** Filters this booth offers; empty means all. */
  filterIds: string[];
  onBack: () => void;
  onNext: () => void;
}

/** Strip, photo and tools side by side. A filter is for the whole strip, stickers are for the photo at hand. */
export function SplitFrameEditor({ language, photos, template, adjustments, onAdjust, footer, customFilters, filterIds, onBack, onNext }: SplitFrameEditorProps) {
  const copy = COPY[language];
  const windows = template.slots.map((s) => s.id);
  const [slotId, setSlotId] = useState(windows[0]);
  const [tab, setTab] = useState<'filters' | 'stickers'>('filters');
  const [stickerId, setStickerId] = useState<string | null>(null);

  const shown = windowPhotos(windows, adjustments, photos);
  const at = windows.indexOf(slotId);
  const slot = template.slots[at];
  const photo = shown[at];
  const { filter = 'none', stickers = [] } = adjustments[slotId] ?? {};
  const grain = grainStyle(filterGrain(filter, customFilters));
  /** The shape the window has on paper. */
  const aspect = (slot.width / slot.height) * frameAspect(template);
  const setStickers = (list: StickerItem[]) => onAdjust([slotId], { stickers: list });

  return (
    <Screen
      title={copy.title}
      back={<PushButton onClick={onBack}>{copy.back}</PushButton>}
      next={
        <PushButton tone="main" onClick={onNext}>
          {copy.next}
        </PushButton>
      }
    >
      <div
        className={`h-full grid gap-8 landscape:grid-rows-1 ${
          PRINT_SIZE[template.category].width / PRINT_SIZE[template.category].height < 0.5 ? 'landscape:grid-cols-[13rem_minmax(0,1fr)_25rem] portrait:grid-cols-[13rem_minmax(0,1fr)]' : 'landscape:grid-cols-[18rem_minmax(0,1fr)_23rem] portrait:grid-cols-[15rem_minmax(0,1fr)]'
        } portrait:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]`}
      >
        <div className="min-h-0 p-2">
          <FramePreview
            template={template}
            photos={shown}
            adjustments={adjustments}
            filters={customFilters}
            footer={footer}
            selectedSlotId={slotId}
            onSlotClick={(id) => {
              setSlotId(id);
              setStickerId(null);
            }}
          />
        </div>

        <div className="min-h-0 grid place-items-center [container-type:size]">
          <div className="relative shadow-[0_0.6rem_2rem_rgb(0_0_0/0.35)]" style={{ width: `min(100cqw, calc(100cqh * ${aspect}))`, aspectRatio: aspect }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt="" className="w-full h-full object-cover" style={{ filter: filterCss(filter, customFilters) }} />}
            {grain && <span className="absolute inset-0" style={grain} />}
            <StickerCanvasLayer key={slotId} stickers={stickers} onChange={setStickers} selectedId={stickerId} onSelect={setStickerId} removeLabel={copy.remove} />
          </div>
        </div>

        <div className="min-h-0 flex flex-col gap-5 portrait:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <Tabs
              value={tab}
              options={[
                ['filters', copy.filters],
                ['stickers', copy.stickers],
              ]}
              onChange={setTab}
            />
            {tab === 'stickers' && stickers.length > 0 && (
              <button type="button" onClick={() => setStickers([])} aria-label={copy.clear} title={copy.clear} className="w-14 h-14 rounded-2xl bg-stage-3 grid place-items-center cursor-pointer">
                <Trash2 className="w-7 h-7" />
              </button>
            )}
          </div>

          {tab === 'filters' ? (
            <div className="min-h-0 -m-1 p-1 overflow-y-auto grid grid-cols-3 portrait:grid-cols-5 gap-3 content-start">
              {filtersFor(allFilters(customFilters), filterIds).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={f.id === filter}
                  onClick={() => onAdjust(windows, { filter: f.id })}
                  className={`p-1.5 pb-2 rounded-2xl grid gap-1.5 cursor-pointer ${f.id === filter ? 'bg-stage-ink text-stage' : 'bg-stage-2'}`}
                >
                  <span className="relative block aspect-square rounded-xl overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {photo && <img src={photo} alt="" className="w-full h-full object-cover" style={{ filter: f.css }} />}
                    {f.grain ? <span className="absolute inset-0" style={grainStyle(f.grain) ?? undefined} /> : null}
                  </span>
                  <span className="text-[1.05rem] leading-tight font-medium truncate">{filterName(f, language)}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="min-h-0 overflow-y-auto grid gap-3 content-start">
              <div className="flex flex-wrap gap-2.5">
                {Object.keys(LABELS).map((content) => (
                  <Pick key={content} content={content} className="text-[1.25rem]" onPick={add} />
                ))}
              </div>
              <div className="grid grid-cols-5 portrait:grid-cols-9 gap-2">
                {EMOJI.map((content) => (
                  <Pick key={content} content={content} className="aspect-square rounded-2xl bg-stage-ink/20 text-[2.4rem] leading-none" onPick={add} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );

  function add(content: string) {
    const sticker = newSticker(content, stickers);
    setStickers([...stickers, sticker]);
    setStickerId(sticker.id);
  }
}

function Pick({ content, className, onPick }: { content: string; className: string; onPick: (content: string) => void }) {
  const label = LABELS[content];
  return (
    <button type="button" onClick={() => onPick(content)} className={`cursor-pointer active:scale-90 transition-transform ${className}`}>
      {label ? (
        <span className="poster block px-3 py-2 rounded-md border border-stage-line whitespace-nowrap" style={{ backgroundColor: label.fill, color: label.ink }}>
          {content}
        </span>
      ) : (
        content
      )}
    </button>
  );
}
