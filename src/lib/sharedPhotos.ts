import { hasPhotos } from '@/lib/booth/sessionAssets';
import { isFirebaseConfigured } from '@/lib/firebase';
import { isExpired } from '@/lib/guestGallery';
import { getLocalSessions } from '@/lib/sessions';

/** What an event's public page shows. */
export interface SharedPhotos {
  title: string;
  photos: Array<{ id: string; url: string }>;
}

/** The demo has no cloud: its photos are in this browser. */
function inThisBrowser(ownerId: string, eventId: string): SharedPhotos {
  const now = Date.now();
  const shown = Object.values(getLocalSessions())
    .filter(hasPhotos)
    .filter((s) => s.ownerId === ownerId && s.eventId === eventId && s.consent?.granted && s.compositeUrl && !isExpired(s, now))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { title: shown.find((s) => s.eventTitle)?.eventTitle ?? '', photos: shown.map((s) => ({ id: s.id, url: s.compositeUrl })) };
}

/** An event's strips whose guests agreed to share them, newest first. Throws when they can't be read. */
export async function getSharedPhotos(ownerId: string, eventId: string): Promise<SharedPhotos> {
  if (!isFirebaseConfigured) return inThisBrowser(ownerId, eventId);
  const res = await fetch(`/api/event/${encodeURIComponent(ownerId)}/${encodeURIComponent(eventId)}`);
  if (!res.ok) throw new Error(`Shared photos not read: ${res.status}`);
  return (await res.json()) as SharedPhotos;
}
