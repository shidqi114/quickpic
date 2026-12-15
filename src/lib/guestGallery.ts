// Slides and helpers for the guest's phone gallery (/g/[id]).
// Pure module: unit tests import it directly.

import { extOf, type GallerySession } from './dashboard/gallery.ts';
import type { SharingLook } from './sharing.ts';

export interface Slide {
  url: string;
  kind: 'image' | 'video';
  name: string;
}

/** The look when the owner has not set one: dark, QuickPic blue. */
export const GUEST_DARK: Omit<SharingLook, 'ownerId'> = {
  background: '#111111',
  text: '#f5f5f5',
  accent: '#1a4be0',
  font: 'display',
};

/** Strip first, then each pose, then each boomerang (GIF, or its video when there is no GIF). */
export function guestSlides(s: GallerySession): Slide[] {
  const out: Slide[] = [];
  const seen = new Set<string>();
  const add = (url: string | undefined, kind: Slide['kind'], base: string, fallback: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ url, kind, name: `${base}.${extOf(url, fallback)}` });
  };
  add(s.compositeUrl, 'image', 'strip', 'jpg');
  (s.rawPhotos ?? []).forEach((u, i) => add(u, 'image', `pose-${i + 1}`, 'jpg'));
  (s.livePhotos ?? []).forEach((l, i) => {
    if (l.gifUrl) add(l.gifUrl, 'image', `live-${i + 1}`, 'gif');
    else add(l.videoUrl, 'video', `live-${i + 1}`, 'mp4');
  });
  return out;
}

export const isExpired = (s: { expiresAt?: number }, now: number) =>
  typeof s.expiresAt === 'number' && s.expiresAt > 0 && s.expiresAt < now;

/** Which slide a scroll position lands on. */
export function slideAt(scrollLeft: number, width: number, total: number): number {
  if (width <= 0 || total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, Math.round(scrollLeft / width)));
}
