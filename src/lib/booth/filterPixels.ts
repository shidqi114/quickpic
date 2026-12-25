// CSS colour filters, worked out pixel by pixel for browsers whose canvas has none (Safari).
// Pure module: unit tests import it directly.

/** Three rows of red, green, blue and a fixed amount. Colours run from 0 to 255. */
type Matrix = [number, number, number, number][];

/** From `from` (at 0) to no change (at 1). Beyond 1 it goes on in the same direction. */
const mix = (from: number[][], amount: number): Matrix =>
  from.map((row, i) => [...row.map((n, j) => n + ((i === j ? 1 : 0) - n) * amount), 0] as Matrix[number]);

const same = (scale: number, offset: number): Matrix => [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? scale : 0)).concat(offset) as Matrix[number]);

const LIGHT = [0.213, 0.715, 0.072];
const GREY = [0.2126, 0.7152, 0.0722];
const SEPIA = [[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]];
const HUE_SIN = [[-0.213, -0.715, 0.928], [0.143, 0.14, -0.283], [-0.787, 0.715, 0.072]];

/** The matrices of the Filter Effects standard, w3.org/TR/filter-effects-1. */
const STEP: Record<string, (n: number) => Matrix> = {
  brightness: (n) => same(n, 0),
  contrast: (n) => same(n, 127.5 * (1 - n)),
  saturate: (n) => mix([LIGHT, LIGHT, LIGHT], n),
  grayscale: (n) => mix([GREY, GREY, GREY], 1 - n),
  sepia: (n) => mix(SEPIA, 1 - n),
  'hue-rotate': (degrees) => {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    return [0, 1, 2].map((i) => [...[0, 1, 2].map((j) => LIGHT[j] + ((i === j ? 1 : 0) - LIGHT[j]) * cos + HUE_SIN[i][j] * sin), 0] as Matrix[number]);
  },
};

/** The steps of a filter such as `sepia(35%) contrast(115%)`. A blur is left out. */
const steps = (css: string): Matrix[] =>
  [...css.matchAll(/([a-z-]+)\((-?[\d.]+)(%|deg)?\)/g)].flatMap(([, name, n, unit]) => (STEP[name] ? [STEP[name](unit === '%' ? Number(n) / 100 : Number(n))] : []));

/** Changes the pixels in place. `data` is red, green, blue and opacity in turn, as a canvas gives it. */
export function filterPixels(data: Uint8ClampedArray, css: string) {
  // The array itself rounds and keeps every step between 0 and 255, as the standard asks.
  for (const [r, g, b] of steps(css)) {
    for (let i = 0; i < data.length; i += 4) {
      const [x, y, z] = [data[i], data[i + 1], data[i + 2]];
      data[i] = r[0] * x + r[1] * y + r[2] * z + r[3];
      data[i + 1] = g[0] * x + g[1] * y + g[2] * z + g[3];
      data[i + 2] = b[0] * x + b[1] * y + b[2] * z + b[3];
    }
  }
}
