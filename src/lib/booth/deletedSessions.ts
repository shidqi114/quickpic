'use client';

// Photos deleted in the dashboard are deleted from the booth's computer too, also those it still had to upload.
import { useEffect, useRef } from 'react';
import { timeNow } from '@/lib/clock';
import { storeOf } from '@/lib/cloud';
import { within } from '@/lib/problem';
import type { AnySession } from '@/lib/sessionRecord';
import { emptyLocally, getLocalSessions } from '@/lib/sessions';
import { hasPhotos } from './sessionAssets';
import { dropWaiting } from './waiting';

const recordOf = (id: string) => `photo_sessions/${id}`;

/** Drops a session's photos from this computer. */
export async function forgetPhotos(id: string, at = timeNow()): Promise<void> {
  emptyLocally(id, at);
  await dropWaiting(id);
}

/** Asks the cloud whether a session's photos were deleted, and drops them here if so. Without an answer they stay. */
export async function forgetIfDeleted(id: string): Promise<boolean> {
  const record = await within(8_000, storeOf('firestore').get<AnySession>(recordOf(id))).catch(() => null);
  if (!record || hasPhotos(record)) return false;
  await forgetPhotos(id);
  return true;
}

/** Follows the sessions this computer keeps. `settled` is true while no session is being made; new ones are picked up then. */
export function useDeletedSessions(settled: boolean) {
  const following = useRef(new Map<string, () => void>());

  useEffect(() => {
    const cloud = storeOf('firestore');
    // In the demo the dashboard deletes this browser's copy itself.
    if (!settled || cloud.kind !== 'firestore') return;
    const kept = new Set(Object.values(getLocalSessions()).filter(hasPhotos).map((s) => s.id));
    for (const [id, stop] of following.current) {
      if (kept.has(id)) continue;
      stop();
      following.current.delete(id);
    }
    for (const id of kept) {
      if (following.current.has(id)) continue;
      let known = false;
      following.current.set(
        id,
        cloud.watch<AnySession>(recordOf(id), (record) => {
          // No record at first only means that it is still waiting to be sent.
          if (record ? !hasPhotos(record) : known) void forgetPhotos(id);
          known ||= record !== null;
        })
      );
    }
  }, [settled]);

  useEffect(() => {
    const all = following.current;
    return () => {
      all.forEach((stop) => stop());
      all.clear();
    };
  }, []);
}
