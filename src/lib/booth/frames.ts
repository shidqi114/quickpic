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

/** A slot counts as filled only when it points at a shot that exists. */
export function slotFilled(adj: { photoIndex: number } | undefined, photos: (string | null | undefined)[]): boolean {
  return Boolean(adj && adj.photoIndex >= 0 && photos[adj.photoIndex]);
}

export function allSlotsFilled(
  slotIds: string[],
  adjustments: Record<string, { photoIndex: number } | undefined>,
  photos: (string | null | undefined)[]
): boolean {
  return slotIds.length > 0 && slotIds.every((id) => slotFilled(adjustments[id], photos));
}

/** The slot to select after one is filled: the next empty one, else stay. */
export function nextEmptySlot(
  slotIds: string[],
  from: string,
  adjustments: Record<string, { photoIndex: number } | undefined>,
  photos: (string | null | undefined)[]
): string {
  const start = slotIds.indexOf(from);
  for (let k = 1; k <= slotIds.length; k++) {
    const id = slotIds[(start + k) % slotIds.length];
    if (!slotFilled(adjustments[id], photos)) return id;
  }
  return from;
}
