/** Pure pairing helpers. No Firebase or `@/` imports: unit tests load this file directly. */

import { isMap, textIn, timeIn, type RawDoc } from '../clean.ts';
import { timeNow } from '../clock.ts';
import { parseExposure, type CameraExposure } from '../hardware/exposure.ts';
import { toHealth, type BoothHealth } from './health.ts';
import { toCheckup, toHelp, type Checkup, type HelpRequest } from './help.ts';
import { toFields, type FieldMap } from './settings.ts';

export const PAIRING_TTL_MS = 15 * 60 * 1000;
const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type RandomFill = (buf: Uint32Array) => Uint32Array;
const defaultRandom: RandomFill = (buf) => crypto.getRandomValues(buf);

export function generatePairingCode(random: RandomFill = defaultRandom): string {
  const [lo, hi] = random(new Uint32Array(2));
  return String(((hi & 0x1fffff) * 2 ** 32 + lo) % 10_000_000_000).padStart(10, '0');
}

export function isPairingCode(code: string): boolean {
  return /^\d{10}$/.test(code);
}

export function newBoothId(random: RandomFill = defaultRandom): string {
  return Array.from(random(new Uint32Array(20)), (n) => ID_ALPHABET[n % ID_ALPHABET.length]).join('');
}

/** Shown as two groups of five. */
export const formatPairingCode = (code: string) => (code.length === 10 ? `${code.slice(0, 5)} ${code.slice(5)}` : code);

export interface PairingCodeDoc {
  boothId: string;
  ownerId: string;
  outletId: string;
  expiresAt: number;
}

/**
 * A photobox that isn't paired yet shows the address of its request as a QR code. Whoever scans it and may pair
 * photoboxes answers with a code.
 */
export interface PairingRequest {
  deviceUid: string;
  /** Four digits that the photobox shows as well, so nobody pairs somebody else's by accident. */
  number: string;
  expiresAt: number;
  code?: string;
}

export const REQUEST_TTL_MS = 10 * 60 * 1000;

export const newRequestNumber = (random: RandomFill = defaultRandom) => String(random(new Uint32Array(1))[0] % 10_000).padStart(4, '0');

export function isCodeExpired(code: Pick<PairingCodeDoc, 'expiresAt'>, now = timeNow()): boolean {
  return now >= code.expiresAt;
}

export interface BoothDoc {
  ownerId: string;
  outletId: string;
  name: string;
  /** Typed by the owner on the booth's edit page. */
  location?: string;
  createdAt: number;
  pairedAt?: number;
  unpairedAt?: number;
  lastSeenAt?: number;
  fields?: FieldMap;
  /** What the booth's camera offers, reported by the booth for the dashboard. */
  camera?: CameraExposure & { at: number };
  /** Printer and waiting uploads, reported by the booth. */
  health?: BoothHealth;
  /** What the dashboard's Troubleshoot asked for last, and the booth's answer. */
  help?: HelpRequest;
  checkup?: Checkup;
}

/** A booth's record as anyone may have written it. */
export function toBooth(raw: RawDoc): BoothDoc & { id: string } {
  const at = (key: 'pairedAt' | 'unpairedAt' | 'lastSeenAt') => (timeIn(raw[key]) ? { [key]: timeIn(raw[key]) } : {});
  const health = toHealth(raw.health);
  const help = toHelp(raw.help);
  const checkup = toCheckup(raw.checkup);
  return {
    id: raw.id,
    ownerId: textIn(raw.ownerId),
    outletId: textIn(raw.outletId),
    name: textIn(raw.name).trim() || 'Photobox',
    location: textIn(raw.location),
    createdAt: timeIn(raw.createdAt),
    fields: toFields(raw.fields),
    ...at('pairedAt'),
    ...at('unpairedAt'),
    ...at('lastSeenAt'),
    ...(isMap(raw.camera) ? { camera: { ...parseExposure(raw.camera), at: timeIn(raw.camera.at) } } : {}),
    ...(health ? { health } : {}),
    ...(help ? { help } : {}),
    ...(checkup ? { checkup } : {}),
  };
}

export interface LocalPairing {
  boothId: string;
  ownerId: string;
  outletId: string;
  pairedAt: number;
  source: 'firestore' | 'local';
}

/** True once the dashboard has unpaired or deleted the booth this device was paired as. */
export function isPairingRevoked(booth: BoothDoc | null, pairing: LocalPairing): boolean {
  if (booth?.ownerId !== pairing.ownerId) return true;
  return typeof booth.unpairedAt === 'number' && booth.unpairedAt >= pairing.pairedAt;
}

export type BoothStatus = 'waiting' | 'paired' | 'unpaired';

export function boothStatus(booth: BoothDoc): BoothStatus {
  if (!booth.pairedAt) return 'waiting';
  if (booth.unpairedAt && booth.unpairedAt >= booth.pairedAt) return 'unpaired';
  return 'paired';
}
