'use client';

// Finished sessions go online in the background, and are tried again until they are there.
import { useCallback, useEffect, useRef, useState } from 'react';
import { timeNow } from '@/lib/clock';
import { isExpired } from '@/lib/guestGallery';
import type { SavedSession } from '@/lib/sessionRecord';
import { isEmptied, keepSession } from '@/lib/sessions';
import { forgetIfDeleted } from './deletedSessions';
import type { LocalPairing } from './pairing';
import { uploadSession } from './sessionUpload';
import { UploadPlan } from './uploadPlan';
import { dropWaiting, keepWaiting, waitingIds, waitingSession } from './waiting';

const LOOK_MS = 15_000;

interface Newest {
  id: string;
  /** Address of its strip, once that is online. */
  strip: string;
  /** The last try failed, or there is no internet. */
  stuck: boolean;
}

export function useUploads({ ownerId }: LocalPairing, retentionDays: number) {
  const [newest, setNewest] = useState<Newest>({ id: '', strip: '', stuck: false });
  const plan = useRef(new UploadPlan());
  const busy = useRef(false);
  const days = useRef(retentionDays);
  useEffect(() => {
    days.current = retentionDays;
  }, [retentionDays]);

  /** Says something about the newest session. Older ones have no screen that shows it. */
  const note = (id: string, change: Partial<Newest>) => setNewest((n) => (n.id === id ? { ...n, ...change } : n));

  /** Sends what is left of one session. False when it has to be tried again. */
  const send = useCallback(async (id: string): Promise<boolean> => {
    const session = await waitingSession(id);
    if (session && !isExpired(session, timeNow())) {
      // Made for another Owner, before this booth was paired again. The website would file it under this one.
      if (session.ownerId !== ownerId) return true;
      // Nobody can have deleted what was never online.
      if (session.synced === false || !(await forgetIfDeleted(id))) {
        const { session: now, complete } = await uploadSession(session, days.current, (strip) => note(id, { strip }));
        if (!complete && !isEmptied(id)) {
          await keepWaiting(now);
          return false;
        }
      }
    }
    await dropWaiting(id);
    return true;
  }, [ownerId]);

  const work = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    try {
      for (let id; (id = plan.current.next(await waitingIds(), performance.now())); ) {
        const sent = await send(id).catch(() => false);
        note(id, { stuck: !sent });
        if (sent) plan.current.done(id);
        else plan.current.failed(id, performance.now());
      }
    } finally {
      busy.current = false;
    }
  }, [send]);

  useEffect(() => {
    void work();
    const id = setInterval(work, LOOK_MS);
    window.addEventListener('online', work);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', work);
    };
  }, [work]);

  /** Takes a session that was just finished. Nobody has to wait for it. */
  const add = useCallback(
    async (session: SavedSession) => {
      keepSession(session);
      setNewest({ id: session.id, strip: '', stuck: !navigator.onLine });
      await keepWaiting(session);
      plan.current.rush(session.id);
      void work();
    },
    [work]
  );

  /** Tries again at once, also in the middle of a pause. Done when nothing more can be sent for now. */
  const retry = useCallback(() => {
    plan.current.tryNow();
    return work();
  }, [work]);
  /** Whether the last try failed, whichever session it was. */
  const failing = useCallback(() => plan.current.failing, []);

  return { add, newest, retry, failing };
}
