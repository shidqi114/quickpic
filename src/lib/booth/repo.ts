// What a booth reads and writes: its pairing, its own record, and the sales it makes.
import { checkClock, timeNow } from '@/lib/clock';
import type { Raw } from '@/lib/clean';
import { localStore, ownerStore, storeOf, type DocStore } from '@/lib/cloud';
import { deviceFirebase } from '@/lib/cloud/device';
import type { CameraExposure } from '@/lib/hardware/exposure';
import { newBypassId, type BypassEntry } from './bypass';
import { fetchFrames } from './frameRepo';
import type { BoothHealth } from './health';
import type { Checkup } from './help';
import { createOutbox } from './outbox';
import { isCodeExpired, isPairingCode, toBooth, type BoothDoc, type LocalPairing, type PairingCodeDoc } from './pairing';
import type { Pickup } from './pickup';
import { toFields, type FieldMap } from './settings';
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
  if (p) keep(PAIRING_KEY, p);
  else localStorage.removeItem(PAIRING_KEY);
}

/** With full storage the booth runs on, and the next start needs the cloud. */
function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Not kept on this computer:', key, err);
  }
}

export type RedeemError = 'format' | 'notFound' | 'expired';

/** Booth: exchanges a 10-digit code for its booth id, and binds this device to the booth. Throws when the cloud can't be reached. */
export async function redeemCode(code: string): Promise<LocalPairing | RedeemError> {
  if (!isPairingCode(code)) return 'format';
  const s = ownerStore();
  const [found] = await Promise.all([s.get<PairingCodeDoc>(`pairingCodes/${code}`), checkClock()]);
  if (!found) return 'notFound';
  if (isCodeExpired(found)) {
    await s.remove(`pairingCodes/${code}`).catch(() => {});
    return 'expired';
  }
  const pairedAt = timeNow();
  const { boothId, ownerId, outletId } = found;
  const uid = await deviceFirebase()?.ready;
  // The demo has no devices to tell apart.
  if (uid) await s.set(`devices/${uid}`, { boothId, ownerId, outletId, pairCode: code, pairedAt });
  await s.set(`booths/${boothId}`, { ...(uid ? { deviceUid: uid } : {}), pairedAt }, { merge: true });
  await s.remove(`pairingCodes/${code}`).catch(() => {});
  const pairing: LocalPairing = { boothId, ownerId, outletId, pairedAt, source: s.kind };
  setLocalPairing(pairing);
  // The first guest gets the right price and frames. What can't be read now comes while the booth runs.
  const settings = getBooth(boothId, s.kind).then((booth) => replaceCachedFields(boothId, booth?.fields ?? {}));
  await Promise.all([settings, fetchFrames(pairing)]).catch(() => {});
  return pairing;
}

export function watchBooth(id: string, kind: DocStore['kind'], cb: (b: BoothDoc | null) => void, onDenied?: () => void) {
  return storeOf(kind).watch<Raw>(`booths/${id}`, (raw) => cb(raw && toBooth({ ...raw, id })), onDenied);
}

/** Booth: marks itself online. The dashboard counts a booth as online for a few minutes after. */
export async function touchBooth(id: string, kind: DocStore['kind']) {
  await storeOf(kind).set(`booths/${id}`, { lastSeenAt: timeNow() }, { merge: true });
}

/** Booth: tells the dashboard what its camera offers. */
export async function reportCamera(id: string, kind: DocStore['kind'], camera: CameraExposure) {
  await storeOf(kind).set(`booths/${id}`, { camera: { ...camera, at: timeNow() } }, { merge: true });
}

/** Booth: tells the dashboard about its hardware and waiting uploads. */
export async function reportHealth(id: string, kind: DocStore['kind'], health: BoothHealth) {
  // Saving merges, so a trouble that is over has to be cleared.
  await storeOf(kind).set(`booths/${id}`, { health: { ...health, trouble: health.trouble ?? '' } }, { merge: true });
}

/** Booth: answers the dashboard's Troubleshoot. */
export async function reportCheckup({ boothId, source }: LocalPairing, checkup: Checkup) {
  await storeOf(source).set(`booths/${boothId}`, { checkup }, { merge: true });
}

export async function getBooth(id: string, kind: DocStore['kind']): Promise<BoothDoc | null> {
  const raw = await storeOf(kind).get<Raw>(`booths/${id}`);
  return raw && toBooth({ ...raw, id });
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
    return toFields(JSON.parse(localStorage.getItem(fieldsKey(id)) || '{}'));
  } catch {
    return {};
  }
}

export function replaceCachedFields(id: string, fields: FieldMap) {
  keep(fieldsKey(id), fields);
}

let outbox: ReturnType<typeof createOutbox> | undefined;
const unsent = () => (outbox ??= createOutbox(localStore(), storeOf('firestore')));

/** Booth: saves one Bypass. */
export const logBypass = (entry: BypassEntry) => unsent().add(`bypassLog/${newBypassId(entry.at)}`, { ...entry });

/** Booth: saves the sale of a session or a Reprint. */
export async function logTransaction(tx: Transaction) {
  await unsent().add(`transactions/${newTransactionId(tx)}`, { ...tx });
  if (notedSale()?.sessionId === tx.sessionId) localStorage.removeItem(NOTED_SALE);
}

const NOTED_SALE = 'quickpic_noted_sale';

const notedSale = (): Transaction | null => {
  try {
    return JSON.parse(localStorage.getItem(NOTED_SALE) ?? 'null') as Transaction | null;
  } catch {
    return null;
  }
};

/** Booth: notes a sale as it is paid, before the session has ended. */
export const noteSale = (tx: Transaction) => keep(NOTED_SALE, tx);

/** Booth: saves the sale of a session that never ended, because the power went, say. */
export async function saveNotedSale() {
  const tx = notedSale();
  if (tx) await logTransaction(tx);
}

/** Booth: counts one use of a voucher. */
export const countVoucherUse = ({ ownerId, boothId }: LocalPairing, code: string) =>
  unsent().add(`voucherUses/${crypto.randomUUID()}`, { ownerId, boothId, voucher: voucherDocId(ownerId, code) });

/** Booth: tells the Owner's other booths of a print that it owes, or no longer owes. */
export const savePickup = ({ id, ...pickup }: Pickup) => unsent().add(`pickups/${id}`, pickup);

/** Booth: sends what is still waiting on this computer. */
export const flushUnsent = (pairing: LocalPairing) => unsent().flush(pairing);

/** Booth: how many sales, Bypasses, voucher uses and pickups are only on this computer. */
export const unsentCount = ({ ownerId }: LocalPairing) => unsent().size(ownerId);
