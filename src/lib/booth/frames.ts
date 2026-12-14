// Frame list helpers for the guest frame picker.

export interface FrameLike {
  id: string;
  category: string;
  slots: { id: string }[];
}

/** Categories in first-seen order, so the tabs follow the event's frame order. */
export function frameCategories<T extends FrameLike>(frames: T[]): string[] {
  const out: string[] = [];
  for (const f of frames) if (!out.includes(f.category)) out.push(f.category);
  return out;
}

export function framesIn<T extends FrameLike>(frames: T[], category: string | null): T[] {
  return category ? frames.filter((f) => f.category === category) : frames;
}

/** Shots in order, repeating when the frame has more slots than shots. */
export function previewPhotos(slotCount: number, photos: (string | null | undefined)[]): (string | null)[] {
  const taken = photos.filter((p): p is string => Boolean(p));
  return Array.from({ length: slotCount }, (_, i) => (taken.length ? taken[i % taken.length] : null));
}
