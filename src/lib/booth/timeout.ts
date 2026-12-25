// What a session gets when its clock runs out: every pick the guest
// didn't make falls back to the first frame, shots in order, Original filter.
import type { SlotAdjustment } from '../../types/photobooth.ts';
import { timeNow } from '../clock.ts';

type Shots = (string | null | undefined)[];

/** Indexes of the shots that were actually taken, in capture order. */
export const takenShots = (photos: Shots): number[] => photos.flatMap((p, i) => (p ? [i] : []));

/**
 * Keeps every slot the guest set to a real shot; any slot left unset or
 * pointing at an empty shot gets the next shot in order.
 */
export function fillSlotDefaults(slotIds: string[], photos: Shots, current: Record<string, SlotAdjustment | undefined> = {}): Record<string, SlotAdjustment> {
  const taken = takenShots(photos);
  return Object.fromEntries(
    slotIds.map((slotId, i) => {
      const adj = current[slotId];
      const photoIndex = adj && photos[adj.photoIndex] ? adj.photoIndex : taken.length ? taken[i % taken.length] : 0;
      return [slotId, { filter: 'none', ...adj, slotId, photoIndex }];
    })
  );
}

/** No answer on the consent screen means no consent. */
export function timeoutConsent(now = timeNow()) {
  return { granted: false, timestamp: now };
}
