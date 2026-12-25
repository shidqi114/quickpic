// Uploads a session's files to Cloudinary and saves its record.
// Picks up where a failed attempt stopped: done files are listed in session.assets.
import { isEmptied, savePhotoSession, type SavedSession } from '@/lib/sessions';
import type { SessionAsset } from '@/types/photobooth';
import { authHeader } from '@/lib/authHeader';
import { MAX_UPLOAD_CHARS, shrinkPicture } from '@/lib/picture';
import {
  applyAssets,
  assetName,
  expiresAt,
  expiryTag,
  gifDue,
  plannedAssets,
  remainingAssets,
  sessionFolder,
  shotsTag,
  uploadComplete,
} from '@/lib/booth/sessionAssets';

/** The gallery keeps pictures at this size, so the booth sends no more. The print uses the full picture. */
const GALLERY_EDGE = 2000;

const pictureToSend = (src: string) => (src.startsWith('data:') ? shrinkPicture(src, GALLERY_EDGE, 'image/jpeg').catch(() => src) : src);

/** A clip as a data URL. Null when it did not survive a restart, or is too large for the website. */
async function clipToSend(src: string): Promise<string | null> {
  if (!src.startsWith('blob:')) return src;
  try {
    const blob = await (await fetch(src)).blob();
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
    return data.length > MAX_UPLOAD_CHARS ? null : data;
  } catch {
    return null;
  }
}

async function post(path: string, body: unknown): Promise<{ url?: string; publicId?: string } | null> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return data?.url ? data : null;
  } catch {
    return null;
  }
}

export interface UploadOutcome {
  session: SavedSession;
  /** Gallery link; empty until the strip is up. */
  guestUrl: string;
  stripUrl?: string;
  complete: boolean;
}

export async function uploadSession(
  input: SavedSession,
  boothId: string | undefined,
  retentionDays: number,
): Promise<UploadOutcome> {
  // The server adds the Owner's own folder in front.
  const folder = sessionFolder(input);
  const expiry = expiryTag(input.createdAt, retentionDays);
  const assets: SessionAsset[] = [...(input.assets || [])];
  let session = { ...input, expiresAt: expiresAt(input.createdAt, retentionDays) };

  if (navigator.onLine !== false) {
    for (const item of remainingAssets(plannedAssets(session), assets)) {
      // Its photos can be deleted in the dashboard while the rest is still on its way.
      if (isEmptied(input.id)) break;
      const data = await (item.kind === 'live' ? clipToSend(item.src) : pictureToSend(item.src));
      if (!data) {
        // Without that clip the session can still complete.
        session = { ...session, livePhotos: session.livePhotos?.filter((l) => l.photoIndex !== item.index) };
        continue;
      }
      const name = assetName(item.kind, item.index);
      const up = await post('/api/upload', {
        image: data,
        folder,
        publicId: name,
        resourceType: item.kind === 'live' ? 'video' : 'image',
        tags: [expiry, `qp_s_${input.id}`, ...(item.kind === 'shot' ? [shotsTag(input.id)] : [])],
      });
      if (!up?.url) break; // offline or failing: try again later
      assets.push({ kind: item.kind, index: item.index, url: up.url, publicId: up.publicId || `${folder}/${name}` });
    }

    session = applyAssets(session, assets);
    if (gifDue(session) && !isEmptied(input.id)) {
      const gif = await post('/api/upload/gif', {
        shotsTag: shotsTag(input.id),
        folder,
        publicId: 'gif',
        tags: [expiry, `qp_s_${input.id}`],
      });
      if (gif?.url) session = applyAssets(session, [...assets, { kind: 'gif', url: gif.url, publicId: gif.publicId || `${folder}/gif` }]);
    }
  }

  const done = applyAssets(session, session.assets || assets);
  const stripUrl = done.assets.find((a) => a.kind === 'strip')?.url;
  const guestUrl = savePhotoSession(done, boothId);
  return {
    session: done,
    guestUrl: stripUrl ? guestUrl : '',
    stripUrl,
    complete: uploadComplete(done),
  };
}
