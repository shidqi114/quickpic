import { authHeader } from '@/lib/authHeader';

/** Reads an image file, shrinks it to `max` px on the long side, and returns a data URL. */
export async function shrinkImage(file: File, max: number, type: 'image/png' | 'image/jpeg'): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads a data URL to the CDN; when that is unavailable, keeps the data URL so the booth still gets it. */
export async function uploadDataUrl(data: string, folder: string, tags: string[]): Promise<string> {
  if (!data.startsWith('data:')) return data;
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      // The server files it under the Owner's own brand folder.
      body: JSON.stringify({ image: data, folder: folder === 'quickpic_brand' ? '' : folder, tags }),
    });
    const json = (await res.json()) as { url?: string | null };
    if (json.url) return json.url;
  } catch {
    // offline: fall through
  }
  return data;
}

export async function uploadBrandImage(file: File, kind: 'logo' | 'background'): Promise<string> {
  const data = await shrinkImage(file, kind === 'logo' ? 512 : 1920, kind === 'logo' ? 'image/png' : 'image/jpeg');
  return uploadDataUrl(data, 'quickpic_brand', ['brand']);
}
