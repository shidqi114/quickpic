import { authHeader } from '@/lib/authHeader';
import { isFirebaseConfigured } from '@/lib/firebase';
import { shrinkPicture } from '@/lib/picture';
import { OfflineError } from '@/lib/problem';

/** Thrown when a picked file can't be opened as a picture. */
export class BadPicture extends Error {}

/** The text to show when picking or uploading a picture fails. */
export const uploadProblem = (err: unknown) => (err instanceof BadPicture ? 'common.badPicture' : 'common.uploadFailed');

/** Reads an image file, shrinks it to `max` px on the long side, and returns a data URL. */
export async function shrinkImage(file: File, max: number, type: 'image/png' | 'image/jpeg'): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    return await shrinkPicture(url, max, type);
  } catch {
    throw new BadPicture(file.name);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Stores a picture under the Owner's own folder and returns its address. The demo has no storage and keeps the picture itself. */
export async function uploadPicture(data: string, kind: 'brand' | 'frame'): Promise<string> {
  if (!data.startsWith('data:') || !isFirebaseConfigured) return data;
  const headers = { 'Content-Type': 'application/json', ...(await authHeader()) };
  const body = JSON.stringify({ image: data, folder: kind === 'frame' ? 'quickpic_frames' : '' });
  const res = await fetch('/api/upload', { method: 'POST', headers, body }).catch(() => {
    throw new OfflineError();
  });
  const { url } = (await res.json().catch(() => ({}))) as { url?: string | null };
  if (!url) throw new Error(`Upload refused (${res.status})`);
  return url;
}
