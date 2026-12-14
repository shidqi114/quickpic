// What a session gets when its clock runs out: every pick the guest
// didn't make falls back to the first frame, shots in order, Original filter.

export interface DefaultSlotAdjustment {
  slotId: string;
  photoIndex: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  filter: string;
}

/** Indexes of the shots that were actually taken, in capture order. */
export function takenShots(photos: (string | null | undefined)[]): number[] {
  const out: number[] = [];
  photos.forEach((p, i) => {
    if (p) out.push(i);
  });
  return out;
}

/**
 * Keeps every slot the guest set to a real shot; any slot left unset or
 * pointing at an empty shot gets the next shot in order.
 */
export function fillSlotDefaults<T extends DefaultSlotAdjustment>(
  slotIds: string[],
  photos: (string | null | undefined)[],
  current: Record<string, T | undefined> = {}
): Record<string, DefaultSlotAdjustment> {
  const taken = takenShots(photos);
  const out: Record<string, DefaultSlotAdjustment> = {};
  slotIds.forEach((slotId, idx) => {
    const adj = current[slotId];
    const fallback = taken.length ? taken[idx % taken.length] : 0;
    const valid = adj && photos[adj.photoIndex];
    out[slotId] = {
      zoom: 1,
      panX: 0,
      panY: 0,
      ...(adj || {}),
      slotId,
      photoIndex: valid ? adj.photoIndex : fallback,
      filter: adj?.filter || 'none',
    };
  });
  return out;
}

/** No answer on the consent screen means no consent. */
export function timeoutConsent(now = Date.now()) {
  return { granted: false, timestamp: now };
}
