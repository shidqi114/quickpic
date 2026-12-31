'use client';

import { useEffect, useState } from 'react';
import { blurOf, sharpestFirst } from './bestShot';

type Photos = (string | null)[];

/** The long side a photo is judged at: movement still shows, and a slow computer has it done in a moment. */
const EDGE = 1000;

async function blurOfPhoto(src: string): Promise<number | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    const { width, height } = Object.assign(canvas, { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const grey = new Float32Array(width * height);
    for (let i = 0, p = 0; p < grey.length; i += 4, p++) grey[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    return blurOf(grey, width, height);
  } catch {
    return null;
  }
}

/** The photos from sharp to blurred, once all are judged. One after the other, so the screen keeps answering. */
export function useSharpest(photos: Photos, on: boolean): number[] {
  const [judged, setJudged] = useState<{ photos: Photos; order: number[] } | null>(null);
  useEffect(() => {
    if (!on || photos.filter(Boolean).length < 2) return;
    let alive = true;
    void (async () => {
      const blur: (number | null)[] = [];
      for (const photo of photos) {
        blur.push(photo ? await blurOfPhoto(photo) : null);
        if (!alive) return;
      }
      setJudged({ photos, order: sharpestFirst(blur) });
    })();
    return () => {
      alive = false;
    };
  }, [photos, on]);
  return judged?.photos === photos ? judged.order : [];
}
