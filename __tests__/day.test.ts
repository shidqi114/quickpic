import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayKey, inDays, isDay, startOfDay } from '../src/lib/day.ts';

test('a moment falls on its local day', () => {
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(startOfDay('2026-12-15'), new Date(2026, 11, 15).getTime());
  assert.equal(startOfDay(new Date(2026, 11, 15, 18, 30).getTime()), new Date(2026, 11, 15).getTime());
});

test('days are added across months and years', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('a range of days includes both ends and may be open', () => {
  const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
  const count = (from: string, to: string) => [at(1), at(5, 0), at(9, 23)].filter((x) => inDays(x, from, to)).length;
  assert.equal(count('2026-12-05', '2026-12-09'), 2);
  assert.equal(count('', '2026-12-05'), 2);
  assert.equal(count('2026-12-06', ''), 1);
  assert.equal(count('', ''), 3);
});

test('only YYYY-MM-DD is a day', () => {
  assert.equal(isDay('2026-12-05'), true);
  for (const v of ['2026-12-5', '', null, 20261205]) assert.equal(isDay(v), false);
});
