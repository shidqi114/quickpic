import type { VoucherCode } from '../../types/photobooth.ts';

export type VoucherType = VoucherCode['type'];
export interface OwnerVoucher extends VoucherCode {
  ownerId: string;
}

export type VoucherCheck =
  | { valid: true; voucher: VoucherCode; discount: number; total: number }
  | { valid: false; reason: 'unknown' | 'off' | 'expired' };

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '');

/** Local date as YYYY-MM-DD, the format the dashboard stores. */
export function todayKey(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function discountFor(v: Pick<VoucherCode, 'type' | 'value'>, total: number) {
  if (v.type === 'free') return total;
  if (v.type === 'percentage') return Math.min(total, Math.round((total * Math.min(100, Math.max(0, v.value))) / 100));
  return Math.min(total, Math.max(0, v.value));
}

/** The voucher is good through the whole of its last day. */
export function checkVoucher(list: VoucherCode[], code: string, total: number, today = todayKey()): VoucherCheck {
  const clean = normalizeCode(code);
  const voucher = clean ? list.find((v) => v.code === clean) : undefined;
  if (!voucher) return { valid: false, reason: 'unknown' };
  if (!voucher.isActive) return { valid: false, reason: 'off' };
  if (voucher.validUntil && voucher.validUntil < today) return { valid: false, reason: 'expired' };
  const discount = discountFor(voucher, total);
  return { valid: true, voucher, discount, total: Math.max(0, total - discount) };
}

const TYPES: VoucherType[] = ['percentage', 'fixed', 'free'];

export function toOwnerVoucher(raw: Record<string, unknown> & { id: string }): OwnerVoucher | null {
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : '';
  const code = normalizeCode(typeof raw.code === 'string' ? raw.code : raw.id);
  if (!ownerId || !code) return null;
  const type = TYPES.includes(raw.type as VoucherType) ? (raw.type as VoucherType) : 'percentage';
  const value = type === 'free' ? 100 : Math.max(0, Number(raw.value) || 0);
  return {
    ownerId,
    code,
    type,
    value,
    description: typeof raw.description === 'string' ? raw.description : '',
    validUntil: typeof raw.validUntil === 'string' ? raw.validUntil : '',
    isActive: raw.isActive !== false,
    usageCount: Math.max(0, Math.floor(Number(raw.usageCount) || 0)),
  };
}

/** Doc id per owner, so two owners can both have PROMO10K. */
export const voucherDocId = (ownerId: string, code: string) => `${ownerId}_${normalizeCode(code)}`;
