import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOOTH_CONFIG,
  fillGaps,
  isDaemonAddress,
  mergeFields,
  pendingFields,
  stampFields,
  toConfig,
  toFields,
} from '../src/lib/booth/settings.ts';

describe('booth settings sync', () => {
  it('keeps the newer value of each field', () => {
    const local = { pin: { v: '2222', at: 5 }, shotCount: { v: 4, at: 1 } };
    const remote = { pin: { v: '3333', at: 3 }, shotCount: { v: 8, at: 9 }, price: { v: 10, at: 2 } };
    assert.deepEqual(mergeFields(local, remote), {
      pin: { v: '2222', at: 5 },
      shotCount: { v: 8, at: 9 },
      price: { v: 10, at: 2 },
    });
  });

  it('lists local changes the cloud has not seen', () => {
    const local = { pin: { v: '1', at: 1 }, ...stampFields({ shotCount: 3 }, {}, 10) };
    assert.deepEqual(pendingFields(local, { pin: { v: '1', at: 1 } }), { shotCount: { v: 3, at: 10 } });
  });

  it('fills defaults and keeps shots between 1 and 12', () => {
    assert.deepEqual(toConfig({}), DEFAULT_BOOTH_CONFIG);
    const shots = (v: number) => toConfig(stampFields({ shotCount: v })).shotCount;
    assert.deepEqual([0, 8, 40].map(shots), [1, 8, 12]);
  });

  it('follows the general price, unless a price was saved before there was one', () => {
    const from = (fields: object) => toConfig(stampFields(fields)).priceFrom;
    assert.equal(from({}), 'general');
    assert.equal(from({ mode: 'regular', printEnabled: true }), 'general');
    assert.equal(from({ price: 40000 }), 'own');
    assert.equal(from({ bundlePrice: 60000 }), 'own');
    assert.equal(from({ price: 40000, priceFrom: 'general' }), 'general');
    assert.equal(from({ price: 40000, priceFrom: 'staff' }), 'staff');
    assert.equal(from({ price: 40000, priceFrom: 'free' }), 'general');
  });

  it('ignores wrongly typed values and bad PINs', () => {
    const c = toConfig({ countdownSeconds: { v: 'ten', at: 1 }, pin: { v: '12', at: 1 } });
    assert.equal(c.countdownSeconds, DEFAULT_BOOTH_CONFIG.countdownSeconds);
    assert.equal(c.pin, '');
  });

  it('keeps the daemon on this computer', () => {
    assert.equal(toConfig({ daemonUrl: { v: 'http://evil.example', at: 1 } }).daemonUrl, DEFAULT_BOOTH_CONFIG.daemonUrl);
    assert.equal(toConfig({ daemonUrl: { v: 'http://localhost:8000@evil.example', at: 1 } }).daemonUrl, DEFAULT_BOOTH_CONFIG.daemonUrl);
    assert.equal(toConfig({ daemonUrl: { v: 'http://127.0.0.1:8001', at: 1 } }).daemonUrl, 'http://127.0.0.1:8001');
  });

  it('counts settings from days ahead too: the clock of this computer may be behind', () => {
    const inTenDays = Date.now() + 10 * 24 * 3600 * 1000;
    const remote = { price: { v: 50000, at: inTenDays } };
    assert.equal(mergeFields({ price: { v: 35000, at: 1 } }, remote).price?.v, 50000);
    // And a change made after it still wins.
    assert.deepEqual(stampFields({ price: 60000 }, remote), { price: { v: 60000, at: inTenDays + 1 } });
  });

  it('reads settings that something else wrote, and leaves out the odd ones', () => {
    assert.deepEqual(toFields({ price: { v: 5, at: 1 }, a: null, b: 'x', c: {}, d: { v: 1, at: 'now' }, e: { v: 1, at: 1.5 }, f: { v: 1, at: 1e300 } }), { price: { v: 5, at: 1 } });
    for (const odd of [null, undefined, 'x', 7, []]) assert.deepEqual(toFields(odd), {});
  });

  it('keeps the saved number where a field was left empty', () => {
    const typed = { price: NaN, bundle2Price: 0, categoryPrices: { strip: NaN, Wedding: 50000, New: NaN }, name: 'x' };
    assert.deepEqual(fillGaps<object>(typed, { price: 35000, categoryPrices: { strip: 30000 } }), {
      price: 35000, bundle2Price: 0, categoryPrices: { strip: 30000, Wedding: 50000, New: 0 }, name: 'x',
    });
  });

  it('a dashboard edit wins over a booth whose clock runs ahead', () => {
    const now = 1_000_000;
    const onBooth = { price: { v: 30000, at: now + 5000 }, shotCount: { v: 4, at: 1 } };
    const edit = stampFields({ price: 40000, shotCount: 6 }, onBooth, now);
    assert.deepEqual(edit, { price: { v: 40000, at: now + 5001 }, shotCount: { v: 6, at: now } });
    assert.equal(mergeFields(onBooth, edit).price?.v, 40000);
  });

  it('accepts only an address on this computer for the daemon', () => {
    for (const ok of ['http://localhost:8000', 'http://127.0.0.1:8001', 'http://localhost']) assert.equal(isDaemonAddress(ok), true, ok);
    for (const bad of ['https://localhost:8000', 'http://localhost:8000/', 'http://192.168.1.5:8000', 'localhost:8000', '']) assert.equal(isDaemonAddress(bad), false, bad);
  });
});
