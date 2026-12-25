/**
 * One record per finished session, per paid Reprint and per price typed later, written by the booth.
 * The money pages read these.
 * Pure module: unit tests import it directly.
 */
import { countIn, isMap, textIn, timeIn, type RawDoc } from '../clean.ts';
import { timeNow } from '../clock.ts';

/** 'cash' is a price that a User typed and took themselves. */
export type TxMethod = 'qris' | 'cash' | 'voucher' | 'bypass' | 'event';

export interface Customer {
  name?: string;
  whatsapp: string;
}

export interface Transaction {
  boothId: string;
  ownerId: string;
  outletId: string;
  sessionId: string;
  at: number;
  method: TxMethod;
  /** Rupiah paid after discount. */
  amount: number;
  discount: number;
  voucherCode?: string;
  frameId?: string;
  frameName?: string;
  packageId?: string;
  sessions: number;
  prints: number;
  extraPrints: number;
  /** Rupiah of the amount that came from extra prints. */
  extraAmount: number;
  /** The User who skipped the payment, or took the cash. */
  staffId?: string;
  /** A price typed after the session, which has a free record of its own. */
  late?: boolean;
  /** A typed price that was put right: what the User typed first, and who changed it when. */
  corrected?: { from: number; by: string; at: number };
  customer?: Customer;
  consent?: boolean;
}

const METHODS: TxMethod[] = ['qris', 'cash', 'voucher', 'bypass', 'event'];
const MORE = ['voucherCode', 'frameId', 'frameName', 'packageId', 'staffId'] as const;

/** A sale's record as anyone may have written it. */
export function toTransaction(raw: RawDoc): Transaction & { id: string } {
  const { customer, corrected } = raw;
  return {
    id: raw.id,
    boothId: textIn(raw.boothId),
    ownerId: textIn(raw.ownerId),
    outletId: textIn(raw.outletId),
    sessionId: textIn(raw.sessionId),
    at: timeIn(raw.at),
    method: METHODS.find((m) => m === raw.method) ?? 'qris',
    amount: countIn(raw.amount),
    discount: countIn(raw.discount),
    sessions: typeof raw.sessions === 'number' ? countIn(raw.sessions) : 1,
    prints: countIn(raw.prints),
    extraPrints: countIn(raw.extraPrints),
    extraAmount: countIn(raw.extraAmount),
    ...Object.fromEntries(MORE.flatMap((key) => (textIn(raw[key]) ? [[key, textIn(raw[key])]] : []))),
    ...(raw.late === true ? { late: true } : {}),
    ...(typeof raw.consent === 'boolean' ? { consent: raw.consent } : {}),
    ...(isMap(corrected) ? { corrected: { from: countIn(corrected.from), by: textIn(corrected.by), at: timeIn(corrected.at) } } : {}),
    ...(isMap(customer) ? { customer: { whatsapp: textIn(customer.whatsapp), ...(textIn(customer.name) ? { name: textIn(customer.name) } : {}) } } : {}),
  };
}

export interface TxInput {
  pairing: { boothId: string; ownerId: string; outletId: string };
  sessionId: string;
  at?: number;
  mode: 'event' | 'regular';
  payment?: { method?: string; status: 'pending' | 'settled' | 'bypassed'; amount: number; voucherApplied?: { code: string } | null } | null;
  /** Full price before any voucher. */
  gross?: number;
  frame?: { id: string; name: string };
  pkg?: { id: string; sessions?: number; physicalPrintsCount: number };
  extraPrints?: number;
  extraPrintPrice?: number;
  staffId?: string;
  customer?: Customer | null;
  consent?: boolean;
}

export function txMethod(i: Pick<TxInput, 'mode' | 'payment'>): TxMethod {
  if (i.mode !== 'regular') return 'event';
  if (i.payment?.status === 'bypassed') return 'bypass';
  if (i.payment?.method === 'cash') return 'cash';
  if (i.payment?.voucherApplied) return 'voucher';
  return 'qris';
}

