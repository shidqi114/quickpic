// What a booth reads and writes: its pairing, its own record, and the sales it makes.
import { getCachedUser } from '@/lib/account';
import { localStore, storeOf, type DocData, type DocStore } from '@/lib/cloud';
import { deviceFirebase } from '@/lib/cloud/device';
import type { CameraExposure } from '@/lib/hardware/exposure';
import { newBypassId, type BypassEntry } from './bypass';
import type { BoothHealth } from './health';
import { isCodeExpired, isPairingCode, type BoothDoc, type LocalPairing, type PairingCodeDoc } from './pairing';
import type { FieldMap } from './settings';
import { newTransactionId, type Transaction } from './transaction';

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

export function replaceCachedFields(id: string, fields: FieldMap) {
  localStorage.setItem(fieldsKey(id), JSON.stringify(fields));
}

/** Booth: saves one Bypass. A failed cloud write waits here until `flushUnsent`. */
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

/** Booth: saves a finished session's transaction. A failed cloud write waits here until `flushUnsent`. */
export async function logTransaction(kind: DocStore['kind'], tx: Transaction) {
  const id = newTransactionId(tx.sessionId);
  try {
    await storeOf(kind).set(`transactions/${id}`, { ...tx });
  } catch {
    await localStore().set(`transactions/${id}`, { ...tx });
  }
  return id;
}

/** Booth: sends the sales and Bypasses that stayed on this device because the cloud refused or was out of reach. */
export async function flushUnsent(ownerId: string) {
  const cloud = storeOf('firestore');
  if (cloud.kind !== 'firestore') return;
  for (const col of ['transactions', 'bypassLog']) {
    for (const { id, ...rest } of await localStore().list<DocData>(col, [['ownerId', ownerId]])) {
      await cloud.set(`${col}/${id}`, rest);
      await localStore().remove(`${col}/${id}`);
    }
  }
}
