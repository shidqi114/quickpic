// Stickers a guest can put on a photo: emoji, and labels in our own type.
// Pure module: unit tests import it directly.
import type { StickerItem } from '../../types/photobooth.ts';

/** Only signs that Windows 10 can draw; newer ones show as an empty box there. */
export const EMOJI = [
  '😎', '😍', '🥳', '🔥', '✨', '💖', '❤️', '💋', '👑', '🕶️', '👓', '🥽', '🎩', '🎀', '🎉', '🎈',
  '🎤', '🥂', '📸', '✌️', '🌟', '💫', '🌈', '🦄', '🏆', '🥇', '💎',
];

const BLUE = { fill: '#1a4be0', ink: '#ffffff' };
const WHITE = { fill: '#ffffff', ink: '#111111' };
const BLACK = { fill: '#111111', ink: '#ffffff' };

/** The labels, with the colours they have on screen and on paper. */
export const LABELS: Record<string, { fill: string; ink: string }> = {
  BFF: BLUE,
  'GOOD VIBES ONLY': WHITE,
  'PARTY ANIMAL': BLACK,
  'BEST DAY EVER': BLUE,
  'VIP ACCESS': WHITE,
  'LIMITED EDITION': BLACK,
  '90s FEVER': BLUE,
  'VERIFIED GUEST': WHITE,
  'TOP TIER VIP': BLACK,
};

/** For an old photo and the one that matches it. Offered only beside an old photo. */
const PAIR: typeof LABELS = { THEN: WHITE, NOW: BLUE, DULU: WHITE, KINI: BLUE };

/** The colours of a label. Undefined for an emoji. */
export const labelOf = (content: string): { fill: string; ink: string } | undefined => LABELS[content] ?? PAIR[content];

/** Text sizes at scale 1, as a share of the photo's width. */
export const EMOJI_SIZE = 0.24;
export const LABEL_SIZE = 0.1;
/** Around a label's text, and its corners, as a share of the text size. */
export const LABEL_SHAPE = { x: 0.45, y: 0.28, corner: 0.2 };

export const SCALE_RANGE = [0.3, 3.5] as const;

/** Where new stickers land, in percent of the photo: near its edges, as faces are in the middle. */
const LABEL_SPOTS = [[50, 87], [50, 13], [50, 70], [50, 30]];
const EMOJI_SPOTS = [[80, 24], [20, 24], [20, 76], [80, 76], [50, 20], [50, 80]];
const TILT = [-6, 5, -3, 8, -8];

/** A new sticker, in the spot farthest from the others. */
export function newSticker(content: string, placed: StickerItem[]): StickerItem {
  const label = labelOf(content) !== undefined;
  const spots = label ? LABEL_SPOTS : EMOJI_SPOTS;
  const n = placed.length;
  const room = ([x, y]: number[]) => Math.min(...placed.map((s) => Math.hypot(s.x - x, s.y - y)));
  const farthest = spots.reduce((best, spot) => (room(spot) > room(best) ? spot : best));
  // With every spot taken it goes a little nearer the middle than the one already there.
  const full = room(farthest) < 10;
  const [x, y] = full ? spots[n % spots.length] : farthest;
  const nearer = full ? 6 * Math.floor(n / spots.length) : 0;
  return { id: crypto.randomUUID(), content, x, y: y + Math.sign(50 - y) * nearer, scale: label ? 1 : 1.3, rotation: TILT[n % TILT.length] };
}

/** Size and turn after a finger moved a corner or two fingers spread, seen from the sticker's middle. */
export function turned(sticker: StickerItem, from: [number, number], to: [number, number]): Pick<StickerItem, 'scale' | 'rotation'> {
  const angle = ([x, y]: [number, number]) => (Math.atan2(y, x) * 180) / Math.PI;
  const scale = sticker.scale * (Math.hypot(...to) / Math.max(1, Math.hypot(...from)));
  return {
    scale: Math.min(SCALE_RANGE[1], Math.max(SCALE_RANGE[0], scale)),
    rotation: (((sticker.rotation + angle(to) - angle(from)) % 360) + 360) % 360,
  };
}
