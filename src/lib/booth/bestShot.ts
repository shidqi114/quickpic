/**
 * Smart Capture: picks the best of the photos a guest took, so the strip gets
 * the sharpest, best-framed shots without anyone squinting at a small screen.
 * No competitor booth we found chooses shots for the guest — this does.
 *
 * The scoring is pure and testable here. Measuring a photo's sharpness and
 * finding faces needs a canvas and the browser's detector, so those live in the
 * browser-only helpers at the bottom, guarded so this module still imports on
 * the server and under the test runner.
 */

export interface ShotMetrics {
  /** Focus/detail: variance of the Laplacian. Higher is sharper. Compared within one set. */
  sharpness: number;
  /** Faces found, when the browser could look. Undefined means not measured. */
  faces?: number;
}

/** Weights: sharpness leads; a shot with a face edges out an equally sharp empty one. */
const SHARP_WEIGHT = 0.8;
const FACE_WEIGHT = 0.2;
/** Below this share of the sharpest shot, a photo reads as blurry. */
const BLUR_FLOOR = 0.35;

/** 0..1 score for each shot, judged relative to the sharpest in the set. */
export function scoreShots(metrics: ShotMetrics[]): number[] {
  const max = Math.max(0, ...metrics.map((m) => (Number.isFinite(m.sharpness) ? m.sharpness : 0)));
  const anyFaces = metrics.some((m) => typeof m.faces === 'number');
  return metrics.map((m) => {
    const sharp = max > 0 ? Math.max(0, Math.min(1, (Number.isFinite(m.sharpness) ? m.sharpness : 0) / max)) : 0;
    if (!anyFaces) return sharp;
    const face = (m.faces ?? 0) > 0 ? 1 : 0;
    return SHARP_WEIGHT * sharp + FACE_WEIGHT * face;
  });
}

/** Photo indices from best to worst. Stable: equal scores keep their original order. */
export function rankShots(metrics: ShotMetrics[]): number[] {
  const score = scoreShots(metrics);
  return metrics.map((_, i) => i).sort((a, b) => score[b] - score[a] || a - b);
}

/**
 * Which photo to drop into each of `slots` windows, best first and each photo used
 * once, so "Auto-pick best" fills a strip in one tap. Falls back to order when there
 * are fewer photos than windows.
 */
export function bestOrder(metrics: ShotMetrics[], slots: number): number[] {
  const ranked = rankShots(metrics);
  const out: number[] = [];
  for (let i = 0; i < slots; i++) out.push(ranked[i % Math.max(1, ranked.length)] ?? 0);
  return out;
}

/** UI flags for one shot, judged against the set's best sharpness. */
export function shotFlags(metrics: ShotMetrics[], index: number): { blurry: boolean } {
  const max = Math.max(0, ...metrics.map((m) => (Number.isFinite(m.sharpness) ? m.sharpness : 0)));
  const s = metrics[index]?.sharpness ?? 0;
  return { blurry: max > 0 && s / max < BLUR_FLOOR };
}

// ---- Browser-only measurement (not imported under tests) --------------------

/** Downscaled edge: enough to judge focus, cheap to compute. */
const SAMPLE = 160;

/**
 * Sharpness of an image as the variance of its Laplacian over a small grayscale
 * copy. Browser only; resolves 0 when it can't be measured, so a caller can rank
 * whatever it got.
 */
export async function measureSharpness(src: string): Promise<number> {
  if (typeof document === 'undefined') return 0;
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    const scale = Math.min(1, SAMPLE / Math.max(1, Math.max(img.naturalWidth, img.naturalHeight)));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    // Grayscale.
    const g = new Float64Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) g[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // 4-neighbour Laplacian variance over the interior.
    let sum = 0;
    let sum2 = 0;
    let n = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
        sum += lap;
        sum2 += lap * lap;
        n++;
      }
    }
    if (n === 0) return 0;
    const mean = sum / n;
    return sum2 / n - mean * mean;
  } catch {
    return 0;
  }
}

/** Faces in an image via the browser's FaceDetector, when present. Undefined when it can't look. */
export async function countFaces(src: string): Promise<number | undefined> {
  const Detector = (globalThis as { FaceDetector?: new (opts?: unknown) => { detect(img: CanvasImageSource): Promise<unknown[]> } }).FaceDetector;
  if (typeof document === 'undefined' || !Detector) return undefined;
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    const faces = await new Detector({ fastMode: true, maxDetectedFaces: 8 }).detect(img);
    return Array.isArray(faces) ? faces.length : undefined;
  } catch {
    return undefined;
  }
}

/** Measures every photo for ranking. Nulls (empty slots) score lowest. Browser only. */
export async function measureShots(photos: (string | null)[]): Promise<ShotMetrics[]> {
  return Promise.all(
    photos.map(async (src) => {
      if (!src) return { sharpness: 0 } as ShotMetrics;
      const [sharpness, faces] = await Promise.all([measureSharpness(src), countFaces(src)]);
      return { sharpness, faces };
    })
  );
}
