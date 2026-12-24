import type { BoothHealth } from './health';
import { localStore, storeOf, withFallback, type DocStore } from '@/lib/cloud';
import { deviceFirebase } from '@/lib/cloud/device';
import {
  PAIRING_TTL_MS,
  generatePairingCode,
  isCodeExpired,
  isPairingCode,
  newBoothId,
  type BoothDoc,
  type LocalPairing,
  type PairingCodeDoc,
} from './pairing';
import { mergeFields, type FieldMap } from './settings';
import { newBypassId, type BypassEntry } from './bypass';
import { newTransactionId, type Transaction } from './transaction';
import { getCachedUser } from '@/lib/firebase';
import type { CameraExposure } from '@/lib/hardware/exposure';

export type { BoothDoc, LocalPairing } from './pairing';

const PAIRING_KEY = 'quickpic_booth_pairing';

export function getLocalPairing(): LocalPairing | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PAIRING_KEY);
    return raw ? (JSON.parse(raw) as LocalPairing) : null;
  } catch {
    return null;
  }
}

export function setLocalPairing(p: LocalPairing | null) {
  if (p) localStorage.setItem(PAIRING_KEY, JSON.stringify(p));
  else localStorage.removeItem(PAIRING_KEY);
}

async function issueCode(s: DocStore, boothId: string, ownerId: string, outletId: string) {
  const code = generatePairingCode();
  const expiresAt = Date.now() + PAIRING_TTL_MS;
  const data: PairingCodeDoc = { boothId, ownerId, outletId, expiresAt };
  await s.set(`pairingCodes/${code}`, { ...data });
  return { code, expiresAt };
}

/** Dashboard: creates a booth record under an outlet and a 15-minute code to pair a device with it. */
/** With a cloud configured, a code that only reached local storage can never be redeemed by the booth, so fail loudly. */
async function cloudOrLocal<R>(op: (s: DocStore) => Promise<R>) {
  if (storeOf('firestore').kind !== 'firestore') return withFallback(op);
  return { result: await op(storeOf('firestore')), kind: 'firestore' as const };
}

export async function createBooth(ownerId: string, outletId: string, name: string) {
  const boothId = newBoothId();
  const booth: BoothDoc = { ownerId, outletId, name, createdAt: Date.now() };
  const { result, kind } = await cloudOrLocal(async (s) => {
    await s.set(`booths/${boothId}`, { ...booth });
    return issueCode(s, boothId, ownerId, outletId);
  });
  return { boothId, ...result, kind };
}

export async function regenerateCode(booth: { id: string; ownerId: string; outletId: string }) {
  const { result } = await cloudOrLocal((s) => issueCode(s, booth.id, booth.ownerId, booth.outletId));
  return result;
}

export type RedeemError = 'format' | 'notFound' | 'expired';

/** Booth: exchanges a 10-digit code for its booth id, and binds this device to the booth. */
export async function redeemCode(code: string): Promise<LocalPairing | RedeemError> {
  if (!isPairingCode(code)) return 'format';
  let found: { doc: PairingCodeDoc; kind: DocStore['kind'] } | null = null;
  for (const kind of ['firestore', 'local'] as const) {
    const s = storeOf(kind);
    if (kind === 'firestore' && s.kind !== 'firestore') continue;
    try {
      const doc = await s.get<PairingCodeDoc>(`pairingCodes/${code}`);
      if (doc) {
        found = { doc, kind };
        break;
      }
    } catch (err) {
      console.warn('Pairing lookup failed', err);
    }
  }
  if (!found) return 'notFound';
  const s = storeOf(found.kind);
  if (isCodeExpired(found.doc)) {
    await s.remove(`pairingCodes/${code}`).catch(() => {});
    return 'expired';
  }
  const pairedAt = Date.now();
  const { boothId, ownerId, outletId } = found.doc;
  let bound = false;
  const uid = found.kind === 'firestore' ? await deviceFirebase()?.ready : null;
  if (uid) {
    try {
      await s.set(`devices/${uid}`, { boothId, ownerId, outletId, pairCode: code, pairedAt });
      await s.set(`booths/${boothId}`, { deviceUid: uid, pairedAt }, { merge: true });
      bound = true;
    } catch (err) {
      // Rules from before device binding refuse this: pair the old way.
      console.warn('Device binding unavailable', err);
    }
  }
  if (!bound) await s.set(`booths/${boothId}`, { pairedAt }, { merge: true });
  await s.remove(`pairingCodes/${code}`).catch(() => {});
  const pairing: LocalPairing = {
    boothId: found.doc.boothId,
    ownerId: found.doc.ownerId,
    outletId: found.doc.outletId,
    pairedAt,
    source: found.kind,
  };
  setLocalPairing(pairing);
  return pairing;
}

export async function listBooths(ownerId: string): Promise<Array<BoothDoc & { id: string; kind: DocStore['kind'] }>> {
  const out = new Map<string, BoothDoc & { id: string; kind: DocStore['kind'] }>();
  const cloud = storeOf('firestore');
  if (cloud.kind === 'firestore') {
    try {
      for (const b of await cloud.list<BoothDoc>('booths', [['ownerId', ownerId]])) out.set(b.id, { ...b, kind: 'firestore' });
    } catch (err) {
      console.warn('Booth list failed', err);
    }
  }
  for (const b of await localStore().list<BoothDoc>('booths', [['ownerId', ownerId]])) {
    if (!out.has(b.id)) out.set(b.id, { ...b, kind: 'local' });
  }
  return [...out.values()].sort((a, b) => a.createdAt - b.createdAt);
}

