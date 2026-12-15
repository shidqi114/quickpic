// Gallery helpers for the owner dashboard.
// Pure module: unit tests import it directly.

export interface GallerySession {
  id: string;
  createdAt: number;
  boothId?: string;
  compositeUrl?: string;
  rawPhotos?: string[];
  livePhotos?: Array<{ gifUrl?: string; videoUrl?: string }>;
  consent?: { granted?: boolean };
  eventId?: string;
}

export interface Asset {
  url: string;
  name: string;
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

/** Local calendar day, YYYY-MM-DD. */
export function dayKey(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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

export function filterSessions<T extends GallerySession>(sessions: T[], f: { day?: string; boothId?: string; consentOnly?: boolean }): T[] {
  return sessions.filter(
    (s) => (!f.day || dayKey(s.createdAt) === f.day) && (!f.boothId || s.boothId === f.boothId) && (!f.consentOnly || s.consent?.granted === true)
  );
}

/** Sessions per day of a month (month is 0-11), keyed YYYY-MM-DD. */
export function dayCounts(sessions: GallerySession[], year: number, month: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sessions) {
    const d = new Date(s.createdAt);
    if (d.getFullYear() === year && d.getMonth() === month) out[dayKey(s.createdAt)] = (out[dayKey(s.createdAt)] ?? 0) + 1;
  }
  return out;
}

/** Weeks of a month, Monday first. Days outside the month are null. */
export function monthGrid(year: number, month: number): Array<Array<string | null>> {
  const p = (n: number) => String(n).padStart(2, '0');
  const first = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: Array<string | null> = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${p(month + 1)}-${p(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Link to the page that shows an event's consented photos. */
export const eventShareHref = (origin: string, ownerId: string, eventId: string) => `${origin}/e/${encodeURIComponent(ownerId)}/${encodeURIComponent(eventId)}`;
