// Full-size session media kept in IndexedDB until the upload succeeds.
// localStorage is too small for a strip plus every shot.

const DB_NAME = 'quickpic_media';
const STORE = 'sessions';

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => resolve(null);
  });
}

export function putMedia<T>(sessionId: string, value: T): Promise<unknown> {
  return run('readwrite', (s) => s.put(value, sessionId));
}

export function getMedia<T>(sessionId: string): Promise<T | null> {
  return run<T>('readonly', (s) => s.get(sessionId));
}

export function deleteMedia(sessionId: string): Promise<unknown> {
  return run('readwrite', (s) => s.delete(sessionId));
}
