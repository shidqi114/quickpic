import { dayKey } from '../day.ts';
import { secureRandom } from '../random.ts';
import type { VoucherCode } from '../../types/photobooth.ts';

export type VoucherType = VoucherCode['type'];
export interface OwnerVoucher extends VoucherCode {
  ownerId: string;
}

export type VoucherCheck =
  | { valid: true; voucher: VoucherCode; discount: number; total: number }
  | { valid: false; reason: 'unknown' | 'off' | 'expired' | 'early' | 'used' | 'place' };

export type VoucherStatus = 'active' | 'used' | 'scheduled' | 'expired' | 'off';

/** Where a voucher stands today. Off beats everything else. */
export function voucherStatus(v: VoucherCode, today = dayKey()): VoucherStatus {
  if (!v.isActive) return 'off';
  if (v.validUntil && v.validUntil < today) return 'expired';
  if (v.validFrom && v.validFrom > today) return 'scheduled';
  if (v.maxUses && v.usageCount >= v.maxUses) return 'used';
  return 'active';
}

/** `n` new codes with a prefix, unique among themselves and `taken`. */
export function makeCodes(prefix: string, n: number, taken: string[] = [], rand: () => number = secureRandom, length = 5): string[] {
  const clean = normalizeCode(prefix).replace(/[^A-Z0-9]/g, '');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seen = new Set(taken.map(normalizeCode));
  const out: string[] = [];
  const want = Math.max(0, Math.min(500, Math.floor(n)));
  let guard = want * 50 + 100;
  while (out.length < want && guard-- > 0) {
    const tail = Array.from({ length }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('');
    const code = `${clean}${clean ? '-' : ''}${tail}`;
    if (seen.has(code)) continue;
    seen.add(code);
    out.push(code);
  }
  return out;
}

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '');

/** What an Owner types for a new code, kept to the keys a guest finds on the booth. */
export const typedCode = (code: string) => normalizeCode(code).replace(/[^A-Z0-9-]/g, '').slice(0, MAX_CODE);
const MAX_CODE = 40;

export function discountFor(v: Pick<VoucherCode, 'type' | 'value'>, total: number) {
  if (v.type === 'free') return total;
  if (v.type === 'percentage') return Math.min(total, Math.round((total * Math.min(100, Math.max(0, v.value))) / 100));
  return Math.min(total, Math.max(0, v.value));
}

/** Locations are typed by hand, so case and extra spaces don't count. */
export const sameLocation = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The voucher is good through the whole of its last day. */
export function checkVoucher(list: VoucherCode[], code: string, total: number, today = dayKey(), where: { outletId?: string; location?: string } = {}): VoucherCheck {
  const clean = normalizeCode(code);
  const voucher = clean ? list.find((v) => v.code === clean) : undefined;
  if (!voucher) return { valid: false, reason: 'unknown' };
  if (!voucher.isActive) return { valid: false, reason: 'off' };
  if (voucher.validUntil && voucher.validUntil < today) return { valid: false, reason: 'expired' };
  if (voucher.validFrom && voucher.validFrom > today) return { valid: false, reason: 'early' };
  if (voucher.maxUses && voucher.usageCount >= voucher.maxUses) return { valid: false, reason: 'used' };
  if (voucher.outletId && where.outletId && voucher.outletId !== where.outletId) return { valid: false, reason: 'place' };
  if (voucher.location && where.location !== undefined && !sameLocation(voucher.location, where.location)) return { valid: false, reason: 'place' };
  const discount = discountFor(voucher, total);
  return { valid: true, voucher, discount, total: Math.max(0, total - discount) };
}

const TYPES: VoucherType[] = ['percentage', 'fixed', 'free'];

export function toOwnerVoucher(raw: Record<string, unknown> & { id: string }): OwnerVoucher | null {
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : '';
  const code = normalizeCode(typeof raw.code === 'string' ? raw.code : raw.id.slice(ownerId.length + 1));
  // Only the Owner's own team can save under this name.
  if (!ownerId || !code || !raw.id.startsWith(voucherDocId(ownerId, ''))) return null;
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
    ...(typeof raw.validFrom === 'string' && raw.validFrom ? { validFrom: raw.validFrom } : {}),
    ...(Number(raw.maxUses) > 0 ? { maxUses: Math.floor(Number(raw.maxUses)) } : {}),
    ...(typeof raw.frameId === 'string' && raw.frameId ? { frameId: raw.frameId } : {}),
    ...(typeof raw.outletId === 'string' && raw.outletId ? { outletId: raw.outletId } : {}),
    ...(typeof raw.location === 'string' && raw.location.trim() ? { location: raw.location.trim() } : {}),
  };
}

/** Doc id per owner, so two owners can both have PROMO10K. */
export const voucherDocId = (ownerId: string, code: string) => `${ownerId}_${normalizeCode(code)}`;

/** Codes early builds copied into every Owner's list. The repo is public, so anyone can try them. */
const STARTERS: Pick<VoucherCode, 'code' | 'type' | 'value' | 'description' | 'validUntil'>[] = [
  { code: 'VIPFREE', type: 'free', value: 100, description: '100% Free VIP Pass', validUntil: '2026-12-31' },
  { code: 'DISCOUNT20', type: 'percentage', value: 20, description: '20% OFF Any Package', validUntil: '2026-12-31' },
  { code: 'PROMO10K', type: 'fixed', value: 10000, description: 'Potongan Rp 10.000', validUntil: '2026-12-31' },
];

/** A starter code still on and exactly as shipped: the Owner never chose it. */
export const isUntouchedStarter = (v: VoucherCode) =>
  v.isActive &&
  !v.validFrom && !v.maxUses && !v.frameId && !v.outletId && !v.location &&
  STARTERS.some((s) => s.code === v.code && s.type === v.type && s.value === v.value && s.description === v.description && s.validUntil === v.validUntil);
