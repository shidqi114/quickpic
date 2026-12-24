import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { secondsLeft, formatClock, isUrgent } from '../src/lib/booth/sessionClock.ts';

describe('session clock', () => {
  it('counts down from the start and stops at zero', () => {
    assert.equal(secondsLeft(0, 180, 0), 180);
    assert.equal(secondsLeft(0, 180, 1500), 179);
    assert.equal(secondsLeft(0, 180, 999_999), 0);
    assert.equal(secondsLeft(60_000, 180, 0), 180);
  });
  it('formats minutes and seconds', () => {
    assert.equal(formatClock(185), '3:05');
    assert.equal(formatClock(0), '0:00');
  });
  it('turns urgent near the end', () => {
    assert.equal(isUrgent(31, 180), false);
    assert.equal(isUrgent(30, 180), true);
    assert.equal(isUrgent(6, 30), true);
    assert.equal(isUrgent(7, 30), false);
  });
});
