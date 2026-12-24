/**
 * The cloud behind the store: documents in Firestore.
 *
 * Reads give what the cloud has, never this computer's own copy. That copy can be as little as
 * what was just written: a booth that took it for its whole record sent its old settings back
 * over newer ones from the dashboard.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where as fsWhere,
  type Firestore,
} from 'firebase/firestore';
import type { DocStore, Where } from './store.ts';

const fsQuery = (db: Firestore, col: string, where: Where[]) =>
  query(collection(db, col), ...where.map((w) => (w.length === 3 ? fsWhere(w[0], w[1], w[2]) : fsWhere(w[0], '==', w[1]))));

export function createFirestoreStore(db: Firestore, ready: Promise<unknown> = Promise.resolve()): DocStore {
  /** Starts listening once the sign-in is ready, unless the caller has stopped by then. */
  const listen = (start: () => () => void) => {
    let stop: (() => void) | null = null;
    let closed = false;
    void ready.then(() => {
      if (!closed) stop = start();
    });
    return () => {
      closed = true;
      stop?.();
    };
  };
  return {
    kind: 'firestore',
    async get<T>(path: string) {
      await ready;
      const snap = await getDocFromServer(doc(db, path));
      return snap.exists() ? (snap.data() as T) : null;
    },
    async set(path, data, opts) {
      await ready;
      await setDoc(doc(db, path), data, { merge: Boolean(opts?.merge) });
    },
    async add(path, field, n) {
      await ready;
      await updateDoc(doc(db, path), { [field]: increment(n) });
    },
    async remove(path) {
      await ready;
      await deleteDoc(doc(db, path));
    },
    async list<T>(col: string, where: Where[] = []) {
      await ready;
      const snap = await getDocsFromServer(fsQuery(db, col, where));
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    },
    watch<T>(path: string, cb: (d: T | null) => void, onDenied?: () => void) {
      return listen(() =>
        onSnapshot(
          doc(db, path),
          // The cloud's first answer can hold nothing new, and would then stay silent.
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            cb(snap.exists() ? (snap.data() as T) : null);
          },
          (err) => {
            console.warn('watch failed', path, err);
            if (err.code === 'permission-denied') onDenied?.();
          }
        )
      );
    },
    watchList<T>(col: string, where: Where[], cb: (docs: Array<T & { id: string }>) => void, onError?: (err: unknown) => void) {
      return listen(() =>
        onSnapshot(
          fsQuery(db, col, where),
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.metadata.fromCache) return;
            cb(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
          },
          (err) => onError?.(err)
        )
      );
    },
  };
}
