import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where as fsWhere,
  type Firestore,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { OfflineError, problemOf, within } from '@/lib/problem';
import { deviceFirebase, onBoothRoute } from './device';
import { createLocalStore, type DocData, type DocStore, type Where } from './store';

export type { DocStore, DocData, Where } from './store';

const fsQuery = (db: Firestore, col: string, where: Where[]) =>
  query(collection(db, col), ...where.map((w) => (w.length === 3 ? fsWhere(w[0], w[1], w[2]) : fsWhere(w[0], '==', w[1]))));

function createFirestoreStore(db: Firestore | null, ready: Promise<unknown> = Promise.resolve()): DocStore | null {
  if (!db) return null;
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
      const snap = await getDoc(doc(db, path));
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
      const snap = await getDocs(fsQuery(db, col, where));
      // Offline, an unread collection comes back empty: that is "unknown", not "none".
      if (snap.empty && snap.metadata.fromCache) throw new OfflineError(`${col}: offline`);
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    },
    watch<T>(path: string, cb: (d: T | null) => void, onDenied?: () => void) {
      return listen(() =>
        onSnapshot(
          doc(db, path),
          (snap) => {
            // Offline with nothing cached reads as "missing": don't report that as a deletion.
            if (!snap.exists() && snap.metadata.fromCache) return;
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
          // Without this, going from "empty and offline" to "empty and online" stays silent.
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.empty && snap.metadata.fromCache) return;
            cb(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
          },
          (err) => onError?.(err)
        )
      );
    },
  };
}

let cloud: DocStore | null | undefined;
let boothCloud: DocStore | null | undefined;
let local: DocStore | undefined;

/** Firestore when configured, else null. Booth pages use the device's own sign-in. */
function cloudStore(): DocStore | null {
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

/** The cloud when there is one and `kind` asks for it, else this browser. */
export function storeOf(kind: DocStore['kind']): DocStore {
  return (kind === 'firestore' && cloudStore()) || localStore();
}

const READ_MS = 30_000;
const SAVE_MS = 15_000;

/**
 * Where the dashboard reads and saves. It fails at once without a network and gives up on a
 * silent cloud, so a page can say that something was not loaded or not saved.
 */
export function ownerStore(kind: DocStore['kind'] = 'firestore'): DocStore {
  const s = storeOf(kind);
  if (s.kind === 'local') return s;
  const run = <T>(ms: number, work: () => Promise<T>) => (navigator.onLine === false ? Promise.reject(new OfflineError()) : within(ms, work()));
  return {
    kind: s.kind,
    get: <T>(path: string) => run(READ_MS, () => s.get<T>(path)),
    list: <T>(col: string, where?: Where[]) => run(READ_MS, () => s.list<T>(col, where)),
    set: (path, data, opts) => run(SAVE_MS, () => s.set(path, data, opts)),
    add: (path, field, n) => run(SAVE_MS, () => s.add(path, field, n)),
    remove: (path) => run(SAVE_MS, () => s.remove(path)),
    watch: s.watch,
    watchList: s.watchList,
  };
}

/**
 * Removes a document that may not be there. The rules answer "refused" for a missing one, so this
 * is only for steps that follow a save or a page already limited to the Owner and admins.
 */
export async function removeIfAny(path: string): Promise<void> {
  await ownerStore()
    .remove(path)
    .catch((err) => {
      if (problemOf(err) !== 'denied') throw err;
    });
}

/** Firestore refuses `undefined`; this drops it, at any depth. */
export function stripUndefined<T extends object>(data: T): DocData {
  return JSON.parse(JSON.stringify(data)) as DocData;
}
