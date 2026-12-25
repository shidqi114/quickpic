// Records that grow with every guest: sessions, payments and Bypasses.
import { localStore, ownerStore, type Where } from '@/lib/cloud';
import type { BypassEntry } from '@/lib/booth/bypass';
import { hasPhotos } from '@/lib/booth/sessionAssets';
import { correctPrice, type Transaction } from '@/lib/booth/transaction';
import { isExpired } from '@/lib/guestGallery';
import { getLocalSessions, type AnySession, type SavedSession } from '@/lib/sessions';

type Row<T> = T & { id: string };
type Collection = 'photo_sessions' | 'transactions' | 'bypassLog';

/**
 * Asking for a part of the records by time needs an index in the cloud (firestore.indexes.json).
 * Where it is missing, all of the Owner's records are read and the rest is dropped here.
 */
const noIndex = new Set<string>();
const indexMissing = (err: unknown) => (err as { code?: string } | null)?.code === 'failed-precondition';

const ownedBy = (ownerId: string): Where[] => [['ownerId', ownerId]];
const at = (row: object, field: string) => Number((row as Record<string, unknown>)[field]) || 0;

/** The cloud's copy of a record wins over the one still kept in this browser. */
const merge = <T>(here: Row<T>[], cloud: Row<T>[]) => [...new Map([...here, ...cloud].map((r) => [r.id, r])).values()];

async function listSince<T>(col: Collection, field: string, ownerId: string, since: number): Promise<Row<T>[]> {
  const store = ownerStore();
  const index = `${col}.${field}`;
  if (since > 0 && !noIndex.has(index)) {
    try {
      return await store.list<T>(col, [...ownedBy(ownerId), [field, '>=', since]]);
    } catch (err) {
      if (!indexMissing(err)) throw err;
      noIndex.add(index);
    }
  }
  return (await store.list<T>(col, ownedBy(ownerId))).filter((r) => at(r, field) >= since);
}

function watchSince<T>(col: Collection, field: string, ownerId: string, since: number, cb: (rows: Row<T>[]) => void, onError: (err: unknown) => void) {
  const store = ownerStore();
  const index = `${col}.${field}`;
  let stop = () => {};
  const start = (byTime: boolean) => {
    stop = store.watchList<T>(
      col,
      byTime ? [...ownedBy(ownerId), [field, '>=', since]] : ownedBy(ownerId),
      (rows) => cb(rows.filter((r) => at(r, field) >= since)),
      (err) => {
        if (!byTime || !indexMissing(err)) return onError(err);
        noIndex.add(index);
        start(false);
      }
    );
  };
  start(!noIndex.has(index));
  return () => stop();
}

const localSessions = (ownerId: string) => Object.values(getLocalSessions()).filter((s) => s.ownerId === ownerId);

/** Sessions whose photos are still online, newest first. */
export async function listSessions(ownerId: string): Promise<SavedSession[]> {
  const now = Date.now();
  const here = localSessions(ownerId).filter((s) => !isExpired(s, now));
  return merge(here, await listSince<AnySession>('photo_sessions', 'expiresAt', ownerId, now))
    .filter(hasPhotos)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Calls back with the sessions since a moment, now and after every new one, newest first. Those whose photos were deleted still count. */
export function watchSessions(ownerId: string, since: number, cb: (s: AnySession[]) => void, onError: (err: unknown) => void) {
  return watchSince<AnySession>(
    'photo_sessions',
    'createdAt',
    ownerId,
    since,
    (cloud) => cb(merge(localSessions(ownerId).filter((s) => s.createdAt >= since), cloud).sort((a, b) => b.createdAt - a.createdAt)),
    onError
  );
}

/** Sales and Bypasses the booth in this browser could not send yet count as well. */
const unsent = <T>(col: Collection, ownerId: string, since: number) => localStore().list<T>(col, [...ownedBy(ownerId), ['at', '>=', since]]);

export async function listTransactions(ownerId: string, since = 0): Promise<Row<Transaction>[]> {
  const cloud = await listSince<Transaction>('transactions', 'at', ownerId, since);
  return merge(await unsent<Transaction>('transactions', ownerId, since), cloud).sort((a, b) => b.at - a.at);
}

export function watchTransactions(ownerId: string, since: number, cb: (rows: Row<Transaction>[]) => void, onError: (err: unknown) => void) {
  return watchSince<Transaction>('transactions', 'at', ownerId, since, cb, onError);
}

/** Sales that carry this User's name: payments they skipped and cash they took, newest first. */
export async function listUserSales(ownerId: string, userId: string): Promise<Row<Transaction>[]> {
  const mine: Where[] = [...ownedBy(ownerId), ['staffId', userId]];
  const cloud = await ownerStore().list<Transaction>('transactions', mine);
  return merge(await localStore().list<Transaction>('transactions', mine), cloud).sort((a, b) => b.at - a.at);
}

/** Puts a price right that a User typed, and answers the sale as it is now. */
export async function saveCorrection<T extends Row<Transaction>>(sale: T, amount: number, by: string): Promise<T> {
  const change = correctPrice(sale, amount, by);
  await ownerStore().set(`transactions/${sale.id}`, change, { merge: true });
  return { ...sale, ...change };
}

export async function listBypassLog(ownerId: string, since = 0): Promise<Row<BypassEntry>[]> {
  const cloud = await listSince<BypassEntry>('bypassLog', 'at', ownerId, since);
  return merge(await unsent<BypassEntry>('bypassLog', ownerId, since), cloud).sort((a, b) => b.at - a.at);
}
