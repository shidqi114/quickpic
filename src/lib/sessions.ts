import { emptied, hasPhotos, type EmptiedSession } from '@/lib/booth/sessionAssets';
import { storeOf, stripUndefined } from '@/lib/cloud';
import { isExpired } from '@/lib/guestGallery';
import { guestGalleryUrl } from '@/lib/routes';
import type { PhotoSession } from '@/types/photobooth';

export type SavedSession = PhotoSession & {
  /** Shown in the guest gallery; guests cannot read the booth itself. */
  boothName?: string;
  /** The template's title, for the page with an event's photos. */
  eventTitle?: string;
  boothId?: string;
  ownerId?: string;
  outletId?: string;
  /** Copies sent to the printer. */
  prints?: number;
  synced?: boolean;
};

/** A session as it was saved, or what stays of it once its photos are deleted. */
export type AnySession = SavedSession | EmptiedSession;

const CACHE_KEY = 'quickpic_sessions_cache';
const CACHE_MAX = 10;
/** Longer inline photos would fill the browser's storage. */
const INLINE_MAX = 500_000;

/** The booth's latest sessions, kept on this device by id. */
export function getLocalSessions(): Record<string, AnySession> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, AnySession>;
  } catch {
    return {};
  }
}

function keepLocally(session: AnySession) {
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

/** Booth: keeps a session on this device and sends its record to the cloud. Returns the guest's gallery link. */
export function savePhotoSession(session: SavedSession, boothId?: string): string {
  // Files that only exist on the booth stay there: they can exceed the cloud's 1 MB per record.
  const online = (u?: string) => (u && /^https?:/.test(u) ? u : '');
  const guestUrl = guestGalleryUrl(session.id, online(session.compositeUrl) || undefined);
  if (isEmptied(session.id)) return guestUrl;
  const saved: SavedSession = { ...session, boothId: boothId || session.boothId, guestDownloadUrl: guestUrl, synced: false };
  keepLocally({ ...saved, rawPhotos: (saved.rawPhotos || []).map((p) => (p && p.length > INLINE_MAX ? '' : p)) });

  const cloud = storeOf('firestore');
  if (cloud.kind === 'firestore') {
    const record = {
      ...saved,
      rawPhotos: (saved.rawPhotos || []).map(online),
      livePhotos: (saved.livePhotos || [])
        .filter((l) => online(l.videoUrl || l.gifUrl))
        .map((l) => ({ ...l, gifUrl: online(l.gifUrl), videoUrl: online(l.videoUrl) })),
      compositeUrl: online(saved.compositeUrl),
      synced: true,
      updatedAt: Date.now(),
    };
    // Not awaited: offline, Firestore answers only once the network is back.
    cloud.set(`photo_sessions/${session.id}`, stripUndefined(record)).catch((err) => console.warn('Session record not sent:', err));
  }
  return guestUrl;
}

/** One session by its id, from the cloud or from this device. */
export async function getPhotoSession(id: string): Promise<AnySession | null> {
  const cloud = await storeOf('firestore')
    .get<AnySession>(`photo_sessions/${id}`)
    .catch((err) => {
      console.warn('Session lookup failed:', err);
      return null;
    });
  return cloud ?? getLocalSessions()[id] ?? null;
}

/** An event's photos whose guests agreed to share them, newest first. Public: anyone with the link reads it. */
export async function getEventSessions(ownerId: string, eventId: string): Promise<SavedSession[]> {
  const out = new Map<string, SavedSession>();
  for (const s of Object.values(getLocalSessions()).filter(hasPhotos)) if (s.ownerId === ownerId && s.eventId === eventId && s.consent?.granted) out.set(s.id, s);
  const cloud = await storeOf('firestore').list<SavedSession>('photo_sessions', [['ownerId', ownerId], ['eventId', eventId], ['consent.granted', true]]);
  for (const s of cloud) out.set(s.id, s);
  const now = Date.now();
  return [...out.values()].filter((s) => s.compositeUrl && !isExpired(s, now)).sort((a, b) => b.createdAt - a.createdAt);
}
