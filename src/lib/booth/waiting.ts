// Finished sessions that still have files to send, with all their photos. They are kept in IndexedDB,
// as localStorage is too small for them, and in memory when the browser can't keep them.
import type { SavedSession } from '@/lib/sessionRecord';

const DB_NAME = 'quickpic_media';
const STORE = 'sessions';

const inMemory = new Map<string, SavedSession>();

/** Sessions this computer couldn't store. They are gone when it is switched off. */
export const onlyInMemory = () => inMemory.size;

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      // With a full disk a write only fails at the very end.
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function keepWaiting(session: SavedSession): Promise<void> {
  try {
    await run('readwrite', (s) => s.put(session, session.id));
    inMemory.delete(session.id);
  } catch (err) {
    console.warn('Session kept in memory only:', err);
    inMemory.set(session.id, session);
  }
}

export async function waitingIds(): Promise<string[]> {
  const kept = await run('readonly', (s) => s.getAllKeys()).catch(() => []);
  return [...new Set([...kept.map(String), ...inMemory.keys()])];
}

/** Undefined when it isn't there. Throws when the browser can't say. */
export async function waitingSession(id: string): Promise<SavedSession | undefined> {
  return inMemory.get(id) ?? (await run<SavedSession | undefined>('readonly', (s) => s.get(id)));
}

export async function dropWaiting(id: string): Promise<void> {
  inMemory.delete(id);
  await run('readwrite', (s) => s.delete(id)).catch((err) => console.warn('Session not dropped:', err));
}
