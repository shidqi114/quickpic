'use client';

import React from 'react';
import type { FrameTemplate } from '@/types/photobooth';

interface FramePreviewProps {
  template: FrameTemplate;
  /** Photo for each slot, in slot order. Missing entries render empty. */
  slotPhotos?: (string | null | undefined)[];
  width: string;
  eventName?: string;
  eventDate?: string;
  filterCss?: string;
  emptyLabel?: string;
  selectedSlotId?: string | null;
  showNumbers?: boolean;
  onSlotClick?: (slotId: string) => void;
}

export const FramePreview: React.FC<FramePreviewProps> = ({
  template,
  slotPhotos = [],
  width,
  eventName,
  eventDate,
  filterCss,
  emptyLabel,
  selectedSlotId,
  showNumbers,
  onSlotClick,
}) => {
  const isStrip = template.category === 'strip';
  return (
    <div
      className="relative overflow-hidden shrink-0"
      style={{
        backgroundColor: template.backgroundColor,
        width,
        aspectRatio: template.aspectRatio ? `${template.aspectRatio}` : isStrip ? '1/3' : '2/3',
      }}
    >
      {template.overlayPngUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={template.overlayPngUrl} alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" />
      )}
      {template.slots.map((slot, idx) => {
        const photo = slotPhotos[idx];
        const selected = selectedSlotId === slot.id;
        return (
          <div
            key={slot.id}
            onClick={onSlotClick ? () => onSlotClick(slot.id) : undefined}
            className={`absolute overflow-hidden ${onSlotClick ? 'cursor-pointer' : ''} ${
              selected ? 'outline-4 outline-accent -outline-offset-4 z-20' : 'outline-1 outline-stage-line -outline-offset-1 z-10'
            }`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.width}%`, height: `${slot.height}%` }}
          >
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="w-full h-full object-cover" style={filterCss ? { filter: filterCss } : undefined} />
            ) : (
              <div className="w-full h-full bg-stage-2 flex items-center justify-center text-[14px] text-stage-muted">{emptyLabel}</div>
            )}
            {showNumbers && (
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-stage text-[14px] text-white tabular-nums">{idx + 1}</span>
            )}
          </div>
        );
      })}
      {template.includeText !== false && eventName && (
        <div className="absolute bottom-[3%] inset-x-0 text-center px-3 z-20" style={{ color: template.textColor }}>
          <div className="font-semibold text-[clamp(9px,1.2vw,15px)] leading-tight truncate">{template.customText || eventName}</div>
          {eventDate && <div className="text-[clamp(8px,1vw,13px)] opacity-80 leading-tight mt-0.5 tabular-nums">{eventDate}</div>}
        </div>
      )}
    </div>
  );
};
