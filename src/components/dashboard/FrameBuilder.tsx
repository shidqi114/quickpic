'use client';

import React, { useRef, useState } from 'react';
import { Plus, ScanSearch, Trash2 } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import { detectTemplateSlots } from '@/lib/slotDetector';
import { MAX_SLOTS, newSlot, snapSlot, type OwnerFrame, type SnapGuides } from '@/lib/booth/customFrames';
import type { FrameSlot } from '@/types/photobooth';

const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';

type Drag = { id: string; mode: 'move' | 'size'; px: number; py: number; start: FrameSlot };

/** Edits one frame: name, category, size, and the photo slots over its PNG. */
export function FrameBuilder({
  initial,
  groups,
  onSave,
  onCancel,
}: {
  initial: OwnerFrame;
  groups: string[];
  onSave: (f: OwnerFrame) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useDashT();
  const [frame, setFrame] = useState<OwnerFrame>(initial);
  const [selected, setSelected] = useState<string | null>(initial.slots[0]?.id ?? null);
  const [guides, setGuides] = useState<SnapGuides>({});
  const [state, setState] = useState<'idle' | 'saving' | 'detecting' | 'error'>('idle');
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const setSlots = (slots: FrameSlot[]) => setFrame((f) => ({ ...f, slots, slotCount: slots.length }));

  const onDown = (e: React.PointerEvent, slot: FrameSlot, mode: Drag['mode']) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelected(slot.id);
    drag.current = { id: slot.id, mode, px: e.clientX, py: e.clientY, start: slot };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = box.current?.getBoundingClientRect();
    if (!d || !r) return;
    const dx = ((e.clientX - d.px) / r.width) * 100;
    const dy = ((e.clientY - d.py) / r.height) * 100;
    const changes = d.mode === 'move' ? { x: d.start.x + dx, y: d.start.y + dy } : { width: d.start.width + dx, height: d.start.height + dy };
    const res = snapSlot(d.start, changes);
    setGuides(res.guides);
    setFrame((f) => ({ ...f, slots: f.slots.map((s) => (s.id === d.id ? res.slot : s)) }));
  };

  const onUp = () => {
    drag.current = null;
    setGuides({});
  };

  const redetect = async () => {
    setState('detecting');
    try {
      const r = await detectTemplateSlots(frame.overlayPngUrl!);
      setFrame((f) => ({ ...f, slots: r.slots, slotCount: r.slots.length, aspectRatio: r.aspectRatio }));
      setSelected(r.slots[0]?.id ?? null);
      setState('idle');
    } catch {
      setState('error');
    }
  };

  const line = 'absolute bg-accent pointer-events-none z-30';

  return (
    <form
      className="flex flex-wrap items-start gap-8 py-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setState('saving');
        try {
          await onSave(frame);
        } catch {
          setState('error');
        }
      }}
    >
      <div
        ref={box}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="relative shrink-0 max-w-full rounded border border-paper-line overflow-hidden touch-none select-none bg-[repeating-conic-gradient(#e7e5e4_0_25%,#fafaf9_0_50%)] bg-[length:16px_16px]"
        style={{ aspectRatio: `${frame.aspectRatio ?? 1 / 3}`, height: 'min(72vh, 860px)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={frame.overlayPngUrl} alt="" draggable={false} className="absolute inset-0 w-full h-full object-fill pointer-events-none" />
        {frame.slots.map((s, i) => (
          <div
            key={s.id}
            onPointerDown={(e) => onDown(e, s, 'move')}
            className={`absolute cursor-move ${selected === s.id ? 'bg-accent/25 outline-2 outline-accent z-20' : 'bg-accent/10 outline-1 outline-accent/60 z-10'}`}
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.width}%`, height: `${s.height}%` }}
          >
            <span className="absolute top-1 left-1 px-1.5 rounded bg-accent text-white text-[12px] tabular-nums">{i + 1}</span>
            <span
              onPointerDown={(e) => onDown(e, s, 'size')}
              className="absolute -right-1.5 -bottom-1.5 w-4 h-4 rounded-sm bg-white border-2 border-accent cursor-nwse-resize"
            />
          </div>
        ))}
        {guides.verticalCenter && <div className={`${line} top-0 bottom-0 left-1/2 w-px`} />}
        {guides.horizontalCenter && <div className={`${line} left-0 right-0 top-1/2 h-px`} />}
        {guides.leftEdge && <div className={`${line} top-0 bottom-0 left-[8%] w-px`} />}
        {guides.rightEdge && <div className={`${line} top-0 bottom-0 left-[92%] w-px`} />}
        {guides.topEdge && <div className={`${line} left-0 right-0 top-[5%] h-px`} />}
      </div>

      <div className="grid gap-5 content-start flex-1 min-w-[300px] max-w-[520px]">
        <label className="grid gap-1 text-[14px] text-muted">
          {t('frame.name')}
          <input required value={frame.name} onChange={(e) => setFrame({ ...frame, name: e.target.value })} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1 text-[14px] text-muted">
            {t('frame.category')}
            <select value={frame.group ?? ''} onChange={(e) => setFrame({ ...frame, group: e.target.value || undefined })} className={input}>
              <option value="">{t('frame.noCategory')}</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('frame.size')}
            <select value={frame.category} onChange={(e) => setFrame({ ...frame, category: e.target.value as OwnerFrame['category'] })} className={input}>
              <option value="strip">Strip 2×6</option>
              <option value="4r">4R 4×6</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-[auto_1fr_1fr] items-end gap-4">
          <label className="flex items-center gap-2 text-[15px] h-10">
            <input type="checkbox" className="w-4 h-4 accent-accent" checked={frame.active !== false} onChange={(e) => setFrame({ ...frame, active: e.target.checked ? undefined : false })} />
            {t('frame.active')}
          </label>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('frame.from')}
            <input type="date" value={frame.activeFrom ?? ''} onChange={(e) => setFrame({ ...frame, activeFrom: e.target.value || undefined })} className={input} />
          </label>
          <label className="grid gap-1 text-[14px] text-muted">
            {t('frame.until')}
            <input type="date" value={frame.activeUntil ?? ''} min={frame.activeFrom} onChange={(e) => setFrame({ ...frame, activeUntil: e.target.value || undefined })} className={input} />
          </label>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[14px] text-muted">{t('frame.slots')}</span>
            <div className="flex gap-2">
              <button type="button" onClick={redetect} disabled={state === 'detecting'} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2 disabled:opacity-50">
                <ScanSearch className="w-4 h-4" /> {state === 'detecting' ? t('frame.detecting') : t('frame.redetect')}
              </button>
              <button
                type="button"
                disabled={frame.slots.length >= MAX_SLOTS}
                onClick={() => {
                  const s = newSlot(frame.slots);
                  setSlots([...frame.slots, s]);
                  setSelected(s.id);
                }}
                className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> {t('frame.addSlot')}
              </button>
            </div>
          </div>
          {frame.slots.length === 0 && <p className="text-[15px] text-muted">{t('frame.noSlots')}</p>}
          <ul className="border border-paper-line rounded divide-y divide-paper-line">
            {frame.slots.map((s, i) => (
              <li key={s.id} className={`flex items-center gap-3 px-3 h-12 ${selected === s.id ? 'bg-paper-surface' : ''}`}>
                <button type="button" onClick={() => setSelected(s.id)} className="flex-1 text-left text-[15px] tabular-nums cursor-pointer">
                  {i + 1} · {Math.round(s.x)}, {Math.round(s.y)} · {Math.round(s.width)}×{Math.round(s.height)}%
                </button>
                <button
                  type="button"
                  onClick={() => setSlots(frame.slots.filter((x) => x.id !== s.id))}
                  aria-label={t('frame.delete')}
                  title={t('frame.delete')}
                  className="w-9 h-9 rounded flex items-center justify-center text-negative cursor-pointer hover:bg-paper"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={state === 'saving' || !frame.name.trim() || frame.slots.length === 0} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
            {t('common.save')}
          </button>
          <button type="button" onClick={onCancel} className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
            {t('common.cancel')}
          </button>
          {state === 'error' && <span className="text-[14px] text-negative">{t('common.offline')}</span>}
        </div>
      </div>
    </form>
  );
}