export function makeTransaction(i: TxInput): Transaction {
  const method = txMethod(i);
  const amount = method === 'event' ? 0 : Math.max(0, Math.round(i.payment?.amount ?? 0));
  const gross = Math.max(amount, Math.round(i.gross ?? amount));
  const tx: Transaction = {
    boothId: i.pairing.boothId,
    ownerId: i.pairing.ownerId,
    outletId: i.pairing.outletId,
    sessionId: i.sessionId,
    at: i.at ?? timeNow(),
    method,
    amount,
    discount: method === 'event' ? 0 : gross - amount,
    sessions: Math.max(1, i.pkg?.sessions ?? 1),
    prints: (i.pkg?.physicalPrintsCount ?? 0) * Math.max(1, i.pkg?.sessions ?? 1) + Math.max(0, i.extraPrints ?? 0),
    extraPrints: Math.max(0, i.extraPrints ?? 0),
    extraAmount: method === 'event' || method === 'bypass' ? 0 : Math.min(amount, Math.max(0, i.extraPrints ?? 0) * Math.max(0, i.extraPrintPrice ?? 0)),
  };
  if (i.payment?.voucherApplied?.code) tx.voucherCode = i.payment.voucherApplied.code;
  if (i.frame) {
    tx.frameId = i.frame.id;
    tx.frameName = i.frame.name;
  }
  if (i.pkg) tx.packageId = i.pkg.id;
  if ((method === 'bypass' || method === 'cash') && i.staffId) tx.staffId = i.staffId;
  if (i.customer?.whatsapp) tx.customer = i.customer;
  if (i.consent !== undefined) tx.consent = i.consent;
  return tx;
}

interface LaterSale {
  sessionId: string;
  prints: number;
  amount: number;
  at?: number;
}

const later = ({ boothId, ownerId, outletId }: TxInput['pairing'], { sessionId, prints, amount, at = timeNow() }: LaterSale) => ({ boothId, ownerId, outletId, sessionId, at, amount, discount: 0, prints });

/** Who took the cash. The booth's own PIN names nobody. */
export interface Cash {
  staffId?: string;
}

const inCash = ({ staffId }: Cash) => ({ method: 'cash' as const, ...(staffId ? { staffId } : {}) });

/** A Reprint the guest paid for, by QRIS or in cash: money and prints, but no new session. */
export const makeReprint = (pairing: TxInput['pairing'], sale: LaterSale, cash?: Cash): Transaction => ({
  ...later(pairing, sale),
  ...(cash ? inCash(cash) : { method: 'qris' }),
  sessions: 0,
  extraPrints: sale.prints,
  extraAmount: sale.amount,
});

/** What a guest paid for a session that was recorded as free. */
export const makeLatePrice = (pairing: TxInput['pairing'], sale: LaterSale, cash: Cash): Transaction => ({
  ...later(pairing, sale),
  ...inCash(cash),
  sessions: 1,
  extraPrints: 0,
  extraAmount: 0,
  late: true,
});

/** Puts a typed price right. What the User typed first stays on the record. */
export const correctPrice = (sale: Transaction, amount: number, by: string, at = timeNow()): Pick<Transaction, 'amount' | 'extraAmount' | 'corrected'> => ({
  amount,
  // All the money of a Reprint is for extra prints.
  extraAmount: sale.sessions ? sale.extraAmount : amount,
  corrected: { from: sale.corrected?.from ?? sale.amount, by, at },
});

/** A session is sold once and gets one price later at most, but can be reprinted any number of times. */
export function newTransactionId({ sessionId, sessions, at, late }: Pick<Transaction, 'sessionId' | 'sessions' | 'at' | 'late'>) {
  if (late) return `tx_${sessionId}_price`;
  return sessions ? `tx_${sessionId}` : `tx_${sessionId}_${at.toString(36)}`;
}

/** WhatsApp numbers: digits with an optional leading +, 8 to 15 digits. */
export function cleanWhatsapp(raw: string): string | null {
  const t = raw.trim().replace(/[\s-]/g, '');
  const digits = t.replace(/^\+/, '');
  if (!/^\d{8,15}$/.test(digits)) return null;
  return t.startsWith('+') ? `+${digits}` : digits;
}

/** Longer names don't fit a table, or the message that goes with a guest's photos. */
export const MAX_NAME = 60;

export function validateCustomer(name: string, whatsapp: string): { ok: true; customer: Customer } | { ok: false; error: 'whatsapp' } {
  const wa = cleanWhatsapp(whatsapp);
  if (!wa) return { ok: false, error: 'whatsapp' };
  const n = name.trim().slice(0, MAX_NAME);
  return { ok: true, customer: n ? { name: n, whatsapp: wa } : { whatsapp: wa } };
}
