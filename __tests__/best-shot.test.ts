import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestOrder, rankShots, scoreShots, shotFlags, type ShotMetrics } from '../src/lib/booth/bestShot.ts';

test('sharper shots rank first', () => {
  const m: ShotMetrics[] = [{ sharpness: 10 }, { sharpness: 100 }, { sharpness: 50 }];
  assert.deepEqual(rankShots(m), [1, 2, 0]);
});

test('scores are normalised to the sharpest shot', () => {
  const s = scoreShots([{ sharpness: 50 }, { sharpness: 100 }, { sharpness: 0 }]);
  assert.equal(s[1], 1);
  assert.equal(s[0], 0.5);
  assert.equal(s[2], 0);
});

test('a face breaks a tie between equally sharp shots', () => {
  const m: ShotMetrics[] = [
    { sharpness: 100, faces: 0 },
    { sharpness: 100, faces: 1 },
  ];
  assert.deepEqual(rankShots(m), [1, 0]);
});

test('ranking is stable when scores are equal', () => {
  const m: ShotMetrics[] = [{ sharpness: 100 }, { sharpness: 100 }, { sharpness: 100 }];
  assert.deepEqual(rankShots(m), [0, 1, 2]);
});

test('face weighting never outranks a much sharper shot', () => {
  // A sharp, faceless shot should still beat a blurry one with a face.
  const m: ShotMetrics[] = [
    { sharpness: 100, faces: 0 },
    { sharpness: 1, faces: 2 },
  ];
  assert.deepEqual(rankShots(m), [0, 1]);
});

test('bestOrder fills each window with the best unused shot', () => {
  const m: ShotMetrics[] = [{ sharpness: 10 }, { sharpness: 90 }, { sharpness: 50 }, { sharpness: 70 }];
  assert.deepEqual(bestOrder(m, 4), [1, 3, 2, 0]);
});

test('bestOrder repeats the best shots when there are fewer photos than windows', () => {
  const m: ShotMetrics[] = [{ sharpness: 90 }, { sharpness: 10 }];
  // 3 windows, 2 photos: best, next, then wrap to best again.
  assert.deepEqual(bestOrder(m, 3), [0, 1, 0]);
});

test('bestOrder is safe with no photos', () => {
  assert.deepEqual(bestOrder([], 2), [0, 0]);
});

test('shotFlags marks a clearly soft frame as blurry', () => {
  const m: ShotMetrics[] = [{ sharpness: 100 }, { sharpness: 20 }, { sharpness: 90 }];
  assert.equal(shotFlags(m, 1).blurry, true); // 20/100 = 0.2 < 0.35
  assert.equal(shotFlags(m, 2).blurry, false); // 0.9
  assert.equal(shotFlags(m, 0).blurry, false);
});
