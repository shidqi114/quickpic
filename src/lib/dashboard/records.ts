// Records that grow with every guest: sessions, payments and Bypasses.
import { localStore, ownerStore, type Where } from '@/lib/cloud';
import { toBypass } from '@/lib/booth/bypass';
import { hasPhotos } from '@/lib/booth/sessionAssets';
import { correctPrice, toTransaction, type Transaction } from '@/lib/booth/transaction';
import type { Raw, RawDoc } from '@/lib/clean';
import { timeNow } from '@/lib/clock';
import { dayKey } from '@/lib/day';
import { isExpired } from '@/lib/guestGallery';
import { toSession, type AnySession, type ShownSession } from '@/lib/sessionRecord';
import { getLocalSessions } from '@/lib/sessions';
import { dayCounts, filterSessions, goesOn, oldestOnline, onlineSessions, type GalleryFilter } from './gallery';

type Collection = 'photo_sessions' | 'transactions' | 'bypassLog';
type Parse<T> = (raw: RawDoc) => T;

/**
 * Asking for a part of the records by time needs an index in the cloud (firestore.indexes.json).
 * Where it is missing, all of the Owner's records are read and the rest is dropped here.
 */
const noIndex = new Set<string>();
const indexMissing = (err: unknown) => (err as { code?: string } | null)?.code === 'failed-precondition';

/** Does what needs an index, or what works without: in this browser, and when the cloud doesn't have it. */
async function indexed<T>(index: string, withIt: () => Promise<T>, without: () => Promise<T>): Promise<T> {
  if (ownerStore().kind === 'firestore' && !noIndex.has(index)) {
    try {
      return await withIt();
    } catch (err) {
      if (!indexMissing(err)) throw err;
      noIndex.add(index);
    }
  }
  return without();
}

const ownedBy = (ownerId: string): Where[] => [['ownerId', ownerId]];
const at = (row: RawDoc, field: string) => Number(row[field]) || 0;

/** The cloud's copy of a record wins over the one still kept in this browser. */
const merge = <T extends { id: string }>(here: T[], cloud: T[]) => [...new Map([...here, ...cloud].map((r) => [r.id, r])).values()];

async function listSince<T>(col: Collection, parse: Parse<T>, field: string, ownerId: string, since: number): Promise<T[]> {
  const store = ownerStore();
  const all = async () => (await store.list<Raw>(col, ownedBy(ownerId))).filter((r) => at(r, field) >= since);
  const rows = since > 0 ? indexed(`${col}.${field}`, () => store.list<Raw>(col, [...ownedBy(ownerId), [field, '>=', since]]), all) : all();
  return (await rows).map(parse);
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
const MINUTE = 60_000;
/** Every session that this tab has read, where the cloud can't pick the ones that are on screen. */
let known: { ownerId: string; at: number; sessions: AnySession[] } | null = null;

/** Reads the sessions again the next time. */
export function forgetSessions() {
  known = null;
}

/** Leaves out a session whose photos were just deleted. */
export function dropSession(id: string) {
  if (known) known = { ...known, sessions: known.sessions.filter((s) => s.id !== id) };
}

/** What a page can show of these sessions, newest first. */
const shown = (sessions: AnySession[]) => {
  const now = timeNow();
  return sessions
    .filter(hasPhotos)
    .filter((s) => !isExpired(s, now))
    .sort((a, b) => b.createdAt - a.createdAt);
};

/** Follows the last read of every session: the list and the calendar ask for them at the same moment. */
let reading: Promise<unknown> = Promise.resolve();

/**
 * All sessions whose photos are still online. A record hardly changes after its first day, so a later visit in the
 * same tab only asks for those since a day before the last one.
 */
function everySession(ownerId: string): Promise<ShownSession[]> {
  const read = async () => {
    const now = timeNow();
    const before = known?.ownerId === ownerId ? known : null;
    if (!before) known = { ownerId, at: now, sessions: await listSince('photo_sessions', toSession, 'expiresAt', ownerId, now) };
    else if (now - before.at > MINUTE) known = { ownerId, at: now, sessions: merge(before.sessions, await listSince('photo_sessions', toSession, 'createdAt', ownerId, before.at - DAY)) };
    return shown(merge<AnySession>(localSessions(ownerId), known?.sessions ?? []));
  };
  const answer = reading.then(read, read);
  reading = answer;
  return answer;
}

/** A part of the Gallery, newest first, and where the next part starts if there is one. */
export interface GalleryPart {
  sessions: ShownSession[];
  next?: { filter: GalleryFilter; until: number };
}

const PART = 60;
const GALLERY = 'gallery';

/** The newest sessions that pass a filter, or those that follow in the list. */
export async function galleryPart(ownerId: string, filter: GalleryFilter, until = Infinity): Promise<GalleryPart> {
  const part = await indexed<AnySession[]>(
    GALLERY,
    async () => (await ownerStore().list<Raw>('photo_sessions', onlineSessions(ownerId, filter, timeNow(), until), { by: 'createdAt', limit: PART })).map(toSession),
    async () =>
      filterSessions(await everySession(ownerId), filter)
        .filter((s) => s.createdAt <= until)
        .slice(0, PART)
  );
  const from = goesOn(part, PART, until);
  // The photobox in this browser may have some that aren't in the cloud yet.
  const here = filterSessions(localSessions(ownerId), filter).filter((s) => s.createdAt <= until && s.createdAt >= (from ?? 0));
  const sessions = shown(merge<AnySession>(here, part));
  if (from === undefined) return { sessions };
  // All photos of this part may have been deleted.
  return sessions.length ? { sessions, next: { filter, until: from } } : galleryPart(ownerId, filter, from);
}

/** Adds the next part to what is on screen. */
export const joinParts = (before: GalleryPart, next: GalleryPart): GalleryPart => ({ sessions: merge(before.sessions, next.sessions), next: next.next });

/** How many sessions of each day have their photos online. */
export async function countDays(ownerId: string, days: string[], filter: GalleryFilter): Promise<Map<string, number>> {
  if (!days.length) return new Map();
  return indexed(
    GALLERY,
    async () => {
      const now = timeNow();
      const store = ownerStore();
      const asked = days.filter((d) => d >= dayKey(oldestOnline(now)) && d <= dayKey(now));
      const [counts, emptied] = await Promise.all([
        Promise.all(asked.map((day) => store.count('photo_sessions', onlineSessions(ownerId, { ...filter, day }, now), 'createdAt'))),
        // Those whose photos were deleted early are counted too. They are few, and none of them can be shared.
        filter.consentOnly ? [] : store.list<Raw>('photo_sessions', [...ownedBy(ownerId), ['deletedAt', '>=', oldestOnline(now)]]),
      ]);
      const gone = dayCounts(filterSessions(emptied.map(toSession), { boothId: filter.boothId }).filter((s) => !isExpired(s, now)));
      return new Map(asked.map((day, i) => [day, counts[i] - (gone.get(day) ?? 0)] as const).filter(([, n]) => n > 0));
    },
    async () => dayCounts(filterSessions(await everySession(ownerId), filter))
  );
}

/** One session, for a link to it. Null when it isn't this Owner's, or its photos are gone. */
export async function onlineSession(ownerId: string, id: string): Promise<ShownSession | null> {
  const raw = await ownerStore().get<Raw>(`photo_sessions/${id}`);
  const found = raw ? toSession({ ...raw, id }) : getLocalSessions()[id];
  return found?.ownerId === ownerId ? (shown([found])[0] ?? null) : null;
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
