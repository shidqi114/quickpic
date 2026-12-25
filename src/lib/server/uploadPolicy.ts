/** What the upload and delete routes accept. Pure: the routes and the tests share it. */
import { sessionFiles, sessionFolder } from '../booth/sessionAssets.ts';
import { MAX_UNLIMITED } from '../booth/settings.ts';

export const MAX_IMAGE_CHARS = 14 * 1024 * 1024; // ~10 MB of image as base64
export const MAX_VIDEO_CHARS = 60 * 1024 * 1024;

const IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const VIDEO = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/;
const SEGMENT = /^[A-Za-z0-9_-]{1,80}$/;
const TAG = /^[A-Za-z0-9_:-]{1,64}$/;

export interface UploadRequest {
  image: string;
  video: boolean;
  /** Under the caller's own folder. */
  folder: string;
  publicId?: string;
  tags: string[];
}

export type UploadRefusal = 'image' | 'size' | 'folder' | 'publicId' | 'tags';

/** `root` is where this caller may write, e.g. `quickpic/{ownerId}`. */
export function checkUpload(body: Record<string, unknown>, root: string): UploadRequest | UploadRefusal {
  const image = body.image;
  const video = body.resourceType === 'video';
  if (typeof image !== 'string' || !(video ? VIDEO : IMAGE).test(image)) return 'image';
  if (image.length > (video ? MAX_VIDEO_CHARS : MAX_IMAGE_CHARS)) return 'size';

  const sub = body.folder === undefined || body.folder === '' ? [] : typeof body.folder === 'string' ? body.folder.split('/') : null;
  if (!sub || sub.length > 4 || !sub.every((s) => SEGMENT.test(s))) return 'folder';

  const publicId = body.publicId;
  if (publicId !== undefined && !(typeof publicId === 'string' && SEGMENT.test(publicId))) return 'publicId';

  const tags = body.tags === undefined ? [] : body.tags;
  if (!Array.isArray(tags) || tags.length > 10 || !tags.every((t) => typeof t === 'string' && TAG.test(t))) return 'tags';

  return { image, video, folder: [root, ...sub].join('/'), publicId: publicId as string | undefined, tags: tags as string[] };
}

export const SHOTS_TAG = /^qp_shots_[A-Za-z0-9_]{6,64}$/;

export function checkGif(body: Record<string, unknown>, root: string) {
  const r = checkUpload({ image: 'data:image/png;base64,AA==', folder: body.folder, publicId: body.publicId, tags: body.tags }, root);
  if (typeof r === 'string') return r;
  if (typeof body.shotsTag !== 'string' || !SHOTS_TAG.test(body.shotsTag)) return 'tags' as const;
  return { shotsTag: body.shotsTag, folder: r.folder, publicId: r.publicId, tags: r.tags };
}

export interface StoredFile {
  publicId: string;
  video: boolean;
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
