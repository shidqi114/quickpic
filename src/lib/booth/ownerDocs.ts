import { useEffect, useState } from 'react';
import { ownerStore, storeOf, type DocData, type DocStore } from '@/lib/cloud';
import type { LocalPairing } from './pairing';

type Doc = DocData & { id: string };

const RETRY_MS = 5 * 60_000;

/** One collection of an Owner's documents: read by the dashboard, and by booths that keep a copy for offline starts. */
export function ownerDocs<T>(col: string, parse: (d: Doc) => T | null) {
  const cacheKey = (ownerId: string) => `quickpic_${col}_${ownerId}`;
  const parseAll = (docs: Doc[]) => docs.map(parse).filter((x): x is T => Boolean(x));

  /** The Owner's documents. Throws when they can't be read. */
  const list = async (ownerId: string, kind: DocStore['kind'] = 'firestore'): Promise<T[]> => parseAll(await ownerStore(kind).list(col, [['ownerId', ownerId]]));

  const readCache = (ownerId: string): T[] => {
    try {
      return JSON.parse(localStorage.getItem(cacheKey(ownerId)) || '[]') as T[];
    } catch {
      return [];
    }
  };
  const writeCache = (ownerId: string, items: T[]) => {
    try {
      localStorage.setItem(cacheKey(ownerId), JSON.stringify(items));
    } catch {
      // Storage is full: the next start needs the cloud.
    }
  };

  /** Booth: reads the copy it starts with. */
  const fetchCopy = async ({ ownerId, source }: LocalPairing) => writeCache(ownerId, await list(ownerId, source));

  /**
   * Booth: the documents as the cloud has them now. The cloud sends only what changes; reading whole
   * lists every few minutes would use up the free plan's daily reads. A change waits while a guest is busy.
   */
  function useDocs({ ownerId, source }: LocalPairing, idle: boolean): T[] {
    const [latest, setLatest] = useState<T[]>(() => readCache(ownerId));
    const [shown, setShown] = useState(latest);
    if (idle && shown !== latest) setShown(latest);

    useEffect(() => {
      let retry: ReturnType<typeof setTimeout> | undefined;
      let stop: () => void;
      const keep = (docs: Doc[]) => {
        const items = parseAll(docs);
        setLatest(items);
        writeCache(ownerId, items);
      };
      const start = () => {
        stop = storeOf(source).watchList<DocData>(col, [['ownerId', ownerId]], keep, (err) => {
          // The cloud ends a watch when it refuses it.
          console.warn(`${col} watch failed`, err);
          retry = setTimeout(start, RETRY_MS);
        });
      };
      start();
      return () => {
        clearTimeout(retry);
        stop();
      };
    }, [ownerId, source]);

    return shown;
  }

  return { list, fetchCopy, useDocs };
}
