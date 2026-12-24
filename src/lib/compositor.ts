import type { FrameTemplate, PhotoFilter, SlotAdjustment, StripFooter } from '@/types/photobooth';
import { filterCss, filterGrain, FilterDef } from '@/lib/booth/filters';
import { drawGrain } from '@/lib/booth/grain';

function applyFilterToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: PhotoFilter,
  custom: FilterDef[] = []
) {
  const css = filterCss(filter, custom);
  if (css === 'none' || typeof document === 'undefined') return;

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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    if (!src) {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 675;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 900, 675);
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.src = canvas.toDataURL();
      return;
    }

    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      // Graceful fallback image rather than rejecting/hanging
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 675;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 900, 675);
      }
      const fallback = new Image();
      fallback.onload = () => resolve(fallback);
      fallback.src = canvas.toDataURL();
    };
    img.src = src;
  });
}

/** Draws the finished strip at print size and returns it as a JPEG data URL. */
export async function renderCustomFrameSlotComposite(
  photoUrls: string[],
  template: FrameTemplate,
  slotAdjustments: Record<string, SlotAdjustment>,
  footer: StripFooter,
  customFilters: FilterDef[] = []
): Promise<string> {
  const images = await Promise.all(photoUrls.map(loadImage));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context not supported');

  // Collect all sticker image URLs across all slot adjustments to preload them
  const stickerUrlsToPreload: string[] = [];
  Object.values(slotAdjustments).forEach((adj) => {
    if (adj?.stickers && Array.isArray(adj.stickers)) {
      adj.stickers.forEach((st) => {
        if (
          st.emojiOrUrl &&
          (st.emojiOrUrl.startsWith('data:') ||
            st.emojiOrUrl.startsWith('http://') ||
            st.emojiOrUrl.startsWith('https://') ||
            st.emojiOrUrl.startsWith('/') ||
            st.emojiOrUrl.startsWith('blob:'))
        ) {
          if (!stickerUrlsToPreload.includes(st.emojiOrUrl)) {
            stickerUrlsToPreload.push(st.emojiOrUrl);
          }
        }
      });
    }
  });

  // Preload sticker images
  const loadedStickerImages = await Promise.all(
    stickerUrlsToPreload.map(async (url) => {
      try {
        const img = await loadImage(url);
        return { url, img };
      } catch {
        return { url, img: null };
      }
    })
  );
  const stickerImageMap = new Map<string, HTMLImageElement>();
  loadedStickerImages.forEach(({ url, img }) => {
    if (img) stickerImageMap.set(url, img);
  });

  const { category } = template;

  // Set high-res print canvas dimensions
  if (category === 'strip') {
    canvas.width = 1200;
    canvas.height = 3600; // Standard 2x6 inch @ 600 DPI
  } else if (category === '4r') {
    canvas.width = 2400;
    canvas.height = 3600; // Standard 4x6 inch @ 600 DPI
  } else if (category === 'square') {
    canvas.width = 2400;
    canvas.height = 2400;
  } else {
    canvas.width = 2480;
    canvas.height = 3508; // Standard A4 @ 300 DPI
  }

  // Draw frame background
  const bgColor = template.backgroundColor || '#FFFFFF';
  const accentColor = template.accentColor || '#E5E7EB';
  const textColor = template.textColor || '#1A1A1A';

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle border accent
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 12;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Draw template background frame image BEFORE slots (so photos render in front of template)
  if (template.overlayPngUrl) {
    try {
      const overlayImg = await loadImage(template.overlayPngUrl);
      ctx.drawImage(overlayImg, 0, 0, canvas.width, canvas.height);
    } catch (e) {
      console.warn('Failed to load frame background image:', e);
    }
  }

  const slots = template.slots || [];

  // Render each slot with its zoom, pan, aspect ratio, filter overlays, and stickers
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const adj = slotAdjustments[slot.id] || {
      slotId: slot.id,
      photoIndex: i % images.length,
      zoom: 1.0,
      panX: 0,
      panY: 0,
      filter: 'none',
      stickers: [],
    };

    const img = images[adj.photoIndex] || images[0];
    if (!img) continue;

    const slotPixelX = (slot.x / 100) * canvas.width;
    const slotPixelY = (slot.y / 100) * canvas.height;
    const slotPixelW = (slot.width / 100) * canvas.width;
    const slotPixelH = (slot.height / 100) * canvas.height;

    // Create offscreen slot canvas
    const slotCanvas = document.createElement('canvas');
    slotCanvas.width = Math.max(1, Math.round(slotPixelW));
    slotCanvas.height = Math.max(1, Math.round(slotPixelH));
    const slotCtx = slotCanvas.getContext('2d');

    if (slotCtx) {
      slotCtx.save();
      // Clip to slot bounds
      slotCtx.beginPath();
      slotCtx.rect(0, 0, slotCanvas.width, slotCanvas.height);
      slotCtx.clip();

      // Fit image preserving aspect ratio (object-fit: cover)
      const imgNaturalW = img.naturalWidth || img.width || 4;
      const imgNaturalH = img.naturalHeight || img.height || 3;
      const imgAspect = imgNaturalW / imgNaturalH;
      const slotAspect = slotCanvas.width / slotCanvas.height;

      let drawW = slotCanvas.width;
      let drawH = slotCanvas.height;
      if (imgAspect > slotAspect) {
        drawH = slotCanvas.height;
        drawW = slotCanvas.height * imgAspect;
      } else {
        drawW = slotCanvas.width;
        drawH = slotCanvas.width / imgAspect;
      }

      // Apply zoom & pan translation from slot center
      const zoom = adj.zoom ?? 1.0;
      const panX = adj.panX ?? 0;
      const panY = adj.panY ?? 0;

      const centerX = slotCanvas.width / 2;
      const centerY = slotCanvas.height / 2;
      slotCtx.translate(centerX + panX * 2, centerY + panY * 2);
      slotCtx.scale(zoom, zoom);
      slotCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      slotCtx.restore();

      // Apply per-slot filter overlay
      if (adj.filter && adj.filter !== 'none') {
        applyFilterToCanvas(slotCtx, slotCanvas.width, slotCanvas.height, adj.filter, customFilters);
        drawGrain(slotCtx, slotCanvas.width, slotCanvas.height, filterGrain(adj.filter, customFilters));
      }

      // Render stickers on top of the slot photo
      if (adj.stickers && Array.isArray(adj.stickers) && adj.stickers.length > 0) {
        for (const sticker of adj.stickers) {
          if (!sticker.emojiOrUrl) continue;

          // Compute sticker position inside slot
          let posX = sticker.x;
          let posY = sticker.y;
          if (posX >= 0 && posX <= 1) {
            posX = posX * slotCanvas.width;
          } else if (posX > 1 && posX <= 100) {
            posX = (posX / 100) * slotCanvas.width;
          }

          if (posY >= 0 && posY <= 1) {
            posY = posY * slotCanvas.height;
          } else if (posY > 1 && posY <= 100) {
            posY = (posY / 100) * slotCanvas.height;
          }

          const scale = sticker.scale ?? 1.0;
          const rotationRad = ((sticker.rotation || 0) * Math.PI) / 180;

          const isImgUrl =
            sticker.emojiOrUrl.startsWith('data:') ||
            sticker.emojiOrUrl.startsWith('http://') ||
            sticker.emojiOrUrl.startsWith('https://') ||
            sticker.emojiOrUrl.startsWith('/') ||
            sticker.emojiOrUrl.startsWith('blob:');

          if (isImgUrl && stickerImageMap.has(sticker.emojiOrUrl)) {
            const stImg = stickerImageMap.get(sticker.emojiOrUrl)!;
            const stAspect = (stImg.naturalWidth || stImg.width || 1) / (stImg.naturalHeight || stImg.height || 1);
            const baseSize = slotCanvas.width * 0.28 * scale;
            const sW = baseSize;
            const sH = baseSize / stAspect;

            slotCtx.save();
            slotCtx.translate(posX, posY);
            slotCtx.rotate(rotationRad);
            slotCtx.drawImage(stImg, -sW / 2, -sH / 2, sW, sH);
            slotCtx.restore();
          } else {
            // Render emoji or styled stamp badge
            slotCtx.save();
            slotCtx.translate(posX, posY);
            slotCtx.rotate(rotationRad);

            const isStamp = sticker.emojiOrUrl.length > 3;
            if (isStamp) {
              const fontSize = Math.max(16, Math.round(slotCanvas.width * 0.075 * scale));
              slotCtx.font = `900 ${fontSize}px sans-serif`;
              const textMetrics = slotCtx.measureText(sticker.emojiOrUrl);
              const padX = fontSize * 0.8;
              const padY = fontSize * 0.4;
              const boxW = textMetrics.width + padX * 2;
              const boxH = fontSize + padY * 2;

              // Draw badge background
              slotCtx.fillStyle = 'rgba(0, 0, 0, 0.75)';
              slotCtx.beginPath();
              slotCtx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, fontSize * 0.3);
              slotCtx.fill();
              slotCtx.strokeStyle = '#f472b6'; // pink-400
              slotCtx.lineWidth = Math.max(2, fontSize * 0.08);
              slotCtx.stroke();

              slotCtx.fillStyle = '#fbcfe8'; // pink-200
              slotCtx.textAlign = 'center';
              slotCtx.textBaseline = 'middle';
              slotCtx.fillText(sticker.emojiOrUrl, 0, 0);
            } else {
              const fontSize = Math.max(24, Math.round(slotCanvas.width * 0.24 * scale));
              slotCtx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
              slotCtx.textAlign = 'center';
              slotCtx.textBaseline = 'middle';
              slotCtx.fillText(sticker.emojiOrUrl, 0, 0);
            }
            slotCtx.restore();
          }
        }
      }

      // Draw slot onto master canvas with optional rotation
      ctx.save();
      if (slot.rotation) {
        const slotCenterX = slotPixelX + slotPixelW / 2;
        const slotCenterY = slotPixelY + slotPixelH / 2;
        ctx.translate(slotCenterX, slotCenterY);
        ctx.rotate((slot.rotation * Math.PI) / 180);
        ctx.drawImage(slotCanvas, -slotPixelW / 2, -slotPixelH / 2, slotPixelW, slotPixelH);

        // Slot border
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 6;
        ctx.strokeRect(-slotPixelW / 2, -slotPixelH / 2, slotPixelW, slotPixelH);
      } else {
        ctx.drawImage(slotCanvas, slotPixelX, slotPixelY, slotPixelW, slotPixelH);

        // Slot border
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 6;
        ctx.strokeRect(slotPixelX, slotPixelY, slotPixelW, slotPixelH);
      }
      ctx.restore();
    }
  }

  // Draw branding footer (if enabled)
  if (template.includeText !== false) {
    const footerY = canvas.height - 180;
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';

    const maxWidth = canvas.width * 0.9;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(footer.title, canvas.width / 2, footerY, maxWidth);

    ctx.font = '36px sans-serif';
    ctx.globalAlpha = 0.75;
    ctx.fillText(footer.date, canvas.width / 2, footerY + 60, maxWidth);
    ctx.globalAlpha = 1.0;
  }

  return canvas.toDataURL('image/jpeg', 0.95);
}
