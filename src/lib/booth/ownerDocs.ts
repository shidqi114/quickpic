import { useEffect, useState } from 'react';
import { localStore, storeOf } from '@/lib/cloud';
import type { LocalPairing } from './pairing';

type Doc = Record<string, unknown> & { id: string };

/** An owner's collection for the booth: cached in localStorage for offline starts. */
export function ownerDocs<T>(col: string, parse: (d: Doc) => T | null) {
  const cacheKey = (ownerId: string) => `quickpic_${col}_${ownerId}`;

  const readCache = (ownerId: string): T[] => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem(cacheKey(ownerId)) || '[]') as T[];
    } catch {
      return [];
    }
  };

  const parseAll = (docs: Doc[]) => docs.map(parse).filter((x): x is T => Boolean(x));

  async function load(pairing: LocalPairing): Promise<T[]> {
    const stores = pairing.source === 'firestore' ? [storeOf('firestore'), localStore()] : [localStore()];
    for (const s of stores) {
      try {
        const items = parseAll(await s.list<Record<string, unknown>>(col, [['ownerId', pairing.ownerId]]));
        try {
          localStorage.setItem(cacheKey(pairing.ownerId), JSON.stringify(items));
        } catch {
          // quota: read from the store next time
        }
        return items;
      } catch (err) {
        console.warn(`${col} list failed`, err);
      }
    }
    return readCache(pairing.ownerId);
  }

  /** Refreshed every few minutes and whenever the booth is back on its start screen. */
  function useDocs(pairing: LocalPairing, idle: boolean): T[] {
    const [items, setItems] = useState<T[]>(() => readCache(pairing.ownerId));
    useEffect(() => {
      if (!idle) return;
      let live = true;
      const run = () => void load(pairing).then((x) => live && setItems(x));
      run();
      const t = setInterval(run, 5 * 60_000);
      return () => {
        live = false;
        clearInterval(t);
      };
    }, [pairing, idle]);
    return items;
  }

  return { parseAll, load, useDocs };
}
