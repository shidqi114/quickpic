import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkVoucher, discountFor, normalizeCode, todayKey, toOwnerVoucher, voucherDocId } from '../src/lib/booth/vouchers.ts';

const base = { description: '', isActive: true, usageCount: 0, validUntil: '2026-12-31' };
const list = [
  { ...base, code: 'VIPFREE', type: 'free' as const, value: 100 },
  { ...base, code: 'DISCOUNT20', type: 'percentage' as const, value: 20 },
  { ...base, code: 'PROMO10K', type: 'fixed' as const, value: 10000 },
  { ...base, code: 'OLD', type: 'fixed' as const, value: 5000, validUntil: '2025-01-01' },
  { ...base, code: 'PAUSED', type: 'fixed' as const, value: 5000, isActive: false },
];

describe('vouchers', () => {
  it('keeps the starter codes working', () => {
    const r = checkVoucher(list, ' discount20 ', 50000, '2026-06-01');
    assert.ok(r.valid);
    assert.equal(r.total, 40000);
    assert.equal((checkVoucher(list, 'vipfree', 50000, '2026-06-01') as { total: number }).total, 0);
    assert.equal((checkVoucher(list, 'PROMO10K', 8000, '2026-06-01') as { total: number }).total, 0);
  });

  it('rejects unknown, paused and expired codes', () => {
    assert.deepEqual(checkVoucher(list, 'NOPE', 1000, '2026-06-01'), { valid: false, reason: 'unknown' });
    assert.deepEqual(checkVoucher(list, '', 1000, '2026-06-01'), { valid: false, reason: 'unknown' });
    assert.deepEqual(checkVoucher(list, 'PAUSED', 1000, '2026-06-01'), { valid: false, reason: 'off' });
    assert.deepEqual(checkVoucher(list, 'OLD', 1000, '2026-06-01'), { valid: false, reason: 'expired' });
  });

  it('is good through its last day', () => {
    assert.ok(checkVoucher(list, 'PROMO10K', 30000, '2026-12-31').valid);
    assert.equal(checkVoucher(list, 'PROMO10K', 30000, '2027-01-01').valid, false);
  });

  it('never discounts past the total', () => {
    assert.equal(discountFor({ type: 'percentage', value: 150 }, 1000), 1000);
    assert.equal(discountFor({ type: 'fixed', value: -5 }, 1000), 0);
  });

  it('parses stored docs', () => {
    assert.equal(toOwnerVoucher({ id: 'x', code: 'a' }), null);
    const v = toOwnerVoucher({ id: 'o_A', ownerId: 'o', code: ' sale 5 ', type: 'weird', value: '7', usageCount: -2 });
    assert.deepEqual(v, { ownerId: 'o', code: 'SALE5', type: 'percentage', value: 7, description: '', validUntil: '', isActive: true, usageCount: 0 });
    assert.equal(voucherDocId('o', 'sale5'), 'o_SALE5');
    assert.equal(normalizeCode(' a b '), 'AB');
    assert.equal(todayKey(new Date(2026, 0, 5)), '2026-01-05');
  });
});
