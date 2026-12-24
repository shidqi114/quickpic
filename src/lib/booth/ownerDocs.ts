import { useCallback, useEffect, useState } from 'react';
import { ownerStore, storeOf, type DocData } from '@/lib/cloud';
import type { LocalPairing } from './pairing';

type Doc = DocData & { id: string };

/** One collection of an Owner's documents: read by the dashboard, and by booths that keep a copy for offline starts. */
export function ownerDocs<T>(col: string, parse: (d: Doc) => T | null) {
  const cacheKey = (ownerId: string) => `quickpic_${col}_${ownerId}`;
  const parseAll = (docs: Doc[]) => docs.map(parse).filter((x): x is T => Boolean(x));

  /** Dashboard: the Owner's documents. Throws when they can't be read. */
  const list = async (ownerId: string): Promise<T[]> => parseAll(await ownerStore().list(col, [['ownerId', ownerId]]));

  const readCache = (ownerId: string): T[] => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem(cacheKey(ownerId)) || '[]') as T[];
    } catch {
      return [];
    }
  };

  /** The list as it is now, or null when it can't be read. A failed read leaves the cache alone. */
  async function fresh(pairing: LocalPairing): Promise<T[] | null> {
    try {
      const items = parseAll(await storeOf(pairing.source).list(col, [['ownerId', pairing.ownerId]]));
      try {
        localStorage.setItem(cacheKey(pairing.ownerId), JSON.stringify(items));
      } catch {
        // quota: read from the store next time
      }
      return items;
    } catch (err) {
      console.warn(`${col} list failed`, err);
      return null;
    }
  }

  /** Booth: refreshed every few minutes and whenever the booth is back on its start screen. */
  function useLive(pairing: LocalPairing, idle: boolean): { items: T[]; reload: () => Promise<T[] | null> } {
    const [items, setItems] = useState<T[]>(() => readCache(pairing.ownerId));
    useEffect(() => {
      if (!idle) return;
      let live = true;
      const run = () => void fresh(pairing).then((x) => live && setItems(x ?? readCache(pairing.ownerId)));
      run();
      const t = setInterval(run, 5 * 60_000);
      return () => {
        live = false;
        clearInterval(t);
      };
    }, [pairing, idle]);
    const reload = useCallback(async () => {
      const x = await fresh(pairing);
      if (x) setItems(x);
      return x;
    }, [pairing]);
    return { items, reload };
  }

  const useDocs = (pairing: LocalPairing, idle: boolean): T[] => useLive(pairing, idle).items;

  return { list, useDocs, useLive };
}
