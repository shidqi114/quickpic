// Frame list helpers for the guest frame picker.

export interface FrameLike {
  id: string;
  category: string;
  group?: string;
  slots: { id: string }[];
}

const SIZE_NAMES: Record<string, { en: string; id: string }> = {
  strip: { en: 'Strip', id: 'Strip' },
  '4r': { en: '4R', id: '4R' },
  a4: { en: 'A4', id: 'A4' },
  square: { en: 'Square', id: 'Persegi' },
};

/** What people read for a category: a print size, or the name the Owner gave it. */
export const categoryName = (category: string, lang: 'en' | 'id') => SIZE_NAMES[category]?.[lang] ?? category;

/** Categories in first-seen order, so the tabs follow the event's frame order. */
export function frameCategories<T extends FrameLike>(frames: T[]): string[] {
  const out: string[] = [];
  for (const f of frames) {
    const c = f.group || f.category;
    if (!out.includes(c)) out.push(c);
  }
  return out;
}

export function framesIn<T extends FrameLike>(frames: T[], category: string | null): T[] {
  return category ? frames.filter((f) => (f.group || f.category) === category) : frames;
}

/** What a guest picks from: the voucher's frame, or the category that was bought. Never an empty list. */
export function framesToPick<T extends FrameLike>(frames: T[], category?: string, voucherFrame?: string): T[] {
  const lists = [voucherFrame ? frames.filter((f) => f.id === voucherFrame) : [], category ? framesIn(frames, category) : []];
  return lists.find((l) => l.length > 0) ?? frames;
}

/** Shots in order, repeating when the frame has more slots than shots. */
export function previewPhotos(slotCount: number, photos: (string | null | undefined)[]): (string | null)[] {
  const taken = photos.filter((p): p is string => Boolean(p));
  return Array.from({ length: slotCount }, (_, i) => (taken.length ? taken[i % taken.length] : null));
}

/** How a guest can have all windows filled at once. */
export type Fill = 'order' | 'shuffle' | 'sharpest';

interface FillOptions {
  /** This many photos at the start keep their place: an old photo stays on top. */
  pinned?: number;
  /** The photos from sharp to blurred. */
  sharpest?: number[];
  random?: () => number;
}

/** Which photos go in the windows, one after the other. `taken` are the photos there are. */
export function fillOrder(how: Fill, taken: number[], windows: number, { pinned = 0, sharpest = [], random = Math.random }: FillOptions = {}): number[] {
  const first = taken.filter((i) => i < pinned);
  const rest = taken.filter((i) => i >= pinned);
  if (how === 'shuffle') return [...first, ...rest.map((i) => ({ i, at: random() })).sort((a, b) => a.at - b.at).map(({ i }) => i)];
  // As many as there is room for, still in the order they were taken.
  if (how === 'sharpest') return [...first, ...sharpest.filter((i) => rest.includes(i)).slice(0, Math.max(0, windows - first.length)).sort((a, b) => a - b)];
  return taken;
}

/** The photo in each window; null where none is picked or the shot is gone. */
export const windowPhotos = (slotIds: string[], adjustments: Record<string, { photoIndex: number } | undefined>, photos: (string | null | undefined)[]) =>
  slotIds.map((id) => photos[adjustments[id]?.photoIndex ?? -1] ?? null);
