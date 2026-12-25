import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { boothPackages, followPrices, needsPayment, paymentTotal, priceChoice, pricesIn, startPrice, toPrices } from '../src/lib/booth/pricing.ts';
import { DEFAULT_BOOTH_CONFIG, mergeFields, setField, stampFields, toConfig } from '../src/lib/booth/settings.ts';
import { makeBypassEntry } from '../src/lib/booth/bypass.ts';

describe('booth pricing', () => {
  it('event mode never needs payment', () => {
    assert.equal(needsPayment('event'), false);
    assert.equal(needsPayment('regular'), true);
    assert.equal(toConfig({ mode: { v: 'weird', at: 1 } }).mode, 'event');
  });

  it('is one choice in the settings: free, or how guests pay', () => {
    assert.equal(priceChoice({ mode: 'event', priceFrom: 'staff' }), 'free');
    assert.equal(priceChoice({ mode: 'regular', priceFrom: 'staff' }), 'staff');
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

  it('shows the lowest price on the start screen, 0 for free, and none where a User types it', () => {
    const shown = (change: object) => {
      const c = { ...DEFAULT_BOOTH_CONFIG, ...change };
      return startPrice(c, boothPackages(c));
    };
    assert.deepEqual(shown({ mode: 'event' }), { amount: 0, from: false });
    assert.deepEqual(shown({ mode: 'event', priceFrom: 'staff' }), { amount: 0, from: false });
    assert.deepEqual(shown({ mode: 'regular', price: 40000, bundle2Price: 30000 }), { amount: 30000, from: true });
    assert.deepEqual(shown({ mode: 'regular', price: 40000, bundle2Price: 0 }), { amount: 40000, from: false });
    assert.equal(shown({ mode: 'regular', priceFrom: 'staff' }), undefined);
  });

  it('reads a saved general price like settings, and fills what is missing', () => {
    assert.deepEqual(toPrices(), pricesIn(DEFAULT_BOOTH_CONFIG));
    const p = toPrices({ price: -5, bundle2Price: 60000.4, categoryPrices: { strip: 30000, bad: 'x' as never } });
    assert.deepEqual([p.price, p.bundle2Price, p.extraPrintPrice, p.categoryPrices], [0, 60000, 10000, { strip: 30000 }]);
  });

  it('a booth that follows the general price sells nothing of its own any more', () => {
    const own = stampFields({ mode: 'regular', price: 40000, bundlePrints: 4, bundlePrice: 90000, printEnabled: true, pricingModel: 'category', categoryPrices: { Wedding: 80000, strip: 20000 } }, {}, 1);
    const general = toPrices({ pricingModel: 'category', categoryPrices: { strip: 30000 } });
    const edit = stampFields(followPrices(general, toConfig(own)), own, 2);
    const now = toConfig(mergeFields(own, edit));
    assert.equal(now.priceFrom, 'general');
    assert.deepEqual(boothPackages(now).map((p) => [p.name, p.price]), [['strip', 30000]]);
    assert.deepEqual(boothPackages({ ...now, pricingModel: 'bundle' }).map((p) => p.id), ['session']);
    // Without a category price left over, the map says so with 0: saving never removes a key.
    assert.deepEqual(now.categoryPrices, { Wedding: 0, strip: 30000 });
  });

  it('a payment skip logs the package', () => {
    const e = makeBypassEntry({ boothId: 'b', ownerId: 'o', outletId: 'x' }, 'payment', 45000, { packageId: 'bundle' }, 5);
    assert.deepEqual(e, { boothId: 'b', ownerId: 'o', outletId: 'x', kind: 'payment', amount: 45000, packageId: 'bundle', at: 5 });
  });
});
