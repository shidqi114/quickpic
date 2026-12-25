import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NO_LOCK, afterMiss, lockedFor, shortened } from '../src/lib/booth/pinLock.ts';

describe('PIN lockout', () => {
  it('allows four misses, locks on the fifth', () => {
    let l = NO_LOCK;
    for (let i = 0; i < 4; i++) {
      l = afterMiss(l, 1000);
      assert.equal(lockedFor(l, 1000), 0);
    }
    l = afterMiss(l, 1000);
    assert.equal(lockedFor(l, 1000), 30);
  });
  it('doubles per miss and stops at 15 minutes', () => {
    let l = { fails: 5, until: 0 };
    l = afterMiss(l, 0);
    assert.equal(lockedFor(l, 0), 60);
    l = afterMiss({ fails: 30, until: 0 }, 0);
    assert.equal(lockedFor(l, 0), 900);
  });
  it('frees the pad once the time has passed', () => {
    const l = afterMiss({ fails: 4, until: 0 }, 0);
    assert.equal(lockedFor(l, 29_000), 1);
    assert.equal(lockedFor(l, 30_000), 0);
  });
  it('never lasts longer than 15 minutes when the clock was set back', () => {
    const day = 86_400_000;
    const lock = afterMiss({ fails: 4, until: 0 }, day);
    assert.equal(lockedFor(shortened(lock, 0), 0), 900);
    assert.deepEqual(shortened(lock, day), lock);
  });
});
