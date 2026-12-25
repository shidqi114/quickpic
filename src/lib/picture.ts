/** The website refuses requests over 4.5 MB. Anything sent to it stays below this many characters. */
export const MAX_UPLOAD_CHARS = 4_000_000;

/** A file with its content inside its address, so it can be kept and sent. */
export const asDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/**
 * Draws a picture at most `max` px on its long side and returns it as a data URL. One that is still
 * too large to send is packed as WebP. Fails when the picture can't be opened.
 */
export async function shrinkPicture(src: string, max: number, type: 'image/png' | 'image/jpeg'): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && src.startsWith('data:') && src.length <= MAX_UPLOAD_CHARS) return src;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const data = c.toDataURL(type, 0.9);
  return data.length > MAX_UPLOAD_CHARS ? c.toDataURL('image/webp', 0.9) : data;
}
