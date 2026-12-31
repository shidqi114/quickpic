// Slides and helpers for the guest's phone gallery (/g/[id]).
// Pure module: unit tests import it directly.

import { safeSegment } from './booth/sessionAssets.ts';
import { extOf, type GallerySession } from './dashboard/gallery.ts';
import { trustedImageUrl } from './safeUrl.ts';

export interface Slide {
  url: string;
  kind: 'image' | 'video';
  name: string;
  /** For a clip: the photo of the same pose, to show until it plays. */
  still?: string;
}

const VIDEO = ['mp4', 'webm', 'mov'];

/** Strip first, then each pose, then each clip. Once a clip is online, `gifUrl` has the address of the video too. */
export function guestSlides(s: GallerySession): Slide[] {
  const out: Slide[] = [];
  const seen = new Set<string>();
  const add = (url: string | undefined, base: string, fallback: string, still?: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    const ext = extOf(url, fallback);
    out.push(VIDEO.includes(ext) ? { url, kind: 'video', name: `${base}.${ext}`, ...(still ? { still } : {}) } : { url, kind: 'image', name: `${base}.${ext}` });
  };
  add(s.compositeUrl, 'strip', 'jpg');
  (s.rawPhotos ?? []).forEach((u, i) => add(u, `pose-${i + 1}`, 'jpg'));
  (s.livePhotos ?? []).forEach((l, i) => add(l.gifUrl || l.videoUrl, `live-${i + 1}`, l.gifUrl ? 'gif' : 'mp4', s.rawPhotos?.[l.photoIndex ?? i]));
  return out;
}

/** The strip a guest's link carries. Only that session's own, in our storage `cloud`: anything else could be put under our address. */
export function linkedStrip(raw: string | null, id: string, cloud: string): string {
  const url = trustedImageUrl(raw);
  const path = url ? new URL(url).pathname.split('/') : [];
  return path[1] === cloud && path.at(-2) === safeSegment(id, '') && path.at(-1)?.split('.')[0] === 'strip' ? url : '';
}

export const isExpired = (s: { expiresAt?: number }, now: number) =>
  typeof s.expiresAt === 'number' && s.expiresAt > 0 && s.expiresAt < now;

/** Which slide a scroll position lands on. */
export function slideAt(scrollLeft: number, width: number, total: number): number {
  if (width <= 0 || total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, Math.round(scrollLeft / width)));
}
