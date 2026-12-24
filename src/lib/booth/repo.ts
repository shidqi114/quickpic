// What a booth reads and writes: its pairing, its own record, and the sales it makes.
import { localStore, ownerStore, storeOf, type DocStore } from '@/lib/cloud';
import { deviceFirebase } from '@/lib/cloud/device';
import type { CameraExposure } from '@/lib/hardware/exposure';
import { problemOf } from '@/lib/problem';
import { newBypassId, type BypassEntry } from './bypass';
import type { BoothHealth } from './health';
import { createOutbox } from './outbox';
import { isCodeExpired, isPairingCode, type BoothDoc, type LocalPairing, type PairingCodeDoc } from './pairing';
import type { FieldMap } from './settings';
import { newTransactionId, type Transaction } from './transaction';
import { voucherDocId } from './vouchers';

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

/** Booth: exchanges a 10-digit code for its booth id, and binds this device to the booth. Throws when the cloud can't be reached. */
export async function redeemCode(code: string): Promise<LocalPairing | RedeemError> {
  if (!isPairingCode(code)) return 'format';
  const s = ownerStore();
  const found = await s.get<PairingCodeDoc>(`pairingCodes/${code}`);
  if (!found) return 'notFound';
  if (isCodeExpired(found)) {
    await s.remove(`pairingCodes/${code}`).catch(() => {});
    return 'expired';
  }
  const pairedAt = Date.now();
  const { boothId, ownerId, outletId } = found;
  let bound = false;
  const uid = await deviceFirebase()?.ready;
  if (uid) {
    try {
      await s.set(`devices/${uid}`, { boothId, ownerId, outletId, pairCode: code, pairedAt });
      await s.set(`booths/${boothId}`, { deviceUid: uid, pairedAt }, { merge: true });
      bound = true;
    } catch (err) {
      // Rules from before device binding refuse this: pair the old way.
      if (problemOf(err) !== 'denied') throw err;
    }
  }
  if (!bound) await s.set(`booths/${boothId}`, { pairedAt }, { merge: true });
  await s.remove(`pairingCodes/${code}`).catch(() => {});
  const pairing: LocalPairing = { boothId, ownerId, outletId, pairedAt, source: s.kind };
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

let outbox: ReturnType<typeof createOutbox> | undefined;
const unsent = () => (outbox ??= createOutbox(localStore(), storeOf('firestore')));

/** Booth: saves one Bypass. */
export const logBypass = (entry: BypassEntry) => unsent().add(`bypassLog/${newBypassId(entry.at)}`, { ...entry });

/** Booth: saves the sale of a session or a Reprint. */
export const logTransaction = (tx: Transaction) => unsent().add(`transactions/${newTransactionId(tx)}`, { ...tx });

/** Booth: counts one use of a voucher. */
export const countVoucherUse = ({ ownerId, boothId }: LocalPairing, code: string) =>
  unsent().add(`voucherUses/${crypto.randomUUID()}`, { ownerId, boothId, voucher: voucherDocId(ownerId, code) });

/** Booth: sends what is still waiting on this computer. */
export const flushUnsent = (pairing: LocalPairing) => unsent().flush(pairing);
