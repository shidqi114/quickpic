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

/** 1 for the same colour up to 21 for black on white. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** White or near-black, whichever reads better on `hex`. */
export const inkOn = (hex: string) => (luminance(hex) > 0.4 ? '#111111' : '#ffffff');

/** `color` on top of `behind`, or `ink` when the two are so close that it would vanish. */
export const seenOn = (behind: string, color: string, ink: string) => (contrast(color, behind) < 1.5 ? ink : color);

/** `hex` with `share` (0 to 1) of another colour in it. */
export function mix(hex: string, other: string, share: number): string {
  if (!isColor(hex) || !isColor(other)) return hex;
  const to = channels(other);
  return `#${channels(hex).map((v, i) => Math.round(v + (to[i] - v) * share).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of a pressed button: `hex` pulled toward black. */
export const pressColor = (hex: string, amount = 0.22) => mix(hex, '#000000', amount);
