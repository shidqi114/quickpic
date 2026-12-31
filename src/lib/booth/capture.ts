// Takes pictures from the camera that is on screen: a Canon's live view, or a webcam.
import { triggerHardwareDslrCapture } from '@/lib/hardware/daemon-client';

/** The long side of a photo that is kept: enough for a 4x6 print, at about 1 MB. */
const MAX_EDGE = 2400;

export interface Shot {
  /** As the guest saw themselves on screen. */
  mirror?: boolean;
  /** Only the middle of the picture: this share of its width and height, at the size of a whole one. */
  middle?: number;
}

const canonView = () => {
  const img = document.getElementById('dslr-liveview-stream') as HTMLImageElement | null;
  return img?.complete && img.naturalWidth > 0 ? img : null;
};

export const canonOnScreen = () => canonView() !== null;

/** What the camera shows now. Null until its first picture is there: a photo of that would be blank. */
export function cameraPicture(): { el: HTMLImageElement | HTMLVideoElement; width: number; height: number } | null {
  const canon = canonView();
  if (canon) return { el: canon, width: canon.naturalWidth, height: canon.naturalHeight };
  const video = document.querySelector('video');
  return video && video.readyState >= 2 && video.videoWidth ? { el: video, width: video.videoWidth, height: video.videoHeight } : null;
}

function toJpeg(el: CanvasImageSource, width: number, height: number, { mirror = false, middle = 1 }: Shot, quality: number): string | null {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  const [w, h] = [width * middle, height * middle];
  ctx.drawImage(el, (width - w) / 2, (height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/** The picture on screen, as a photo. */
export function liveFrame(shot: Shot = {}): string | null {
  const now = cameraPicture();
  return now && toJpeg(now.el, now.width, now.height, shot, 0.95);
}

/** Fires the Canon's shutter and gives its full photo. Null when that fails: the live view still has a picture. */
export async function canonPhoto(daemonUrl: string, shot: Shot = {}): Promise<string | null> {
  const result = await triggerHardwareDslrCapture(20_000, daemonUrl);
  if (!result.success || !result.base64) {
    console.warn('[Capture] No full photo from the Canon, the live view is used:', result.error);
    return null;
  }
  try {
    const img = new Image();
    img.src = result.base64;
    await img.decode();
    return toJpeg(img, img.naturalWidth, img.naturalHeight, shot, 0.92);
  } catch (err) {
    console.warn('[Capture] The Canon’s photo can’t be read:', err);
    return null;
  }
}
