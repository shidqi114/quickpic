import { emptied, hasPhotos, type EmptiedSession } from '@/lib/booth/sessionAssets';
import { storeOf, stripUndefined } from '@/lib/cloud';
import type { Raw } from '@/lib/clean';
import { timeNow } from '@/lib/clock';
import { startOfDay } from '@/lib/day';
import { within } from '@/lib/problem';
import { guestGalleryUrl } from '@/lib/routes';
import { toSession, type AnySession, type SavedSession } from '@/lib/sessionRecord';

/** A session kept on this device. */
type LocalSession = SavedSession | EmptiedSession;

const CACHE_KEY = 'quickpic_sessions_cache';
const CACHE_MAX = 10;
/** Longer inline photos would fill the browser's storage. */
const INLINE_MAX = 500_000;
const RECORD_MS = 20_000;

/** The booth's latest sessions, kept on this device by id. */
export function getLocalSessions(): Record<string, LocalSession> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, LocalSession>;
  } catch {
    return {};
  }
}

/** After midnight the evening's sessions are still there. */
const EVENING_MS = 12 * 3_600_000;

/** Booth: today's sessions whose photos are still on this computer, the newest first. */
export function todaysSessions(): SavedSession[] {
  const from = Math.min(startOfDay(), timeNow() - EVENING_MS);
  return Object.values(getLocalSessions())
    .filter(hasPhotos)
    .filter((s) => s.createdAt >= from)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function keepLocally(session: LocalSession) {
  try {
    const all = { ...getLocalSessions(), [session.id]: session };
    const newest = Object.values(all).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, CACHE_MAX);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(newest.map((s) => [s.id, s]))));
  } catch (err) {
    console.error('Session not kept on this device:', err);
  }
}

/** Whether this device knows that a session's photos were deleted. */
export const isEmptied = (id: string) => {
  const session = getLocalSessions()[id];
  return Boolean(session && !hasPhotos(session));
};

/** Drops this device's copy of a session's photos. What stays keeps a late upload from saving them again. */
export function emptyLocally(id: string, at: number) {
  const session = getLocalSessions()[id];
  if (session && hasPhotos(session)) keepLocally(emptied(session, at));
}

const online = (url?: string) => (url && /^https?:/.test(url) ? url : '');
const clipsOnline = (s: SavedSession) =>
  (s.livePhotos ?? []).filter((l) => online(l.videoUrl || l.gifUrl)).map((l) => ({ ...l, gifUrl: online(l.gifUrl), videoUrl: online(l.videoUrl) }));

/** Booth: keeps a session on this computer, for staff. */
export function keepSession(session: SavedSession) {
  if (isEmptied(session.id)) return;
  keepLocally({ ...session, rawPhotos: session.rawPhotos.map((p) => (p.length > INLINE_MAX ? '' : p)), livePhotos: clipsOnline(session) });
}

/** Booth: sends a session's record to the cloud, with the files that are online by now. False when it may not have arrived. */
export async function sendRecord(session: SavedSession): Promise<boolean> {
  if (isEmptied(session.id)) return true;
  const guestDownloadUrl = guestGalleryUrl(session.id, online(session.compositeUrl));
  keepSession({ ...session, guestDownloadUrl });
  const cloud = storeOf('firestore');
  if (cloud.kind !== 'firestore') return true;
  // Anyone with the guest's link can read this record, so the payment and its voucher stay out of it.
  const { payment: _, ...open } = session;
  const record = {
    ...open,
    guestDownloadUrl,
    // Files that only exist on the booth stay there: they can exceed the cloud's 1 MB per record.
    rawPhotos: session.rawPhotos.map(online),
    livePhotos: clipsOnline(session),
    compositeUrl: online(session.compositeUrl),
    updatedAt: timeNow(),
  };
  try {
    // Offline, Firestore answers only once the network is back.
    await within(RECORD_MS, cloud.set(`photo_sessions/${session.id}`, stripUndefined(record)));
    return true;
  } catch (err) {
    console.warn('Session record not sent:', err);
    return false;
  }
}

/** One session by its id, from the cloud or from this device. */
export async function getPhotoSession(id: string): Promise<AnySession | null> {
  const cloud = await storeOf('firestore')
    .get<Raw>(`photo_sessions/${id}`)
    .catch((err) => {
      console.warn('Session lookup failed:', err);
      return null;
    });
  return cloud ? toSession({ ...cloud, id }) : (getLocalSessions()[id] ?? null);
}
