// Uploads a session's files to Cloudinary and saves its record.
// Picks up where a failed attempt stopped: done files are listed in session.assets.
import { authHeader } from '@/lib/authHeader';
import { MAX_UPLOAD_CHARS, shrinkPicture } from '@/lib/picture';
import type { SavedSession } from '@/lib/sessionRecord';
import { isEmptied, sendRecord } from '@/lib/sessions';
import type { SessionAsset } from '@/types/photobooth';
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
  withoutAsset,
  type PlannedAsset,
} from './sessionAssets';

/** The gallery keeps pictures at this size, so the booth sends no more. The print uses the full picture. */
const GALLERY_EDGE = 2000;
/** The website itself waits less than this for Cloudinary. */
const PATIENCE_MS = { picture: 45_000, clip: 100_000 };

const pictureToSend = (src: string) => (src.startsWith('data:') ? shrinkPicture(src, GALLERY_EDGE, 'image/jpeg').catch(() => src) : src);

/** Only a clip that the website takes. */
const clipToSend = (src: string) => (src.startsWith('data:') && src.length <= MAX_UPLOAD_CHARS ? src : null);

type Sent = { url: string; publicId: string } | 'refused' | 'later';

/** The website's answers to a file that it will not take the next time either. */
const REFUSED = [400, 413, 422];

async function post(path: string, body: { folder: string; publicId: string } & Record<string, unknown>, patience: number): Promise<Sent> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(patience),
    });
    if (REFUSED.includes(res.status)) return 'refused';
    const { url, publicId } = (await res.json()) as { url?: string | null; publicId?: string };
    return url ? { url, publicId: publicId || `${body.folder}/${body.publicId}` } : 'later';
  } catch {
    return 'later';
  }
}

export interface UploadOutcome {
  session: SavedSession;
  /** Nothing is left to send. */
  complete: boolean;
}

/** `onStrip` hears the strip's address, as soon as a guest can open it. */
export async function uploadSession(input: SavedSession, retentionDays: number, onStrip: (url: string) => void): Promise<UploadOutcome> {
  // The server adds the Owner's own folder in front.
  const folder = sessionFolder(input);
  const tags = [expiryTag(input.createdAt, retentionDays), `qp_s_${input.id}`];
  let session: SavedSession = { ...input, expiresAt: expiresAt(input.createdAt, retentionDays) };

  const stateOf = (uploading: boolean) => `${session.assets?.length ?? 0} ${uploading}`;
  let saved = input.synced ? stateOf(true) : '';
  /** Only when there is something new in it: a failed try must not cost a write. False when it may not have arrived. */
  const save = async (uploading: boolean): Promise<boolean> => {
    if (stateOf(uploading) === saved) return true;
    session = { ...session, synced: true };
    saved = stateOf(uploading);
    return sendRecord({ ...session, uploading });
  };
  const add = (asset: SessionAsset) => {
    session = applyAssets(session, [...(session.assets ?? []), asset]);
  };

  const sendFile = async ({ kind, index, src }: PlannedAsset): Promise<Sent> => {
    const image = await (kind === 'live' ? clipToSend(src) : pictureToSend(src));
    if (!image) return 'refused';
    return post(
      '/api/upload',
      {
        image,
        folder,
        publicId: assetName(kind, index),
        resourceType: kind === 'live' ? 'video' : 'image',
        tags: kind === 'shot' ? [...tags, shotsTag(input.id)] : tags,
      },
      kind === 'live' ? PATIENCE_MS.clip : PATIENCE_MS.picture
    );
  };

  for (const file of remainingAssets(plannedAssets(session), session.assets)) {
    // Its photos can be deleted in the dashboard while the rest is still on its way.
    if (isEmptied(input.id)) return { session, complete: true };
    const sent = await sendFile(file);
    if (sent === 'later') {
      void save(true);
      return { session, complete: false };
    }
    if (sent === 'refused') {
      session = withoutAsset(session, file);
      continue;
    }
    add({ kind: file.kind, index: file.index, ...sent });
    if (file.kind === 'strip') {
      void save(true);
      onStrip(sent.url);
    }
  }

  if (gifDue(session)) {
    const gif = await post('/api/upload/gif', { shotsTag: shotsTag(input.id), folder, publicId: 'gif', tags }, PATIENCE_MS.clip);
    if (gif === 'later') {
      void save(true);
      return { session, complete: false };
    }
    if (gif !== 'refused') add({ kind: 'gif', ...gif });
  }
  // Without its record nobody finds the photos.
  return { complete: await save(false), session };
}
