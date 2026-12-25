// Measures of the finished picture, shared by the print and its preview on screen.
// Pure module: unit tests import it directly.
import type { FrameCategory, FrameTemplate } from '../../types/photobooth.ts';

/** Pixels: 600 per inch, and 300 for an A4. */
export const PRINT_SIZE: Record<FrameCategory, { width: number; height: number }> = {
  strip: { width: 1200, height: 3600 },
  '4r': { width: 2400, height: 3600 },
  square: { width: 2400, height: 2400 },
  a4: { width: 2480, height: 3508 },
};

/** Width / height of a frame. */
export const frameAspect = ({ aspectRatio, category }: Pick<FrameTemplate, 'aspectRatio' | 'category'>) =>
  aspectRatio ?? PRINT_SIZE[category].width / PRINT_SIZE[category].height;

/** The two lines at the bottom: their sizes as a share of the width, and where the first one stands. */
export const footerSize = (category: FrameCategory) => (category === 'strip' ? { title: 0.07, date: 0.04 } : { title: 0.05, date: 0.0275 });
export const FOOTER_LINE = 0.95;

/** Lines the frame's accent colour draws, in print pixels. */
export const BORDER = { inset: 20, line: 12, window: 6 };
