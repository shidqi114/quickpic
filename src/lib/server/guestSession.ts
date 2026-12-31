import type { Raw } from '@/lib/clean';
import { toSession, type AnySession } from '@/lib/sessionRecord';
import { toSharingLook, type SharingLook } from '@/lib/sharing';
import { readRecord } from './firestoreRest';

/** After this long a guest's phone looks for itself. */
const PATIENCE_MS = 1_500;

export interface GuestSession {
  session: AnySession;
  look: SharingLook | null;
}

/** The photos behind a guest's link and the Owner's look, so they can be part of the page. Null when they aren't there yet, or the cloud takes its time. */
export async function guestSession(id: string): Promise<GuestSession | null> {
  if (!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || !/^[\w-]{1,80}$/.test(id)) return null;
  const signal = AbortSignal.timeout(PATIENCE_MS);
  const read = (path: string): Promise<Raw | null> => readRecord(path, { signal }).catch(() => null);
  const raw = await read(`photo_sessions/${id}`);
  if (!raw) return null;
  const session = toSession({ ...raw, id });
  return { session, look: session.ownerId ? toSharingLook(await read(`sharing/${encodeURIComponent(session.ownerId)}`)) : null };
}
