// Owner frames: validation, merging with presets, and the slot snapping used by the frame builder.
// Pure module: unit tests import it directly.

import type { FrameSlot, FrameTemplate } from '../../types/photobooth.ts';

export interface OwnerFrame extends FrameTemplate {
  ownerId: string;
  updatedAt: number;
  /** Off hides the frame from guests. Missing means on. */
  active?: boolean;
  /** Guests see the frame only from this day (YYYY-MM-DD) ... */
  activeFrom?: string;
  /** ... until this day, inclusive. */
  activeUntil?: string;
  /** Position in the owner's list; lower first. */
  order?: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether guests can pick the frame on `today` (YYYY-MM-DD). Presets have no fields and are always live. */
export function frameIsLive(f: { active?: boolean; activeFrom?: string; activeUntil?: string }, today: string): boolean {
  if (f.active === false) return false;
  if (f.activeFrom && f.activeFrom > today) return false;
  if (f.activeUntil && f.activeUntil < today) return false;
  return true;
}

/** Frames in the owner's order; frames without an order keep their place after the ordered ones. */
export function byOrder<T extends { order?: number }>(frames: T[]): T[] {
  return frames
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.order ?? Number.MAX_SAFE_INTEGER) - (b.f.order ?? Number.MAX_SAFE_INTEGER) || a.i - b.i)
    .map((x) => x.f);
}

/** Moves one frame to a position and returns every frame with its new order. */
export function moveFrame<T extends { id: string; order?: number }>(frames: T[], id: string, toIndex: number): T[] {
  const list = byOrder(frames);
  const from = list.findIndex((f) => f.id === id);
  if (from < 0) return list;
  const [item] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(list.length, toIndex)), 0, item);
  return list.map((f, i) => ({ ...f, order: i }));
}

/** Live and total frames for a category tab. */
export function liveCounts(frames: Array<{ active?: boolean; activeFrom?: string; activeUntil?: string }>, today: string) {
  const live = frames.filter((f) => frameIsLive(f, today)).length;
  return { live, total: frames.length };
}

export interface SnapGuides {
  verticalCenter?: boolean;
  horizontalCenter?: boolean;
  topEdge?: boolean;
  leftEdge?: boolean;
  rightEdge?: boolean;
}

/** Percent distance at which a slot snaps to a guide. */
export const SNAP = 3;
export const MAX_SLOTS = 8;

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Reads a stored frame doc; returns null when it cannot be drawn. */
export function toOwnerFrame(raw: Record<string, unknown> & { id: string }): OwnerFrame | null {
  if (typeof raw.ownerId !== 'string' || !Array.isArray(raw.slots) || !raw.overlayPngUrl) return null;
  const slots: FrameSlot[] = (raw.slots as Partial<FrameSlot>[])
    .filter((s) => s && typeof s.id === 'string')
    .map((s) => ({
      id: s.id as string,
      x: num(s.x, 0),
      y: num(s.y, 0),
      width: num(s.width, 50),
      height: num(s.height, 20),
      aspectRatio: num(s.aspectRatio, 4 / 3),
    }));
  if (!slots.length) return null;
  const category = raw.category === '4r' || raw.category === 'a4' || raw.category === 'square' ? raw.category : 'strip';
  return {
    id: raw.id,
    ownerId: raw.ownerId,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Frame',
    group: typeof raw.group === 'string' && raw.group.trim() ? raw.group : undefined,
    category,
    layout: (raw.layout as FrameTemplate['layout']) ?? (category === 'strip' ? 'strip-3' : 'grid-2x2'),
    slotCount: slots.length,
    slots,
    backgroundColor: typeof raw.backgroundColor === 'string' ? raw.backgroundColor : '#ffffff',
    textColor: typeof raw.textColor === 'string' ? raw.textColor : '#111111',
    accentColor: typeof raw.accentColor === 'string' ? raw.accentColor : '#111111',
    overlayPngUrl: raw.overlayPngUrl as string,
    customImageUrl: raw.overlayPngUrl as string,
    isCustom: true,
    aspectRatio: num(raw.aspectRatio, category === 'strip' ? 1 / 3 : 2 / 3),
    includeText: false,
    updatedAt: num(raw.updatedAt, 0),
    ...(raw.active === false ? { active: false } : {}),
    ...(typeof raw.activeFrom === 'string' && DAY.test(raw.activeFrom) ? { activeFrom: raw.activeFrom } : {}),
    ...(typeof raw.activeUntil === 'string' && DAY.test(raw.activeUntil) ? { activeUntil: raw.activeUntil } : {}),
    ...(typeof raw.order === 'number' && Number.isFinite(raw.order) ? { order: raw.order } : {}),
  };
}

/** Owner frames first (newest first), then presets. */
export function mergeFrames<T extends { id: string }>(presets: T[], owner: (T & { updatedAt?: number })[]): T[] {
  const mine = [...owner].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  const ids = new Set(mine.map((f) => f.id));
  return [...mine, ...presets.filter((p) => !ids.has(p.id))];
}

/** Category names in use, plus saved empty ones, in first-seen order. */
export function groupNames(frames: { group?: string }[], saved: string[] = []): string[] {
  const out: string[] = [];
  for (const g of [...saved, ...frames.map((f) => f.group)]) if (g && !out.includes(g)) out.push(g);
  return out;
}

/** Frames whose category changes when a category is renamed (to) or deleted (to = undefined). */
export function regroup<T extends { group?: string }>(frames: T[], from: string, to?: string): T[] {
  return frames.filter((f) => f.group === from).map((f) => ({ ...f, group: to }));
}

/** Moves or resizes a slot, snapping to the centre lines and the standard margins. */
export function snapSlot(slot: FrameSlot, changes: Partial<FrameSlot>): { slot: FrameSlot; guides: SnapGuides } {
  const width = Math.max(10, Math.min(100, changes.width ?? slot.width));
  const height = Math.max(5, Math.min(100, changes.height ?? slot.height));
  let x = changes.x ?? slot.x;
  let y = changes.y ?? slot.y;
  const guides: SnapGuides = {};
  const moving = changes.x !== undefined || changes.y !== undefined;

  if (moving) {
    if (Math.abs(x + width / 2 - 50) < SNAP) {
      x = 50 - width / 2;
      guides.verticalCenter = true;
    }
    if (Math.abs(y + height / 2 - 50) < SNAP) {
      y = 50 - height / 2;
      guides.horizontalCenter = true;
    }
    if (Math.abs(x - 8) < SNAP) {
      x = 8;
      guides.leftEdge = true;
    }
    if (Math.abs(x + width - 92) < SNAP) {
      x = 92 - width;
      guides.rightEdge = true;
    }
    if (Math.abs(y - 5) < SNAP) {
      y = 5;
      guides.topEdge = true;
    }
  }

  return {
    slot: {
      ...slot,
      width,
      height,
      x: Math.max(0, Math.min(100 - width, x)),
      y: Math.max(0, Math.min(100 - height, y)),
    },
    guides,
  };
}

/** A new slot under the last one. */
export function newSlot(slots: FrameSlot[], now = Date.now()): FrameSlot {
  const last = slots[slots.length - 1];
  const y = last ? Math.min(80, last.y + last.height + 2) : 5;
  return { id: `s${now.toString(36)}`, x: 8, y, width: 84, height: 20, aspectRatio: 4 / 3 };
}
