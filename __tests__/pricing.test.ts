import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { boothPackages, paymentTotal, needsPayment } from '../src/lib/booth/pricing.ts';
import { DEFAULT_BOOTH_CONFIG, toConfig, setField } from '../src/lib/booth/settings.ts';
import { makeBypassEntry } from '../src/lib/booth/bypass.ts';

describe('booth pricing', () => {
  it('event mode never needs payment', () => {
    assert.equal(needsPayment('event'), false);
    assert.equal(needsPayment('regular'), true);
    assert.equal(toConfig({ mode: { v: 'weird', at: 1 } }).mode, 'event');
  });

  it('uses the booth price, and adds a bundle only when set', () => {
    assert.deepEqual(boothPackages(DEFAULT_BOOTH_CONFIG).map((p) => p.price), [35000]);
    const c = toConfig(setField(setField({}, 'bundlePrints', 4, 1), 'bundlePrice', 60000, 1));
    const pk = boothPackages(c);
    assert.deepEqual(pk.map((p) => [p.id, p.price, p.physicalPrintsCount]), [['session', 35000, 1], ['bundle', 60000, 4]]);
  });

  it('totals extra prints at the booth rate', () => {
    assert.equal(paymentTotal(35000, 2, 10000), 55000);
    assert.equal(paymentTotal(35000, -3, 10000), 35000);
  });

  it('a payment skip logs the package', () => {
    const e = makeBypassEntry({ boothId: 'b', ownerId: 'o', outletId: 'x' }, 'payment', 45000, { packageId: 'bundle' }, 5);
    assert.deepEqual(e, { boothId: 'b', ownerId: 'o', outletId: 'x', kind: 'payment', amount: 45000, packageId: 'bundle', at: 5 });
  });
});
