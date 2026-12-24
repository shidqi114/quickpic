/**
 * One record per finished session and per paid Reprint, written by the booth. The money pages read these.
 * Pure module: unit tests import it directly.
 */

export type TxMethod = 'qris' | 'voucher' | 'bypass' | 'event';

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
  /** Staff member who skipped the payment, on a bypass. */
  staffId?: string;
  customer?: Customer;
  consent?: boolean;
}

export interface TxInput {
  pairing: { boothId: string; ownerId: string; outletId: string };
  sessionId: string;
  at?: number;
  mode: 'event' | 'regular';
  payment?: { status: 'pending' | 'settled' | 'bypassed'; amount: number; voucherApplied?: { code: string } | null } | null;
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
    at: i.at ?? Date.now(),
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
  if (method === 'bypass' && i.staffId) tx.staffId = i.staffId;
  if (i.customer?.whatsapp) tx.customer = i.customer;
  if (i.consent !== undefined) tx.consent = i.consent;
  return tx;
}

/** A Reprint the guest paid for: money and prints, but no new session. */
export const makeReprint = (pairing: TxInput['pairing'], sessionId: string, prints: number, price: number, at = Date.now()): Transaction => ({
  boothId: pairing.boothId,
  ownerId: pairing.ownerId,
  outletId: pairing.outletId,
  sessionId,
  at,
  method: 'qris',
  amount: price,
  discount: 0,
  sessions: 0,
  prints,
  extraPrints: prints,
  extraAmount: price,
});

/** A session is sold once, and can be reprinted any number of times. */
export const newTransactionId = (tx: Pick<Transaction, 'sessionId' | 'sessions' | 'at'>) => `tx_${tx.sessionId}${tx.sessions ? '' : `_${tx.at.toString(36)}`}`;

/** WhatsApp numbers: digits with an optional leading +, 8 to 15 digits. */
export function cleanWhatsapp(raw: string): string | null {
  const t = raw.trim().replace(/[\s-]/g, '');
  const digits = t.replace(/^\+/, '');
  if (!/^\d{8,15}$/.test(digits)) return null;
  return t.startsWith('+') ? `+${digits}` : digits;
}

export function validateCustomer(name: string, whatsapp: string): { ok: true; customer: Customer } | { ok: false; error: 'whatsapp' } {
  const wa = cleanWhatsapp(whatsapp);
  if (!wa) return { ok: false, error: 'whatsapp' };
  const n = name.trim();
  return { ok: true, customer: n ? { name: n, whatsapp: wa } : { whatsapp: wa } };
}
