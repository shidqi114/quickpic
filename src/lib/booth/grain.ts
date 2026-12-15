import type { CSSProperties } from 'react';

// One noise tile for the screen and the print, sized as a share of the slot width,
// so grain looks the same in the editor and on paper.
const TILE = 128;
const PER_WIDTH = 6;
let tile: HTMLCanvasElement | null = null;
let tileUrl = '';

function noiseTile(): HTMLCanvasElement {
  if (tile) return tile;
  tile = document.createElement('canvas');
  tile.width = tile.height = TILE;
  const ctx = tile.getContext('2d')!;
  const img = ctx.createImageData(TILE, TILE);
  let seed = 1234567;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const v = seed >> 23;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tile;
}

const strength = (amount: number) => Math.min(100, Math.max(0, amount)) / 100 * 0.55;

/** Overlay style for an element over a photo; null when there is no grain. */
export function grainStyle(amount: number | undefined): CSSProperties | null {
  if (!amount || typeof document === 'undefined') return null;
  if (!tileUrl) tileUrl = noiseTile().toDataURL();
  return {
    backgroundImage: `url(${tileUrl})`,
    backgroundSize: `calc(100% / ${PER_WIDTH}) auto`,
    mixBlendMode: 'overlay',
    opacity: strength(amount),
    imageRendering: 'pixelated',
    pointerEvents: 'none',
  };
}

/** Draws grain over the whole canvas, matching grainStyle. */
export function drawGrain(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number | undefined) {
  if (!amount || typeof document === 'undefined') return;
  const pattern = ctx.createPattern(noiseTile(), 'repeat');
  if (!pattern) return;
  const scale = width / PER_WIDTH / TILE;
  pattern.setTransform(new DOMMatrix().scale(scale));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = strength(amount);
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
