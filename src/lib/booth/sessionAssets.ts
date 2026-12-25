// Which files a session uploads, where, how they are named and tagged, and when they expire.
// Pure module: unit tests import it directly.
import type { SessionAsset } from '../../types/photobooth.ts';
import { MAX_RETENTION_DAYS, MAX_UNLIMITED } from './settings.ts';

const DAY = 86_400_000;

export interface PlannedAsset {
  kind: SessionAsset['kind'];
  index?: number;
  src: string;
}

interface SessionLike {
  id: string;
  rawPhotos: string[];
  compositeUrl: string;
  livePhotos?: { photoIndex: number; gifUrl: string; videoUrl?: string }[];
  assets?: SessionAsset[];
}

function ymd(t: number): string {
  return new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
}

export function expiresAt(createdAt: number, retentionDays: number): number {
  return createdAt + retentionDays * DAY;
}

/** Tag naming the UTC day after which every asset carrying it may be deleted. */
export function expiryTag(createdAt: number, retentionDays: number): string {
  return `qp_exp_${ymd(expiresAt(createdAt, retentionDays))}`;
}

/** The expiry tag among a file's tags. Without one, or with one too far ahead, the last day that photos can stay. */
export function boundedExpiryTag(tags: string[], now: number): string {
  const last = expiryTag(now, MAX_RETENTION_DAYS);
  const asked = tags.find((t) => /^qp_exp_\d{8}$/.test(t));
  // Written year first, so the days compare as text.
  return asked && asked < last ? asked : last;
}

/** Expiry tags for days already past, newest first. */
export function pastExpiryTags(now: number, lookbackDays = 120): string[] {
  const out: string[] = [];
  for (let d = 1; d <= lookbackDays; d++) out.push(`qp_exp_${ymd(now - d * DAY)}`);
  return out;
}

/** Tag on the shots only, so Cloudinary can build the GIF from them. */
export function shotsTag(sessionId: string): string {
  return `qp_shots_${sessionId}`;
}

export function assetName(kind: SessionAsset['kind'], index?: number): string {
  return index === undefined ? kind : `${kind}-${String(index + 1).padStart(2, '0')}`;
}

/** A folder name the upload routes accept. */
export const safeSegment = (s: string, fallback: string) => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || fallback;

/** Where a session's files are, inside its Owner's folder. */
export const sessionFolder = (s: { id: string; eventId?: string }) => `${safeSegment(s.eventId || '', 'default')}/${safeSegment(s.id, 'session')}`;

/** Every file that a session with this many photos can have online. */
export function sessionFiles(shots: number): Array<{ name: string; video: boolean }> {
  const numbers = Array.from({ length: shots }, (_, i) => i);
  return [
    { name: assetName('strip'), video: false },
    { name: assetName('gif'), video: false },
    ...numbers.map((i) => ({ name: assetName('shot', i), video: false })),
    ...numbers.map((i) => ({ name: assetName('live', i), video: true })),
  ];
}

/** How many photos a session took. A clip can have a higher number than the photos that were kept. */
export const shotsTaken = (s: { rawPhotos?: string[]; livePhotos?: Array<{ photoIndex: number }>; assets?: SessionAsset[] }) =>
  Math.min(MAX_UNLIMITED, Math.ceil(Math.max(s.rawPhotos?.length ?? 0, ...(s.livePhotos ?? []).map((l) => l.photoIndex + 1), ...(s.assets ?? []).map((a) => (a.index ?? -1) + 1))));

export function plannedAssets(session: SessionLike): PlannedAsset[] {
  const out: PlannedAsset[] = [];
  if (session.compositeUrl) out.push({ kind: 'strip', src: session.compositeUrl });
  session.rawPhotos.forEach((src, index) => {
    if (src) out.push({ kind: 'shot', index, src });
  });
  (session.livePhotos || []).forEach((l) => {
    const src = l.videoUrl || l.gifUrl;
    if (src) out.push({ kind: 'live', index: l.photoIndex, src });
  });
  return out;
}

/** The session without a file that can't go online, so the rest still gets there. */
export function withoutAsset<T extends SessionLike>(session: T, { kind, index }: Pick<PlannedAsset, 'kind' | 'index'>): T {
  if (kind === 'strip') return { ...session, compositeUrl: '' };
  if (kind === 'shot') return { ...session, rawPhotos: session.rawPhotos.map((src, i) => (i === index ? '' : src)) };
  return { ...session, livePhotos: session.livePhotos?.filter((l) => l.photoIndex !== index) };
}

const same = (a: { kind: string; index?: number }, b: { kind: string; index?: number }) =>
  a.kind === b.kind && (a.index ?? -1) === (b.index ?? -1);

export function remainingAssets(planned: PlannedAsset[], done: SessionAsset[] = []): PlannedAsset[] {
  return planned.filter((p) => !done.some((d) => same(d, p)));
}

/** A GIF is due once every shot is up and there are at least two. */
export function gifDue(session: SessionLike): boolean {
  const done = session.assets || [];
  const shots = plannedAssets(session).filter((p) => p.kind === 'shot');
  return shots.length > 1 && remainingAssets(shots, done).length === 0 && !done.some((d) => d.kind === 'gif');
}

export function uploadComplete(session: SessionLike): boolean {
  return remainingAssets(plannedAssets(session), session.assets).length === 0 && !gifDue(session);
}

/** Swaps local sources for uploaded URLs; anything still local stays for the retry. */
export function applyAssets<T extends SessionLike>(session: T, assets: SessionAsset[]): T & { assets: SessionAsset[] } {
  const find = (kind: SessionAsset['kind'], index?: number) => assets.find((a) => same(a, { kind, index }))?.url;
  return {
    ...session,
    assets,
    compositeUrl: find('strip') || session.compositeUrl,
    rawPhotos: session.rawPhotos.map((src, i) => (src ? find('shot', i) || src : src)),
    livePhotos: session.livePhotos?.map((l) => {
      const url = find('live', l.photoIndex);
      return url ? { ...l, gifUrl: url, videoUrl: url } : l;
    }),
  };
}

/** What a session counts for. */
interface Counted {
  id: string;
  ownerId?: string;
  boothId?: string;
  createdAt: number;
  expiresAt: number;
  prints?: number;
}

/** What stays of a session once its photos are deleted. firestore.rules lists the same fields. */
export type EmptiedSession = Counted & { deletedAt: number };

export const emptied = ({ id, ownerId, boothId, createdAt, expiresAt, prints }: Counted, deletedAt: number): EmptiedSession => ({ id, ownerId, boothId, createdAt, expiresAt, prints, deletedAt });

export const hasPhotos = <T extends Counted>(s: T): s is Exclude<T, { deletedAt: number }> => !('deletedAt' in s);
