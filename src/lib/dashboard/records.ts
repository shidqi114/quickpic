// Records that grow with every guest: sessions, payments and Bypasses.
import { localStore, ownerStore, type Where } from '@/lib/cloud';
import { toBypass } from '@/lib/booth/bypass';
import { hasPhotos } from '@/lib/booth/sessionAssets';
import { correctPrice, toTransaction, type Transaction } from '@/lib/booth/transaction';
import type { Raw, RawDoc } from '@/lib/clean';
import { timeNow } from '@/lib/clock';
import { isExpired } from '@/lib/guestGallery';
import { toSession, type AnySession, type ShownSession } from '@/lib/sessionRecord';
import { getLocalSessions } from '@/lib/sessions';

type Collection = 'photo_sessions' | 'transactions' | 'bypassLog';
type Parse<T> = (raw: RawDoc) => T;

/**
 * Asking for a part of the records by time needs an index in the cloud (firestore.indexes.json).
 * Where it is missing, all of the Owner's records are read and the rest is dropped here.
 */
const noIndex = new Set<string>();
const indexMissing = (err: unknown) => (err as { code?: string } | null)?.code === 'failed-precondition';

const ownedBy = (ownerId: string): Where[] => [['ownerId', ownerId]];
const at = (row: RawDoc, field: string) => Number(row[field]) || 0;

/** The cloud's copy of a record wins over the one still kept in this browser. */
const merge = <T extends { id: string }>(here: T[], cloud: T[]) => [...new Map([...here, ...cloud].map((r) => [r.id, r])).values()];

async function listSince<T>(col: Collection, parse: Parse<T>, field: string, ownerId: string, since: number): Promise<T[]> {
  const store = ownerStore();
  const index = `${col}.${field}`;
  if (since > 0 && !noIndex.has(index)) {
    try {
      return (await store.list<Raw>(col, [...ownedBy(ownerId), [field, '>=', since]])).map(parse);
    } catch (err) {
      if (!indexMissing(err)) throw err;
      noIndex.add(index);
    }
  }
  return (await store.list<Raw>(col, ownedBy(ownerId))).filter((r) => at(r, field) >= since).map(parse);
}

function watchSince<T>(col: Collection, parse: Parse<T>, field: string, ownerId: string, since: number, cb: (rows: T[]) => void, onError: (err: unknown) => void) {
  const store = ownerStore();
  const index = `${col}.${field}`;
  let stop = () => {};
  const start = (byTime: boolean) => {
    stop = store.watchList<Raw>(
      col,
      byTime ? [...ownedBy(ownerId), [field, '>=', since]] : ownedBy(ownerId),
      (rows) => cb(rows.filter((r) => at(r, field) >= since).map(parse)),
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

const DAY = 24 * 60 * 60_000;
/** The sessions this tab has read. */
let known: { ownerId: string; at: number; sessions: AnySession[] } | null = null;

/** Reads every session again the next time. */
export function forgetSessions() {
  known = null;
}

/** Leaves out a session whose photos were just deleted. */
export function dropSession(id: string) {
  if (known) known = { ...known, sessions: known.sessions.filter((s) => s.id !== id) };
}

/**
 * Sessions whose photos are still online, newest first. A record hardly changes after its first day,
 * so a later visit in the same tab only asks for those since a day before the last one.
 */
export async function listSessions(ownerId: string): Promise<ShownSession[]> {
  const now = timeNow();
  const before = known?.ownerId === ownerId ? known : null;
  const sessions = before
    ? merge(before.sessions, await listSince('photo_sessions', toSession, 'createdAt', ownerId, before.at - DAY))
    : await listSince('photo_sessions', toSession, 'expiresAt', ownerId, now);
  known = { ownerId, at: now, sessions };
  return merge<AnySession>(localSessions(ownerId), sessions)
    .filter(hasPhotos)
    .filter((s) => !isExpired(s, now))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Calls back with the sessions since a moment, now and after every new one, newest first. Those whose photos were deleted still count. */
export function watchSessions(ownerId: string, since: number, cb: (s: AnySession[]) => void, onError: (err: unknown) => void) {
  return watchSince(
    'photo_sessions',
    toSession,
    'createdAt',
    ownerId,
    since,
    (cloud) => cb(merge<AnySession>(localSessions(ownerId).filter((s) => s.createdAt >= since), cloud).sort((a, b) => b.createdAt - a.createdAt)),
    onError
  );
}

/** Sales and Bypasses the booth in this browser could not send yet count as well. */
const unsent = async <T>(col: Collection, parse: Parse<T>, ownerId: string, since: number) =>
  (await localStore().list<Raw>(col, [...ownedBy(ownerId), ['at', '>=', since]])).map(parse);

const newest = (a: { at: number }, b: { at: number }) => b.at - a.at;

export async function listTransactions(ownerId: string, since = 0) {
  const cloud = await listSince('transactions', toTransaction, 'at', ownerId, since);
  return merge(await unsent('transactions', toTransaction, ownerId, since), cloud).sort(newest);
}

export function watchTransactions(ownerId: string, since: number, cb: (rows: Transaction[]) => void, onError: (err: unknown) => void) {
  return watchSince('transactions', toTransaction, 'at', ownerId, since, cb, onError);
}

/** Sales that carry this User's name: payments they skipped and cash they took, newest first. */
export async function listUserSales(ownerId: string, userId: string) {
  const mine: Where[] = [...ownedBy(ownerId), ['staffId', userId]];
  const cloud = await ownerStore().list<Raw>('transactions', mine);
  return merge((await localStore().list<Raw>('transactions', mine)).map(toTransaction), cloud.map(toTransaction)).sort(newest);
}

/** Puts a price right that a User typed, and answers the sale as it is now. */
export async function saveCorrection<T extends Transaction & { id: string }>(sale: T, amount: number, by: string): Promise<T> {
  const change = correctPrice(sale, amount, by);
  await ownerStore().set(`transactions/${sale.id}`, change, { merge: true });
  return { ...sale, ...change };
}

export async function listBypassLog(ownerId: string, since = 0) {
  const cloud = await listSince('bypassLog', toBypass, 'at', ownerId, since);
  return merge(await unsent('bypassLog', toBypass, ownerId, since), cloud).sort(newest);
}
