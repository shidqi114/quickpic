/**
 * A photo session: what the booth saves, and what the pages read of it.
 * Pure module: unit tests import it directly.
 */
import type { PhotoSession, SessionAsset } from '../types/photobooth.ts';
import { emptied, type EmptiedSession } from './booth/sessionAssets.ts';
import { countIn, listIn, mapIn, textIn, timeIn, type RawDoc } from './clean.ts';
import { trustedImageUrl } from './safeUrl.ts';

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
  /** Its record was sent to the cloud. */
  synced?: boolean;
  /** The booth still has files of it to send. */
  uploading?: boolean;
};

/** What pages show of a session. */
export type ShownSession = Pick<
  SavedSession,
  'id' | 'ownerId' | 'boothId' | 'boothName' | 'eventId' | 'eventTitle' | 'createdAt' | 'expiresAt' | 'prints' | 'compositeUrl' | 'rawPhotos' | 'livePhotos' | 'assets' | 'uploading'
> & { consent?: { granted: boolean } };

/** A session with its photos, or what stays of it once they are deleted. */
export type AnySession = ShownSession | EmptiedSession;

const picture = (v: unknown) => trustedImageUrl(textIn(v));
const KINDS: SessionAsset['kind'][] = ['strip', 'shot', 'gif', 'live'];

/** A session's record as anyone may have written it. Only addresses of our picture storage stay. */
export function toSession(raw: RawDoc): AnySession {
  const counted = {
    id: raw.id,
    ownerId: textIn(raw.ownerId),
    boothId: textIn(raw.boothId),
    createdAt: timeIn(raw.createdAt),
    expiresAt: timeIn(raw.expiresAt),
    prints: countIn(raw.prints),
  };
  if ('deletedAt' in raw) return emptied(counted, timeIn(raw.deletedAt));
  return {
    ...counted,
    boothName: textIn(raw.boothName),
    eventId: textIn(raw.eventId),
    eventTitle: textIn(raw.eventTitle),
    compositeUrl: picture(raw.compositeUrl),
    rawPhotos: listIn(raw.rawPhotos, picture),
    livePhotos: listIn(raw.livePhotos, (v) => {
      const clip = mapIn(v);
      return { photoIndex: countIn(clip.photoIndex), gifUrl: picture(clip.gifUrl), videoUrl: picture(clip.videoUrl), durationSeconds: countIn(clip.durationSeconds) };
    }),
    assets: listIn(raw.assets, mapIn).flatMap((a) => {
      const kind = KINDS.find((k) => k === a.kind);
      return kind ? [{ kind, url: picture(a.url), publicId: textIn(a.publicId), ...(typeof a.index === 'number' ? { index: countIn(a.index) } : {}) }] : [];
    }),
    consent: { granted: mapIn(raw.consent).granted === true },
    uploading: raw.uploading === true,
  };
}
