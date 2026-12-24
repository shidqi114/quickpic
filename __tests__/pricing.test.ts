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
    const c = toConfig(setField(setField(setField({}, 'bundlePrints', 4, 1), 'bundlePrice', 60000, 1), 'printEnabled', true, 1));
    const sold = (config: typeof c) => boothPackages(config).map((p) => [p.id, p.price, p.physicalPrintsCount]);
    assert.deepEqual(sold(c), [['session', 35000, 1], ['bundle', 60000, 4]]);
    assert.deepEqual(sold({ ...c, printEnabled: false }), [['session', 35000, 0]]);
  });

  it('sells priced categories guests can pick from, else one session', () => {
    const c = toConfig(setField(setField({}, 'pricingModel', 'category', 1), 'categoryPrices', { strip: 30000, Wedding: 50000, '4r': 0 }, 1));
    const names = (categories?: string[]) => boothPackages(c, categories).map((p) => [p.name, p.price, p.category]);
    assert.deepEqual(names(), [['strip', 30000, 'strip'], ['Wedding', 50000, 'Wedding']]);
    assert.deepEqual(names(['strip', '4r']), [['strip', 30000, 'strip']]);
    assert.deepEqual(names(['4r']), [['Session', 35000, undefined]]);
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
