/**
 * Smart pick: finds the sharpest of a guest's photos. It judges focus and movement, not faces or closed eyes.
 * Pure module: unit tests import it directly. useSharpest.ts reads the pixels.
 */

/** Neighbours that are averaged to blur a picture once more. */
const SPAN = 9;

/** The blur along one direction: a sharp picture changes a lot when it is blurred again, a soft one hardly. */
function blurAlong(grey: ArrayLike<number>, length: number, lines: number, step: number, lineStep: number): number {
  const half = SPAN >> 1;
  let before = 0;
  let lost = 0;
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    let sum = 0;
    for (let i = 0; i < SPAN; i++) sum += grey[start + i * step];
    let soft = sum / SPAN;
    for (let i = half + 1; i < length - half; i++) {
      sum += grey[start + (i + half) * step] - grey[start + (i - half - 1) * step];
      const softNext = sum / SPAN;
      const change = Math.abs(grey[start + i * step] - grey[start + (i - 1) * step]);
      before += change;
      lost += Math.max(0, change - Math.abs(softNext - soft));
      soft = softNext;
    }
  }
  return before > 0 ? 1 - lost / before : 1;
}

/**
 * How blurred a grey picture is, from 0 (sharp) to 1, as Crete and others measure it ("The blur effect", 2007).
 * What is in the picture matters far less than when edges are counted, so a busy pose doesn't win by itself.
 */
export const blurOf = (grey: ArrayLike<number>, width: number, height: number): number =>
  Math.max(blurAlong(grey, width, height, 1, width), blurAlong(grey, height, width, width, 1));

/** The photos from sharp to blurred. One without a number was never taken, or can't be read. */
export const sharpestFirst = (blur: (number | null)[]): number[] =>
  blur.flatMap((b, i) => (b === null ? [] : [{ b, i }])).sort((x, y) => x.b - y.b || x.i - y.i).map(({ i }) => i);
