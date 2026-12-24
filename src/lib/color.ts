// Colours typed by the Owner, always written #rrggbb.
// Pure module: unit tests import it directly.

export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or near-black, whichever reads better on `hex`. */
export const inkOn = (hex: string) => (luminance(hex) > 0.4 ? '#111111' : '#ffffff');

/** The colour of a pressed button: `hex` pulled toward black. */
export function pressColor(hex: string, amount = 0.22): string {
  if (!isColor(hex)) return hex;
  return `#${channels(hex).map((v) => Math.round(v * (1 - amount)).toString(16).padStart(2, '0')).join('')}`;
}
