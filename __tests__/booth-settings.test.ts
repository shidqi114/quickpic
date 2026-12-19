import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOOTH_CONFIG,
  applyRemote,
  mergeFields,
  pendingFields,
  setField,
  toConfig,
} from '../src/lib/booth/settings.ts';

describe('booth settings sync', () => {
  it('keeps the newer value of each field', () => {
    const local = { pin: { v: '2222', at: 5 }, shotMax: { v: 4, at: 1 } };
    const remote = { pin: { v: '3333', at: 3 }, shotMax: { v: 8, at: 9 }, price: { v: 10, at: 2 } };
    assert.deepEqual(mergeFields(local, remote), {
      pin: { v: '2222', at: 5 },
      shotMax: { v: 8, at: 9 },
      price: { v: 10, at: 2 },
    });
  });

  it('lists local changes the cloud has not seen', () => {
    const local = setField({ pin: { v: '1', at: 1 } }, 'shotCount', 3, 10);
    assert.deepEqual(pendingFields(local, { pin: { v: '1', at: 1 } }), { shotCount: { v: 3, at: 10 } });
  });

  it('fills defaults and clamps shots to the maximum', () => {
    assert.deepEqual(toConfig({}), DEFAULT_BOOTH_CONFIG);
    const c = toConfig({ shotMax: { v: 3, at: 1 }, shotCount: { v: 6, at: 1 } });
    assert.equal(c.shotMax, 3);
    assert.equal(c.shotCount, 3);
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

  it('ignores stamps from the far future', () => {
    const merged = mergeFields({ shotCount: { v: 4, at: 1 } }, { shotCount: { v: 2, at: Date.now() + 10 * 24 * 3600 * 1000 } });
    assert.equal(merged.shotCount?.v, 4);
  });

  it('holds remote changes during a session', () => {
    const cur = { pin: { v: '1', at: 1 } };
    const remote = { pin: { v: '2', at: 2 } };
    assert.deepEqual(applyRemote(cur, remote, true), { applied: cur, held: remote });
    assert.deepEqual(applyRemote(cur, remote, false), { applied: remote, held: null });
  });
});
