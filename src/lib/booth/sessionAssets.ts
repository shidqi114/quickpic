// Which files a session uploads, how they are named and tagged, and when they expire.
// Pure module: unit tests import it directly.
import type { SessionAsset } from '../../types/photobooth.ts';

export const DEFAULT_RETENTION_DAYS = 7;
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

/** True for URLs that only exist on this machine. */
export function isLocalSrc(src: string): boolean {
  return src.startsWith('data:') || src.startsWith('blob:');
}
