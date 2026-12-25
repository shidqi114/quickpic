import { authHeader } from '@/lib/authHeader';
import { forgetPhotos } from '@/lib/booth/deletedSessions';
import { emptied, hasPhotos, shotsTaken } from '@/lib/booth/sessionAssets';
import { timeNow } from '@/lib/clock';
import { ownerStore, stripUndefined } from '@/lib/cloud';
import { OfflineError, problemOf } from '@/lib/problem';
import type { AnySession, ShownSession } from '@/lib/sessionRecord';
import { sessionAssets } from './gallery';
import { dropSession } from './records';

/** The files at Cloudinary. The server checks who asks and works out which files these are. */
async function deleteFiles(session: ShownSession): Promise<void> {
  const res = await fetch('/api/photos', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ id: session.id, eventId: session.eventId, shots: shotsTaken(session) }),
  }).catch(() => {
    throw new OfflineError();
  });
  if (!res.ok) throw Object.assign(new Error(`Photos not deleted: ${res.status}`), { code: res.status === 403 ? 'permission-denied' : '' });
}

/**
 * Deletes a guest's photos before their last day. The files go first: if anything fails, the session
 * is still in the Gallery to try again. Its sale stays, and it still counts in today's numbers.
 */
export async function deletePhotos(session: ShownSession): Promise<void> {
  const cloud = ownerStore();
  if (cloud.kind === 'firestore' || sessionAssets(session).some((a) => a.url.startsWith('http'))) await deleteFiles(session);
  const now = timeNow();
  if (cloud.kind === 'firestore') {
    const path = `photo_sessions/${session.id}`;
    // Read again: the photobox may have counted a print since the Gallery was opened.
    const record = await cloud.get<AnySession>(path);
    if (record && hasPhotos(record)) {
      await cloud.set(path, stripUndefined(emptied(record, now))).catch((err) => {
        if (problemOf(err) !== 'denied') throw err;
        // Rules older than this only let the whole record go.
        return cloud.remove(path);
      });
    }
  }
  await forgetPhotos(session.id, now);
  dropSession(session.id);
}
