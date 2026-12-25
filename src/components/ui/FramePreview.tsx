'use client';

import { Annoyed, Glasses, Laugh, Smile, type LucideIcon } from 'lucide-react';
import { filterCss, filterGrain, type FilterDef } from '@/lib/booth/filters';
import { grainStyle } from '@/lib/booth/grain';
import { BORDER, FOOTER_LINE, footerSize, frameAspect, PRINT_SIZE } from '@/lib/booth/printSize';
import type { FrameTemplate, SlotAdjustment, StripFooter } from '@/types/photobooth';
import { Sticker, stickerPlace } from './Sticker';

const FACES: LucideIcon[] = [Smile, Laugh, Annoyed, Glasses];
const TINTS = [24, 10, 38, 16];

/** A window without a photo yet: a face on a tint of the accent. */
export function EmptyWindow({ index }: { index: number }) {
  const Face = FACES[index % FACES.length];
  return (
    <div className="w-full h-full grid place-items-center text-ink" style={{ backgroundColor: `color-mix(in srgb, var(--brand, var(--color-accent)) ${TINTS[index % TINTS.length]}%, white)` }}>
      <Face className="h-1/2 w-auto" strokeWidth={1.5} />
    </div>
  );
}

interface FramePreviewProps {
  template: FrameTemplate;
  /** The photo in each window, in order. */
  photos?: (string | null | undefined)[];
  /** Filter and stickers of each window. */
  adjustments?: Record<string, SlotAdjustment>;
  /** The Owner's filters. */
  filters?: FilterDef[];
  footer?: StripFooter;
  /** A CSS width. Without one the picture is as large as the box around it allows. */
  width?: string;
  selectedSlotId?: string;
  showNumbers?: boolean;
  onSlotClick?: (slotId: string) => void;
}

/** The strip on screen. lib/compositor.ts draws the same picture for the printer. */
export function FramePreview({ template, photos = [], adjustments, filters, footer, width, selectedSlotId, showNumbers, onSlotClick }: FramePreviewProps) {
  const aspect = frameAspect(template);
  /** One pixel of the print, on this screen. */
  const pixel = 100 / PRINT_SIZE[template.category].width;
  const text = footerSize(template.category);

  const picture = (
    <div
      className="relative overflow-hidden shrink-0 [container-type:inline-size]"
      style={{ backgroundColor: template.backgroundColor, width: width ?? `min(100cqw, calc(100cqh * ${aspect}))`, aspectRatio: aspect }}
    >
      <div className="absolute" style={{ inset: `${(BORDER.inset - BORDER.line / 2) * pixel}cqw`, border: `${BORDER.line * pixel}cqw solid ${template.accentColor}` }} />
      {template.overlayPngUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={template.overlayPngUrl} alt="" className="absolute inset-0 w-full h-full object-fill" />
      )}
      {template.slots.map((slot, i) => {
        const photo = photos[i];
        const adj = adjustments?.[slot.id];
        const grain = grainStyle(filterGrain(adj?.filter, filters));
        const Box = onSlotClick ? 'button' : 'div';
        return (
          <Box
            key={slot.id}
            {...(onSlotClick ? { type: 'button' as const, onClick: () => onSlotClick(slot.id), 'aria-pressed': selectedSlotId === slot.id, 'aria-label': String(i + 1) } : {})}
            className={`absolute [container-type:inline-size] ${onSlotClick ? 'cursor-pointer' : ''} ${selectedSlotId === slot.id ? 'z-10 outline-[0.4rem] outline-accent' : ''}`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.width}%`, height: `${slot.height}%` }}
          >
            <span className="absolute inset-0 overflow-hidden">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="w-full h-full object-cover" style={{ filter: filterCss(adj?.filter, filters) }} />
              ) : (
                <EmptyWindow index={i} />
              )}
              {photo && grain && <span className="absolute inset-0" style={grain} />}
              {adj?.stickers?.map((s) => (
                <span key={s.id} className="absolute" style={stickerPlace(s)}>
                  <Sticker {...s} />
                </span>
              ))}
              <span className="absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${((BORDER.window / 2) * pixel * 100) / slot.width}cqw ${template.accentColor}` }} />
            </span>
            {showNumbers && <span className="poster absolute -top-2 -left-2 w-9 h-9 rounded-full bg-accent text-accent-ink text-[1.4rem] grid place-items-center">{i + 1}</span>}
          </Box>
        );
      })}
      {template.includeText !== false && footer && (
        <div className="absolute inset-x-[5%] leading-none text-center whitespace-nowrap" style={{ top: `${FOOTER_LINE * 100}%`, color: template.textColor }}>
          <p className="poster overflow-hidden" style={{ fontSize: `${text.title * 100}cqw`, lineHeight: 1, letterSpacing: 0, marginTop: '-0.83em' }}>
            {footer.title}
          </p>
          <p className="font-medium opacity-80" style={{ fontSize: `${text.date * 100}cqw`, marginTop: '0.35em' }}>
            {footer.date}
          </p>
        </div>
      )}
    </div>
  );

  return width ? picture : <div className="w-full h-full grid place-items-center [container-type:size]">{picture}</div>;
}
