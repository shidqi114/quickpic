import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVoucher, discountFor, makeCodes, normalizeCode, todayKey, toOwnerVoucher, voucherDocId, voucherStatus } from '../src/lib/booth/vouchers.ts';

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


const vbase = { code: 'A', type: 'percentage' as const, value: 10, description: '', validUntil: '2026-12-31', isActive: true, usageCount: 0 };

test('voucher status: off, expired, scheduled, used up, active', () => {
  const today = '2026-12-15';
  assert.equal(voucherStatus(vbase, today), 'active');
  assert.equal(voucherStatus({ ...vbase, isActive: false, validUntil: '2020-01-01' }, today), 'off');
  assert.equal(voucherStatus({ ...vbase, validUntil: '2026-12-14' }, today), 'expired');
  assert.equal(voucherStatus({ ...vbase, validFrom: '2026-12-16' }, today), 'scheduled');
  assert.equal(voucherStatus({ ...vbase, maxUses: 3, usageCount: 3 }, today), 'used');
  assert.equal(voucherStatus({ ...vbase, maxUses: 0, usageCount: 99 }, today), 'active');
});

test('a voucher is refused before its start, after its uses, and at another outlet', () => {
  const today = '2026-12-15';
  assert.deepEqual(checkVoucher([{ ...vbase, validFrom: '2026-12-16' }], 'a', 1000, today), { valid: false, reason: 'early' });
  assert.deepEqual(checkVoucher([{ ...vbase, maxUses: 1, usageCount: 1 }], 'a', 1000, today), { valid: false, reason: 'used' });
  assert.deepEqual(checkVoucher([{ ...vbase, outletId: 'x1' }], 'a', 1000, today, { outletId: 'x2' }), { valid: false, reason: 'place' });
  assert.equal(checkVoucher([{ ...vbase, outletId: 'x1' }], 'a', 1000, today, { outletId: 'x1' }).valid, true);
});

test('a voucher with a location works only at booths with that location', () => {
  const today = '2026-12-15';
  const v = [{ ...vbase, location: 'Grand Indonesia' }];
  assert.equal(checkVoucher(v, 'a', 1000, today, { location: ' grand indonesia ' }).valid, true);
  assert.deepEqual(checkVoucher(v, 'a', 1000, today, { location: 'Senayan City' }), { valid: false, reason: 'place' });
  assert.deepEqual(checkVoucher(v, 'a', 1000, today, { location: '' }), { valid: false, reason: 'place' });
  // Booth record not loaded yet.
  assert.equal(checkVoucher(v, 'a', 1000, today, {}).valid, true);
  assert.equal(checkVoucher([vbase], 'a', 1000, today, { location: 'Anywhere' }).valid, true);
});

test('bulk codes are unique, prefixed, capped at 500, and skip taken ones', () => {
  const codes = makeCodes('promo', 200, ['PROMO-AAAAA']);
  assert.equal(codes.length, 200);
  assert.equal(new Set(codes).size, 200);
  assert.ok(codes.every((c) => /^PROMO-[A-Z2-9]{5}$/.test(c)));
  assert.equal(makeCodes('x', 9999).length, 500);
  assert.equal(makeCodes('', 3).every((c) => /^[A-Z2-9]{5}$/.test(c)), true);
  // A random source that always repeats cannot loop forever.
  assert.equal(makeCodes('z', 5, [], () => 0).length, 1);
});
