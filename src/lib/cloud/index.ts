import type { Firestore } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { OfflineError, problemOf, within } from '@/lib/problem';
import { deviceFirebase, onBoothRoute } from './device';
import { createFirestoreStore } from './firestore';
import { createLocalStore, type DocData, type DocStore, type Where } from './store';

export type { DocStore, DocData, Where } from './store';

let cloud: DocStore | null | undefined;
let boothCloud: DocStore | null | undefined;
let local: DocStore | undefined;

const storeIn = (db: Firestore | null) => db && createFirestoreStore(db);

/** Firestore when configured, else null. Booth pages use the device's own sign-in. */
function cloudStore(): DocStore | null {
  if (typeof window === 'undefined') return null;
  if (onBoothRoute()) {
    if (boothCloud === undefined) {
      const d = deviceFirebase();
      boothCloud = d ? createFirestoreStore(d.db, d.ready) : storeIn(getFirebaseDb());
    }
    return boothCloud;
  }
  if (cloud === undefined) cloud = storeIn(getFirebaseDb());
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
 * Where the dashboard reads and saves, and a booth pairs. It fails at once without a network and
 * gives up on a silent cloud, so a page can say that something was not loaded or not saved.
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
