/** What the upload and delete routes accept. Pure: the routes and the tests share it. */
import { boundedExpiryTag, sessionFiles, sessionFolder, shotsTag } from '../booth/sessionAssets.ts';
import { MAX_UNLIMITED } from '../booth/settings.ts';
import type { NavKey } from '../dashboard/access.ts';

export const MAX_IMAGE_CHARS = 14 * 1024 * 1024; // ~10 MB of image as base64
export const MAX_VIDEO_CHARS = 60 * 1024 * 1024;

const IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const VIDEO = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/;
const SEGMENT = /^[A-Za-z0-9_-]{1,80}$/;

export interface StoredFile {
  publicId: string;
  video: boolean;
}

/** A file to store, with its full name. Without one it gets a name of its own in `folder`. */
export interface Upload {
  image: string;
  video: boolean;
  folder: string;
  name?: string;
  tags: string[];
  /** A person needs a Role that opens one of these. */
  pages?: NavKey[];
}

export type UploadRefusal = 'image' | 'size' | 'folder' | 'publicId';

function badFile(image: unknown, video: boolean): UploadRefusal | null {
  if (typeof image !== 'string' || !(video ? VIDEO : IMAGE).test(image)) return 'image';
  return image.length > (video ? MAX_VIDEO_CHARS : MAX_IMAGE_CHARS) ? 'size' : null;
}

/** The session's folder that a booth names, or null when it isn't one. */
function sessionIn(folder: unknown): { id: string; sub: string } | null {
  const parts = typeof folder === 'string' ? folder.split('/') : [];
  return parts.length === 2 && parts.every((p) => SEGMENT.test(p)) ? { id: parts[1], sub: parts.join('/') } : null;
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []);
const FILES = new Map(sessionFiles(MAX_UNLIMITED).map((f) => [f.name, f.video]));

/** A booth stores the files of a session, each under its own name. The tags are ours: they decide when a file is deleted. */
export function checkBoothUpload(body: Record<string, unknown>, ownerId: string, now = Date.now()): Upload | UploadRefusal {
  const session = sessionIn(body.folder);
  if (!session) return 'folder';
  const name = body.publicId;
  const video = typeof name === 'string' ? FILES.get(name) : undefined;
  if (typeof name !== 'string' || video === undefined || name === 'gif') return 'publicId';
  const bad = badFile(body.image, video);
  if (bad) return bad;
  const tags = [boundedExpiryTag(strings(body.tags), now), `qp_s_${session.id}`, ...(name.startsWith('shot-') ? [shotsTag(session.id)] : [])];
  return { image: body.image as string, video, folder: `quickpic/${ownerId}/${session.sub}`, name, tags };
}

/** The GIF of a session, made from the shots that are already stored. */
export function checkGif(body: Record<string, unknown>, ownerId: string, now = Date.now()): (Pick<Upload, 'folder' | 'name' | 'tags'> & { shotsTag: string }) | UploadRefusal {
  const session = sessionIn(body.folder);
  if (!session) return 'folder';
  return {
    shotsTag: shotsTag(session.id),
    folder: `quickpic/${ownerId}/${session.sub}`,
    name: 'gif',
    tags: [boundedExpiryTag(strings(body.tags), now), `qp_s_${session.id}`],
  };
}

/** The dashboard stores the Owner's frames, logos and backgrounds. */
export function checkBrandUpload(body: Record<string, unknown>, ownerId: string): Upload | UploadRefusal {
  const frame = body.folder === 'quickpic_frames';
  if (!frame && body.folder) return 'folder';
  const bad = badFile(body.image, false);
  if (bad) return bad;
  return {
    image: body.image as string,
    video: false,
    folder: `quickpic_brand/${ownerId}${frame ? '/quickpic_frames' : ''}`,
    tags: [frame ? 'frame' : 'brand'],
    pages: frame ? ['frames'] : ['photobox', 'sharing'],
  };
}

/** The files of one session of this Owner, each by its exact name. Nothing in the request can point outside the Owner's folder. */
export function checkDelete(body: Record<string, unknown>, ownerId: string): StoredFile[] | 'owner' | 'id' | 'eventId' | 'shots' {
  const { id, eventId = '', shots } = body;
  if (!SEGMENT.test(ownerId)) return 'owner';
  if (typeof id !== 'string' || !SEGMENT.test(id)) return 'id';
  if (typeof eventId !== 'string') return 'eventId';
  if (typeof shots !== 'number' || !Number.isInteger(shots) || shots < 0 || shots > MAX_UNLIMITED) return 'shots';
  const folder = `quickpic/${ownerId}/${sessionFolder({ id, eventId })}`;
  return sessionFiles(shots).map(({ name, video }) => ({ publicId: `${folder}/${name}`, video }));
}
