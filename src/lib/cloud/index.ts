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
import { createLocalStore, type DocData, type DocStore, type Where } from './store';

export type { DocStore, DocData, Where } from './store';

function createFirestoreStore(): DocStore | null {
  const db = getFirebaseDb();
  if (!db || !isFirebaseConfigured) return null;
  return {
    kind: 'firestore',
    async get<T>(path: string) {
      const snap = await getDoc(doc(db, path));
      return snap.exists() ? (snap.data() as T) : null;
    },
    async set(path, data, opts) {
      await setDoc(doc(db, path), data, { merge: Boolean(opts?.merge) });
    },
    async remove(path) {
      await deleteDoc(doc(db, path));
    },
    async list<T>(col: string, where: Where[] = []) {
      const q = query(collection(db, col), ...where.map(([f, v]) => fsWhere(f, '==', v)));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    },
    watch<T>(path: string, cb: (d: T | null) => void) {
      return onSnapshot(
        doc(db, path),
        (snap) => {
          // Offline with nothing cached reads as "missing": don't report that as a deletion.
          if (!snap.exists() && snap.metadata.fromCache) return;
          cb(snap.exists() ? (snap.data() as T) : null);
        },
        (err) => console.warn('watch failed', path, err)
      );
    },
  };
}

let cloud: DocStore | null | undefined;
let local: DocStore | undefined;

/** Firestore when configured, else null. */
export function cloudStore(): DocStore | null {
  if (cloud === undefined) cloud = typeof window === 'undefined' ? null : createFirestoreStore();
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
