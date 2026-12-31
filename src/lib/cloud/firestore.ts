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
  disableNetwork,
  doc,
  enableNetwork,
  getCountFromServer,
  getDocFromServer,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where as fsWhere,
  type Firestore,
} from 'firebase/firestore';
import type { DocStore, Newest, Where } from './store.ts';

const fsQuery = (db: Firestore, col: string, where: Where[], newest?: Partial<Newest>) =>
  query(
    collection(db, col),
    ...where.map((w) => (w.length === 3 ? fsWhere(w[0], w[1], w[2]) : fsWhere(w[0], '==', w[1]))),
    ...(newest?.by ? [orderBy(newest.by, 'desc')] : []),
    ...(newest?.limit ? [limit(newest.limit)] : [])
  );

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
  let reconnecting: Promise<void> | null = null;
  const reconnect = () =>
    (reconnecting ??= (async () => {
      await disableNetwork(db);
      await enableNetwork(db);
      setTimeout(() => (reconnecting = null), 3000);
    })());
  /**
   * After a lost connection the library fails every read at once until its own next try, which can
   * be a minute away. A read someone asked for should not have to wait for that.
   */
  const read = async <S>(ask: () => Promise<S>): Promise<S> => {
    await ready;
    const startedAt = Date.now();
    try {
      return await ask();
    } catch (err) {
      if ((err as { code?: string }).code !== 'unavailable' || Date.now() - startedAt > 1000) throw err;
      await reconnect();
      return ask();
    }
  };
  return {
    kind: 'firestore',
    async get<T>(path: string) {
      const snap = await read(() => getDocFromServer(doc(db, path)));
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
    async change(path, next) {
      await ready;
      const run = () =>
        runTransaction(db, async (tx) => {
          const ref = doc(db, path);
          const now = await tx.get(ref);
          const change = next(now.exists() ? now.data() : null);
          if (change) tx.set(ref, change, { merge: true });
        });
      // When somebody else was first, the rules refuse this before the library sees that it has to look again.
      await run().catch((err) => {
        if ((err as { code?: string }).code !== 'permission-denied') throw err;
        return run();
      });
    },
    async remove(path) {
      await ready;
      await deleteDoc(doc(db, path));
    },
    async list<T>(col: string, where: Where[] = [], newest?: Newest) {
      const snap = await read(() => getDocsFromServer(fsQuery(db, col, where, newest)));
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    },
    async count(col, where, by) {
      await ready;
      const ask = () => getCountFromServer(fsQuery(db, col, where, { by }));
      // It has a connection of its own, which the library tries only once.
      const snap = await ask().catch((err) => {
        if ((err as { code?: string }).code !== 'unavailable') throw err;
        return ask();
      });
      return snap.data().count;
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
      return listen(() => {
        let answered = false;
        return onSnapshot(
          fsQuery(db, col, where),
          { includeMetadataChanges: true },
          (snap) => {
            // Until the cloud has answered, this computer may know only a part of the list. After
            // that its own changes count at once: offline, a used voucher has to stay used.
            if (!answered && snap.metadata.fromCache) return;
            const first = !answered;
            answered = true;
            if (first || snap.docChanges().length) cb(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
          },
          (err) => onError?.(err)
        );
      });
    },
  };
}
