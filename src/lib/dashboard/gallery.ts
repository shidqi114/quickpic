// Gallery helpers for the owner dashboard.
// Pure module: unit tests import it directly.
import { MAX_RETENTION_DAYS } from '../booth/settings.ts';
import type { Where } from '../cloud/store.ts';
import { addDays, dayKey, startOfDay } from '../day.ts';

export interface GallerySession {
  id: string;
  createdAt: number;
  boothId?: string;
  compositeUrl?: string;
  rawPhotos?: string[];
  livePhotos?: Array<{ photoIndex?: number; gifUrl?: string; videoUrl?: string }>;
  consent?: { granted?: boolean };
  eventId?: string;
}

export interface Asset {
  url: string;
  name: string;
}

/** Which sessions the Gallery shows. */
export interface GalleryFilter {
  day?: string;
  boothId?: string;
  consentOnly?: boolean;
}

const DAY = 86_400_000;
/** No photo from before that can still be online. */
export const oldestOnline = (now: number) => now - MAX_RETENTION_DAYS * DAY;

/**
 * Asks the cloud for the sessions that pass a filter and whose photos are still online, up to a moment. Those whose
 * photos were deleted early are among them. Each combination needs its index in firestore.indexes.json.
 */
export function onlineSessions(ownerId: string, { day, boothId, consentOnly }: GalleryFilter, now: number, until = Infinity): Where[] {
  const [from, to] = day ? [startOfDay(day), startOfDay(addDays(day, 1)) - 1] : [oldestOnline(now), now + DAY];
  return [
    ['ownerId', ownerId],
    ...(boothId ? [['boothId', boothId] satisfies Where] : []),
    ...(consentOnly ? [['consent.granted', true] satisfies Where] : []),
    ['createdAt', '>=', from],
    ['createdAt', '<=', Math.min(to, until)],
    ['expiresAt', '>=', now],
  ];
}

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

/** File extension from a data URL's type or a URL's path. */
export function extOf(url: string, fallback: string): string {
  const data = /^data:([^;,]+)/.exec(url);
  if (data) return MIME_EXT[data[1]] ?? fallback;
  const path = /\.([a-z0-9]{2,4})(?:[?#]|$)/i.exec(url.split('?')[0]);
  return path ? path[1].toLowerCase().replace('jpeg', 'jpg') : fallback;
}

/** Every file a session produced: strip, each pose, each GIF and video. */
export function sessionAssets(s: GallerySession): Asset[] {
  const out: Asset[] = [];
  const seen = new Set<string>();
  const add = (url: string | undefined, base: string, fallback: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ url, name: `${base}.${extOf(url, fallback)}` });
  };
  add(s.compositeUrl, 'strip', 'jpg');
  (s.rawPhotos ?? []).forEach((u, i) => add(u, `pose-${i + 1}`, 'jpg'));
  (s.livePhotos ?? []).forEach((l, i) => {
    add(l.gifUrl, `live-${i + 1}`, 'gif');
    add(l.videoUrl, `live-${i + 1}-video`, 'mp4');
  });
  return out;
}

/** The same picture no wider than `width` pixels, made by Cloudinary. Other addresses stay as they are. */
export function smallPicture(url: string, width: number): string {
  return url.replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)/, `$1c_limit,w_${width},q_auto,f_auto/`);
}

/** Newest day first, newest session first within a day. */
export function groupByDay<T extends GallerySession>(sessions: T[]): Array<{ day: string; sessions: T[] }> {
  const map = new Map<string, T[]>();
  for (const s of [...sessions].sort((a, b) => b.createdAt - a.createdAt)) {
    const k = dayKey(s.createdAt);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(s);
  }
  return [...map.entries()].map(([day, list]) => ({ day, sessions: list }));
}

/** Up to which moment the next part of the list goes, or undefined when the cloud has no more. */
export function goesOn(part: Array<{ createdAt: number }>, size: number, until: number): number | undefined {
  // Its last session comes again in the next part, because another one can be from the same moment.
  return part.length < size ? undefined : Math.min(part[size - 1].createdAt, until - 1);
}

export function filterSessions<T extends GallerySession>(sessions: T[], f: GalleryFilter): T[] {
  return sessions.filter(
    (s) => (!f.day || dayKey(s.createdAt) === f.day) && (!f.boothId || s.boothId === f.boothId) && (!f.consentOnly || s.consent?.granted === true)
  );
}

/** Sessions per day, keyed YYYY-MM-DD. */
export function dayCounts(sessions: GallerySession[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) out.set(dayKey(s.createdAt), (out.get(dayKey(s.createdAt)) ?? 0) + 1);
  return out;
}

/** Weeks of a month (YYYY-MM), Monday first. Cells outside the month are null. */
export function monthGrid(month: string): Array<Array<string | null>> {
  const [year, m] = month.split('-').map(Number);
  const first = (new Date(year, m - 1, 1).getDay() + 6) % 7;
  const days = new Date(year, m, 0).getDate();
  const cells: Array<string | null> = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Link to the page that shows an event's consented photos. */
export const eventShareHref = (origin: string, ownerId: string, eventId: string) => `${origin}/e/${encodeURIComponent(ownerId)}/${encodeURIComponent(eventId)}`;
