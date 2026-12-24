'use client';

import React, { useRef, useState } from 'react';
import { Plus, ScanSearch, Trash2 } from 'lucide-react';
import { MAX_SLOTS, newSlot, snapSlot, type OwnerFrame, type SnapGuides } from '@/lib/booth/customFrames';
import { useDashT } from '@/lib/dashStrings';
import { detectTemplateSlots } from '@/lib/slotDetector';
import type { FrameSlot } from '@/types/photobooth';
import { useUnsaved } from './DashContext';
import { Field, SelectField } from './fields';
import { useFeedback } from './Feedback';
import { Check, ui } from './ui';

type Drag = { id: string; mode: 'move' | 'size'; px: number; py: number; start: FrameSlot };

/** Edits one frame: name, category, size, and the photo slots over its PNG. */
export function FrameBuilder({ initial, groups, isNew, onSave, onCancel }: {
  initial: OwnerFrame;
  groups: string[];
  isNew: boolean;
  /** Answers whether it was saved. */
  onSave: (frame: OwnerFrame) => Promise<boolean>;
  onCancel: () => void;
}) {
  const { t } = useDashT();
  const { tell } = useFeedback();
  const [frame, setFrame] = useState<OwnerFrame>(initial);
  const [selected, setSelected] = useState<string | null>(initial.slots[0]?.id ?? null);
  const [guides, setGuides] = useState<SnapGuides>({});
  const [busy, setBusy] = useState<'saving' | 'detecting' | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  useUnsaved(isNew || frame !== initial);

  const set = (change: Partial<OwnerFrame>) => setFrame((f) => ({ ...f, ...change }));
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
    setBusy('detecting');
    try {
      const r = await detectTemplateSlots(frame.overlayPngUrl!);
      set({ slots: r.slots, slotCount: r.slots.length, aspectRatio: r.aspectRatio });
      setSelected(r.slots[0]?.id ?? null);
    } catch {
      tell(t('frame.noSlots'), true);
    }
    setBusy(null);
  };

  const line = 'absolute bg-accent pointer-events-none z-30';

  return (
    <form
      className="flex flex-wrap items-start gap-8 py-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy('saving');
        if (!(await onSave(frame))) setBusy(null);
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

      <div className="grid gap-5 content-start flex-1 min-w-[min(300px,100%)] max-w-[520px]">
        <Field required pattern=".*\S.*" maxLength={60} label={t('frame.name')} value={frame.name} onChange={(name) => set({ name })} />
        <div className="grid grid-cols-2 gap-4">
          <SelectField label={t('frame.category')} value={frame.group ?? ''} onChange={(group) => set({ group: group || undefined })}>
            <option value="">{t('frame.noCategory')}</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('frame.size')} value={frame.category} onChange={(category) => set({ category })}>
            <option value="strip">Strip 2×6</option>
            <option value="4r">4R 4×6</option>
          </SelectField>
          <Field type="date" label={t('frame.from')} value={frame.activeFrom ?? ''} onChange={(day) => set({ activeFrom: day || undefined })} />
          <Field type="date" label={t('frame.until')} value={frame.activeUntil ?? ''} min={frame.activeFrom} onChange={(day) => set({ activeUntil: day || undefined })} />
        </div>
        <Check label={t('frame.active')} checked={frame.active !== false} onChange={(on) => set({ active: on ? undefined : false })} />

        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] text-muted">{t('frame.slots')}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void redetect()} disabled={busy !== null} className={ui.ghost}>
                <ScanSearch className="w-4 h-4" /> {t(busy === 'detecting' ? 'frame.detecting' : 'frame.redetect')}
              </button>
              <button
                type="button"
                disabled={frame.slots.length >= MAX_SLOTS}
                onClick={() => {
                  const slot = newSlot(frame.slots);
                  setSlots([...frame.slots, slot]);
                  setSelected(slot.id);
                }}
                className={ui.ghost}
              >
                <Plus className="w-4 h-4" /> {t('frame.addSlot')}
              </button>
            </div>
          </div>
          {frame.slots.length === 0 ? (
            <p className="text-[15px] text-muted">{t('frame.noSlots')}</p>
          ) : (
            <ul className="border border-paper-line rounded divide-y divide-paper-line">
              {frame.slots.map((s, i) => (
                <li key={s.id} className={`flex items-center gap-3 px-3 h-12 ${selected === s.id ? 'bg-paper-surface' : ''}`}>
                  <button type="button" onClick={() => setSelected(s.id)} aria-pressed={selected === s.id} className="flex-1 self-stretch text-left text-[15px] tabular-nums cursor-pointer">
                    {i + 1} · {Math.round(s.x)}, {Math.round(s.y)} · {Math.round(s.width)}×{Math.round(s.height)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlots(frame.slots.filter((x) => x.id !== s.id))}
                    aria-label={`${t('common.delete')} ${i + 1}`}
                    title={t('common.delete')}
                    className="w-10 h-10 rounded grid place-items-center text-negative cursor-pointer hover:bg-paper-surface"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <button type="submit" disabled={busy !== null || frame.slots.length === 0} className={ui.primary}>
            {t('common.save')}
          </button>
          <button type="button" onClick={onCancel} className={`${ui.ghost} h-11 px-5 text-[16px]`}>
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </form>
  );
}
