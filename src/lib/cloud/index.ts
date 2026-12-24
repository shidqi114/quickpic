import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where as fsWhere,
} from 'firebase/firestore';
import { getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase';
import { deviceFirebase, onBoothRoute } from './device';
import type { Firestore } from 'firebase/firestore';
import { createLocalStore, type DocData, type DocStore, type Where } from './store';

export type { DocStore, DocData, Where } from './store';

function createFirestoreStore(db: Firestore | null, ready: Promise<unknown> = Promise.resolve()): DocStore | null {
  if (!db || !isFirebaseConfigured) return null;
  return {
    kind: 'firestore',
    async get<T>(path: string) {
      await ready;
      const snap = await getDoc(doc(db, path));
      return snap.exists() ? (snap.data() as T) : null;
    },
    async set(path, data, opts) {
      await ready;
      await setDoc(doc(db, path), data, { merge: Boolean(opts?.merge) });
    },
    async remove(path) {
      await ready;
      await deleteDoc(doc(db, path));
    },
    async list<T>(col: string, where: Where[] = []) {
      await ready;
      const q = query(collection(db, col), ...where.map(([f, v]) => fsWhere(f, '==', v)));
      const snap = await getDocs(q);
      // Offline, an unread collection comes back empty: that is "unknown", not "none".
      if (snap.empty && snap.metadata.fromCache) throw new Error(`${col}: offline`);
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    },
    watch<T>(path: string, cb: (d: T | null) => void, onDenied?: () => void) {
      let stop: (() => void) | null = null;
      let closed = false;
      void ready.then(() => {
        if (closed) return;
        stop = onSnapshot(
          doc(db, path),
          (snap) => {
            // Offline with nothing cached reads as "missing": don't report that as a deletion.
            if (!snap.exists() && snap.metadata.fromCache) return;
            cb(snap.exists() ? (snap.data() as T) : null);
          },
          (err) => {
            console.warn('watch failed', path, err);
            if ((err as { code?: string }).code === 'permission-denied') onDenied?.();
          }
        );
      });
      return () => {
        closed = true;
        stop?.();
      };
    },
  };
}

let cloud: DocStore | null | undefined;
let boothCloud: DocStore | null | undefined;
let local: DocStore | undefined;

/** Firestore when configured, else null. Booth pages use the device's own sign-in. */
export function cloudStore(): DocStore | null {
  if (typeof window === 'undefined') return null;
  if (onBoothRoute()) {
    if (boothCloud === undefined) {
      const d = deviceFirebase();
      boothCloud = d ? createFirestoreStore(d.db, d.ready) : createFirestoreStore(getFirebaseDb());
    }
    return boothCloud;
  }
  if (cloud === undefined) cloud = createFirestoreStore(getFirebaseDb());
  return cloud;
}

/** Device-local store (localStorage). Always available in the browser. */
export function localStore(): DocStore {
  if (!local) local = createLocalStore();
  return local;
}

export function storeOf(kind: 'firestore' | 'local'): DocStore {
  return (kind === 'firestore' && cloudStore()) || localStore();
}

/** Runs against the cloud store, falling back to the local store when the cloud is missing or refuses. */
export async function withFallback<R>(op: (s: DocStore) => Promise<R>): Promise<{ result: R; kind: DocStore['kind'] }> {
  const c = cloudStore();
  if (c) {
    try {
      return { result: await op(c), kind: 'firestore' };
    } catch (err) {
      console.warn('Cloud store unavailable, using local store:', err);
    }
  }
  return { result: await op(localStore()), kind: 'local' };
}

export function stripUndefined<T extends DocData>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}
