import { hasPhotos } from '@/lib/booth/sessionAssets';
import { isExpired } from '@/lib/guestGallery';
import { toSession } from '@/lib/sessionRecord';
import type { SharedPhotos } from '@/lib/sharedPhotos';
import { NoAnswer, publicQuery } from './firestoreRest';

/** An event page shows the newest ones. */
const MOST = 300;

const equals = (fieldPath: string, value: object) => ({ fieldFilter: { field: { fieldPath }, op: 'EQUAL', value } });

/** An event's strips whose guests agreed to share them, newest first. */
export async function sharedPhotos(ownerId: string, eventId: string): Promise<SharedPhotos> {
  const agreed = {
    from: [{ collectionId: 'photo_sessions' }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [equals('ownerId', { stringValue: ownerId }), equals('eventId', { stringValue: eventId }), equals('consent.granted', { booleanValue: true })],
      },
    },
  };
  const newest = { ...agreed, orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }], limit: MOST };
  // Firestore answers 400 until its index for this order is there (firestore.indexes.json).
  const records = await publicQuery(newest).catch((err) => {
    if (err instanceof NoAnswer && err.status === 400) return publicQuery(agreed);
    throw err;
  });
  const now = Date.now();
  const shown = records
    .map(toSession)
    .filter(hasPhotos)
    .filter((s) => s.compositeUrl && !isExpired(s, now))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MOST);
  return { title: shown.find((s) => s.eventTitle)?.eventTitle ?? '', photos: shown.map((s) => ({ id: s.id, url: s.compositeUrl })) };
}
