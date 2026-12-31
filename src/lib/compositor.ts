import type { FrameTemplate, PhotoFilter, SlotAdjustment, StickerItem, StripFooter } from '@/types/photobooth';
import { filterCss, filterGrain, FilterDef } from '@/lib/booth/filters';
import { filterPixels } from '@/lib/booth/filterPixels';
import { drawGrain } from '@/lib/booth/grain';
import { BORDER, FOOTER_LINE, footerSize, PRINT_SIZE } from '@/lib/booth/printSize';
import { EMOJI_SIZE, LABEL_SHAPE, LABEL_SIZE, labelOf } from '@/lib/booth/stickers';

const FONT = '"Bricolage Grotesque", sans-serif';
/** The heavy, narrow type of the booth's titles. */
const POSTER = '"Bricolage Poster", sans-serif';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

function applyFilterToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: PhotoFilter,
  custom: FilterDef[] = []
) {
  const css = filterCss(filter, custom);
  if (css === 'none' || typeof document === 'undefined') return;

  // Safari's canvas has no filters.
  if (ctx.filter === undefined) {
    const picture = ctx.getImageData(0, 0, width, height);
    filterPixels(picture.data, css);
    ctx.putImageData(picture, 0, 0);
    return;
  }

  // Redraw the canvas through the same CSS filter the editor preview uses.
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = height;
  copy.getContext('2d')?.drawImage(ctx.canvas, 0, 0, width, height, 0, 0, width, height);
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.filter = css;
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
}

const PATIENCE_MS = 8_000;

/** Null when the picture can't be read, or has not arrived in time. */
async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const img = new Image();
  if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
  return new Promise((resolve) => {
    const late = setTimeout(() => resolve(null), PATIENCE_MS);
    img.onload = () => {
      clearTimeout(late);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(late);
      resolve(null);
    };
    img.src = src;
  });
}

/** Draws a sticker as ui/Sticker.tsx shows it. */
function drawSticker(ctx: CanvasRenderingContext2D, { content, x, y, scale, rotation }: StickerItem) {
  const { width, height } = ctx.canvas;
  const label = labelOf(content);
  const size = width * (label ? LABEL_SIZE : EMOJI_SIZE) * scale;
  ctx.save();
  ctx.translate((x / 100) * width, (y / 100) * height);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (label) {
    ctx.font = `800 ${size}px ${POSTER}`;
    const w = ctx.measureText(content).width + size * LABEL_SHAPE.x * 2;
    const h = size * (1 + LABEL_SHAPE.y * 2);
    ctx.fillStyle = label.fill;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, size * LABEL_SHAPE.corner);
    ctx.fill();
    ctx.fillStyle = label.ink;
  } else {
    ctx.font = `${size}px ${EMOJI_FONT}`;
  }
  ctx.fillText(content, 0, 0);
  ctx.restore();
}

/** Marks one photo of a copied booth (booth/genuine.ts). Every photo gets it, so no part of the strip is left clean. */
function drawStamp(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number) {
  const size = Math.min(w / 6, h / 3);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-Math.PI / 9);
  ctx.globalAlpha = 0.8;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${size}px ${POSTER}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size / 6;
  ctx.strokeStyle = '#111';
  ctx.fillStyle = '#fff';
  ctx.strokeText(text, 0, 0, w * 0.95);
  ctx.fillText(text, 0, 0, w * 0.95);
  ctx.restore();
}

/**
 * Draws the finished strip at print size and returns it as a JPEG data URL. ui/FramePreview.tsx shows the same picture.
 * Fails when there is no photo to draw. An Owner's picture that can't be read is left out.
 */
export async function renderStrip(
  photoUrls: string[],
  template: FrameTemplate,
  adjustments: Record<string, SlotAdjustment>,
  footer: StripFooter,
  customFilters: FilterDef[] = []
): Promise<string> {
  const [images, overlay] = await Promise.all([
    Promise.all(photoUrls.map(loadImage)),
    template.overlayPngUrl ? loadImage(template.overlayPngUrl).then((img) => img ?? loadImage(template.overlayPngUrl!)) : null,
    // A canvas does not wait for its fonts.
    ...[`500 20px ${FONT}`, `800 20px ${POSTER}`].map((font) => document.fonts.load(font).catch(() => {})),
  ]);
  const anyPhoto = images.find(Boolean);
  if (!anyPhoto) throw new Error('No photo to draw');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context not supported');
  const { width, height } = Object.assign(canvas, PRINT_SIZE[template.category]);

  ctx.fillStyle = template.backgroundColor;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = template.accentColor;
  ctx.lineWidth = BORDER.line;
  ctx.strokeRect(BORDER.inset, BORDER.inset, width - BORDER.inset * 2, height - BORDER.inset * 2);
  // The Owner's picture lies under the photos.
  if (overlay) ctx.drawImage(overlay, 0, 0, width, height);

  template.slots.forEach((slot, i) => {
    const adj = adjustments[slot.id];
    const img = images[adj?.photoIndex ?? i % images.length] ?? anyPhoto;
    const [x, y] = [(slot.x / 100) * width, (slot.y / 100) * height];
    const [w, h] = [(slot.width / 100) * width, (slot.height / 100) * height];

    const photo = document.createElement('canvas');
    photo.width = Math.max(1, Math.round(w));
    photo.height = Math.max(1, Math.round(h));
    const p = photo.getContext('2d');
    if (!p) return;
    // Fills the window and keeps its proportions, like object-fit: cover.
    const scale = Math.max(photo.width / img.width, photo.height / img.height);
    p.drawImage(img, (photo.width - img.width * scale) / 2, (photo.height - img.height * scale) / 2, img.width * scale, img.height * scale);
    if (adj?.filter && adj.filter !== 'none') {
      applyFilterToCanvas(p, photo.width, photo.height, adj.filter, customFilters);
      drawGrain(p, photo.width, photo.height, filterGrain(adj.filter, customFilters));
    }
    adj?.stickers?.forEach((sticker) => drawSticker(p, sticker));

    ctx.drawImage(photo, x, y, w, h);
    ctx.lineWidth = BORDER.window;
    ctx.strokeRect(x, y, w, h);
    if (footer.watermark) drawStamp(ctx, footer.watermark, x, y, w, h);
  });

  if (template.includeText !== false) {
    const size = footerSize(template.category);
    const line = height * FOOTER_LINE;
    ctx.fillStyle = template.textColor;
    ctx.textAlign = 'center';
    ctx.font = `800 ${width * size.title}px ${POSTER}`;
    ctx.fillText(footer.title, width / 2, line, width * 0.9);
    ctx.font = `500 ${width * size.date}px ${FONT}`;
    ctx.globalAlpha = 0.8;
    ctx.fillText(footer.date, width / 2, line + width * size.date * 1.5, width * 0.9);
  }

  const strip = canvas.toDataURL('image/jpeg', 0.95);
  // What a browser answers when it has no memory left.
  if (strip === 'data:,') throw new Error('Strip not drawn');
  return strip;
}
