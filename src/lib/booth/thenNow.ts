// Then & now: a guest holds up an old photo, and sees it over the camera's picture while they take the same pose again.
// Pure module: unit tests import it directly.
import type { SlotAdjustment, StickerItem, WelcomeLanguage } from '../../types/photobooth.ts';

/**
 * The part of the camera's picture that an old photo has to fill, as a share of its width and height. Larger would
 * need the photo so close to the lens that many cameras can't focus on it. The part has the shape of the camera's
 * own photos, so an old photo fits wherever a new one does.
 */
export const HELD = 0.6;

/** Seconds before the first pose: time to put the old photo away. */
export const POSE_SECONDS = 10;

/** Then & now needs a window for the old photo and one for the new. */
export const showsBoth = ({ slots }: { slots: unknown[] }) => slots.length > 1;

/** The labels on the old photo and on the new one. */
export const THEN_NOW: Record<WelcomeLanguage, [string, string]> = { en: ['THEN', 'NOW'], id: ['DULU', 'KINI'] };

/** In the lower left corner, clear of faces. */
const label = (content: string): StickerItem => ({ id: content, content, x: 17, y: 88, scale: 0.9, rotation: -4 });

/** Labels the first window with the old photo and the first one with a new photo. A guest can move or remove them, like any sticker. */
export function labelThenNow(slotIds: string[], windows: Record<string, SlotAdjustment>, language: WelcomeLanguage): Record<string, SlotAdjustment> {
  const [then, now] = THEN_NOW[language];
  const words = Object.values(THEN_NOW).flat();
  const old = slotIds.find((id) => windows[id]?.photoIndex === 0);
  const fresh = slotIds.find((id) => (windows[id]?.photoIndex ?? 0) > 0);
  return Object.fromEntries(
    Object.entries(windows).map(([id, window]) => {
      const others = (window.stickers ?? []).filter((s) => !words.includes(s.content));
      const mine = id === old ? [label(then)] : id === fresh ? [label(now)] : [];
      return [id, { ...window, stickers: [...others, ...mine] }];
    })
  );
}