export async function unpairBooth(id: string, kind: DocStore['kind']) {
  await storeOf(kind).set(`booths/${id}`, { unpairedAt: Date.now(), deviceUid: '' }, { merge: true });
}

export async function deleteBooth(id: string, kind: DocStore['kind']) {
  await storeOf(kind).remove(`booths/${id}`);
}

export async function renameBooth(id: string, kind: DocStore['kind'], name: string) {
  await storeOf(kind).set(`booths/${id}`, { name }, { merge: true });
}

export async function setBoothLocation(id: string, kind: DocStore['kind'], location: string) {
  await storeOf(kind).set(`booths/${id}`, { location }, { merge: true });
}

export function watchBooth(id: string, kind: DocStore['kind'], cb: (b: BoothDoc | null) => void, onDenied?: () => void) {
  return storeOf(kind).watch<BoothDoc>(`booths/${id}`, cb, onDenied);
}

/** Booth: marks itself online. The dashboard counts a booth as online for a few minutes after. */
export async function touchBooth(id: string, kind: DocStore['kind']) {
  await storeOf(kind).set(`booths/${id}`, { lastSeenAt: Date.now() }, { merge: true });
}

/** Booth: tells the dashboard what its camera offers. */
export async function reportCamera(id: string, kind: DocStore['kind'], camera: CameraExposure) {
  await storeOf(kind).set(`booths/${id}`, { camera: { ...camera, at: Date.now() } }, { merge: true });
}

/** Booth: tells the dashboard about its printer and waiting uploads. */
export async function reportHealth(id: string, kind: DocStore['kind'], health: BoothHealth) {
  await storeOf(kind).set(`booths/${id}`, { health }, { merge: true });
}

export async function getBooth(id: string, kind: DocStore['kind']) {
  return storeOf(kind).get<BoothDoc>(`booths/${id}`);
}

/** Writes changed settings fields. Firestore merges nested maps, so other fields are untouched. */
export async function pushBoothFields(id: string, kind: DocStore['kind'], fields: FieldMap) {
  if (!Object.keys(fields).length) return;
  await storeOf(kind).set(`booths/${id}`, { fields }, { merge: true });
}

// Offline cache of the booth's own settings, so a paired kiosk starts without network.
const fieldsKey = (id: string) => `quickpic_booth_fields_${id}`;

export function readCachedFields(id: string): FieldMap {
  try {
    return JSON.parse(localStorage.getItem(fieldsKey(id)) || '{}') as FieldMap;
  } catch {
    return {};
  }
}

export function writeCachedFields(id: string, fields: FieldMap) {
  localStorage.setItem(fieldsKey(id), JSON.stringify(mergeFields(readCachedFields(id), fields)));
}

export function replaceCachedFields(id: string, fields: FieldMap) {
  localStorage.setItem(fieldsKey(id), JSON.stringify(fields));
}

/** Writes one bypass log entry; falls back to the local store when the cloud write fails. */
export async function logBypass(kind: DocStore['kind'], entry: BypassEntry, id = newBypassId(entry.at)) {
  const who = getCachedUser();
  if (!entry.by && who) entry = { ...entry, by: who.displayName || who.email };
  try {
    await storeOf(kind).set(`bypassLog/${id}`, { ...entry });
  } catch {
    await localStore().set(`bypassLog/${id}`, { ...entry });
  }
  return id;
}

export async function listBypassLog(ownerId: string) {
  const out = new Map<string, BypassEntry & { id: string }>();
  const cloud = storeOf('firestore');
  if (cloud.kind === 'firestore') {
    try {
      for (const e of await cloud.list<BypassEntry>('bypassLog', [['ownerId', ownerId]])) out.set(e.id, e);
    } catch (err) {
      console.warn('Bypass log read failed', err);
    }
  }
  for (const e of await localStore().list<BypassEntry>('bypassLog', [['ownerId', ownerId]])) if (!out.has(e.id)) out.set(e.id, e);
  return [...out.values()].sort((a, b) => b.at - a.at);
}

/** Booth: saves a finished session's transaction. A failed cloud write waits locally and is retried by `flushTransactions`. */
export async function logTransaction(kind: DocStore['kind'], tx: Transaction) {
  const id = newTransactionId(tx.sessionId);
  try {
    await storeOf(kind).set(`transactions/${id}`, { ...tx });
  } catch {
    await localStore().set(`transactions/${id}`, { ...tx });
  }
  return id;
}

/** Booth: sends transactions that were saved locally while the cloud was out of reach. */
export async function flushTransactions(ownerId: string) {
  const cloud = storeOf('firestore');
  if (cloud.kind !== 'firestore') return 0;
  let sent = 0;
  for (const t of await localStore().list<Transaction>('transactions', [['ownerId', ownerId]])) {
    try {
      const { id, ...rest } = t as Transaction & { id: string };
      await cloud.set(`transactions/${id}`, rest);
      await localStore().remove(`transactions/${id}`);
      sent += 1;
    } catch {
      break;
    }
  }
  return sent;
}

export async function listTransactions(ownerId: string) {
  const out = new Map<string, Transaction & { id: string }>();
  const cloud = storeOf('firestore');
  if (cloud.kind === 'firestore') {
    try {
      for (const e of await cloud.list<Transaction>('transactions', [['ownerId', ownerId]])) out.set(e.id, e);
    } catch (err) {
      console.warn('Transactions read failed', err);
    }
  }
  for (const e of await localStore().list<Transaction>('transactions', [['ownerId', ownerId]])) if (!out.has(e.id)) out.set(e.id, e);
  return [...out.values()].sort((a, b) => b.at - a.at);
}
