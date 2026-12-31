'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { FilterChoices, StickerChoices } from '@/components/ui/DecorateTools';
import { FramePreview } from '@/components/ui/FramePreview';
import { PushButton, Screen, Tabs } from '@/components/ui/kiosk';
import { StickerCanvasLayer } from '@/components/ui/StickerCanvasLayer';
import { allFilters, filterCss, filterGrain, filtersFor, type FilterDef } from '@/lib/booth/filters';
import { windowPhotos } from '@/lib/booth/frames';
import { grainStyle } from '@/lib/booth/grain';
import { frameAspect, PRINT_SIZE } from '@/lib/booth/printSize';
import { newSticker } from '@/lib/booth/stickers';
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
  /** Labels for this guest alone. */
  ownLabels?: string[];
  onBack: () => void;
  onNext: () => void;
}

/** Strip, photo and tools side by side. A filter is for the whole strip, stickers are for the photo at hand. */
export function SplitFrameEditor({ language, photos, template, adjustments, onAdjust, footer, customFilters, filterIds, ownLabels, onBack, onNext }: SplitFrameEditorProps) {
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
            <FilterChoices
              filters={filtersFor(allFilters(customFilters), filterIds)}
              picked={filter}
              photo={photo}
              language={language}
              onPick={(id) => onAdjust(windows, { filter: id })}
              className="min-h-0 -m-1 p-1 overflow-y-auto grid-cols-3 portrait:grid-cols-5"
            />
          ) : (
            <StickerChoices onPick={add} own={ownLabels} className="min-h-0 overflow-y-auto" emojiClassName="grid-cols-5 portrait:grid-cols-9 text-[2.4rem]" />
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
