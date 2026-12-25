'use client';

import { useRef } from 'react';
import { RotateCw, X } from 'lucide-react';
import { turned } from '@/lib/booth/stickers';
import type { StickerItem } from '@/types/photobooth';
import { Sticker, stickerPlace } from './Sticker';

type Point = [number, number];

const from = (a: Point, b: Point): Point => [b[0] - a[0], b[1] - a[1]];
const middle = (p: Point[]): Point => [p.reduce((n, [x]) => n + x, 0) / p.length, p.reduce((n, [, y]) => n + y, 0) / p.length];
const inside = (percent: number) => Math.min(100, Math.max(0, percent));

interface StickerCanvasLayerProps {
  stickers: StickerItem[];
  onChange: (stickers: StickerItem[]) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  removeLabel: string;
}

/** Stickers on a photo. One finger moves one, two fingers size and turn it, and so does the corner of the picked one. */
export function StickerCanvasLayer({ stickers, onChange, selectedId, onSelect, removeLabel }: StickerCanvasLayerProps) {
  const box = useRef<HTMLDivElement>(null);
  /** The held sticker, the fingers on it, and how both were when a finger last came down or left. */
  const held = useRef<{ id: string; corner: boolean; fingers: Map<number, Point>; start: { sticker: StickerItem; fingers: Point[] } } | null>(null);

  const touch = (e: React.PointerEvent, sticker: StickerItem, corner = false) => {
    e.stopPropagation();
    box.current?.setPointerCapture(e.pointerId);
    const fingers = held.current?.id === sticker.id ? held.current.fingers : new Map<number, Point>();
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    held.current = { id: sticker.id, corner, fingers, start: { sticker, fingers: [...fingers.values()] } };
    onSelect(sticker.id);
    if (stickers.at(-1) !== sticker) onChange([...stickers.filter((s) => s !== sticker), sticker]);
  };

  /** Next to the sticker: a second finger for the held one, or done with it. */
  const touchPhoto = (e: React.PointerEvent) => {
    const sticker = stickers.find((s) => s.id === held.current?.id);
    if (sticker) touch(e, sticker);
    else onSelect(null);
  };

  const move = (e: React.PointerEvent) => {
    const now = held.current;
    if (!now?.fingers.has(e.pointerId) || !box.current) return;
    now.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const { sticker, fingers: before } = now.start;
    const after = [...now.fingers.values()];
    const { left, top, width, height } = box.current.getBoundingClientRect();
    let change: Partial<StickerItem>;
    if (now.corner) {
      const centre: Point = [left + (sticker.x / 100) * width, top + (sticker.y / 100) * height];
      change = turned(sticker, from(centre, before[0]), from(centre, after[0]));
    } else {
      const [dx, dy] = from(middle(before), middle(after));
      change = { x: inside(sticker.x + (dx / width) * 100), y: inside(sticker.y + (dy / height) * 100) };
      if (after.length > 1) Object.assign(change, turned(sticker, from(before[0], before[1]), from(after[0], after[1])));
    }
    onChange(stickers.map((s) => (s.id === now.id ? { ...s, ...change } : s)));
  };

  const release = (e: React.PointerEvent) => {
    const now = held.current;
    const sticker = stickers.find((s) => s.id === now?.id);
    if (!now?.fingers.delete(e.pointerId)) return;
    if (now.fingers.size && sticker) now.start = { sticker, fingers: [...now.fingers.values()] };
    else held.current = null;
  };

  const handle = 'absolute w-12 h-12 rounded-full bg-white text-ink shadow-[0_0.15rem_0.6rem_rgb(0_0_0/0.45)] flex items-center justify-center cursor-pointer touch-none';
  return (
    <div
      ref={box}
      onPointerDown={touchPhoto}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      className="absolute inset-0 touch-none [container-type:inline-size]"
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {stickers.map((s) => (
          <div key={s.id} className="absolute" style={stickerPlace(s)}>
            <Sticker {...s} />
          </div>
        ))}
      </div>
      {/* The same again, unseen, so the handles of a sticker at the edge aren't cut off. */}
      {stickers.map((s) => (
        <div key={s.id} style={stickerPlace(s)} onPointerDown={(e) => touch(e, s)} className="absolute touch-none cursor-grab active:cursor-grabbing">
          <div className="opacity-0">
            <Sticker {...s} />
          </div>
          {s.id === selectedId && (
            <>
              <div className="absolute -inset-2 rounded-xl border-[0.2rem] border-white shadow-[0_0_0_0.1rem_rgb(0_0_0/0.35)] pointer-events-none" />
              <button type="button" aria-label={removeLabel} title={removeLabel} onPointerDown={(e) => e.stopPropagation()} onClick={() => onChange(stickers.filter((x) => x.id !== s.id))} className={`${handle} -top-8 -left-8`}>
                <X className="w-6 h-6" />
              </button>
              <span onPointerDown={(e) => touch(e, s, true)} className={`${handle} -bottom-8 -right-8 cursor-grab`}>
                <RotateCw className="w-6 h-6" />
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
