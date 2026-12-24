import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisTicks, breakdown, DEFAULT_FILTER, filterSales, parseFilter, rangeDays, totals, trend, type Sale } from '../src/lib/dashboard/finance.ts';

const NOW = new Date(2026, 11, 15, 12).getTime();
const at = (d: number, month = 11) => new Date(2026, month, d, 10).getTime();
const sale = (o: Partial<Sale>): Sale => ({
  boothId: 'b1', ownerId: 'o', outletId: 'main', location: 'PIM', sessionId: 's', at: at(15), method: 'qris', amount: 35000, discount: 0,
  sessions: 1, prints: 1, extraPrints: 0, extraAmount: 0, ...o,
});

test('ranges: today, yesterday, 7 and 30 days, custom', () => {
  assert.deepEqual(rangeDays({ range: 'today', from: '', to: '' }, NOW), { from: '2026-12-15', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'yesterday', from: '', to: '' }, NOW), { from: '2026-12-14', to: '2026-12-14' });
  assert.deepEqual(rangeDays({ range: '7d', from: '', to: '' }, NOW), { from: '2026-12-09', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: '30d', from: '', to: '' }, NOW), { from: '2026-11-16', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '2026-12-01', to: '2026-12-03' }, NOW), { from: '2026-12-01', to: '2026-12-03' });
});

test('a custom range takes its days in either order and waits for a whole year', () => {
  assert.deepEqual(rangeDays({ range: 'custom', from: '2026-12-09', to: '2026-12-03' }, NOW), { from: '2026-12-03', to: '2026-12-09' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '0002-12-01', to: '2026-12-03' }, NOW), { from: '', to: '2026-12-03' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '', to: '' }, NOW), { from: '', to: '' });
});

test('free event sessions never count; paid and bypass can be switched off', () => {
  const list = [sale({}), sale({ method: 'bypass', amount: 0 }), sale({ method: 'event', amount: 0 }), sale({ method: 'voucher', amount: 20000 })];
  const f = { ...DEFAULT_FILTER, range: 'today' as const };
  assert.equal(filterSales(list, f, NOW).length, 3);
  assert.equal(filterSales(list, { ...f, bypass: false }, NOW).length, 2);
  assert.equal(filterSales(list, { ...f, paid: false }, NOW).length, 1);
});

test('filters by day, location and photobox', () => {
  const list = [sale({ at: at(15) }), sale({ at: at(1) }), sale({ location: 'Senayan City' }), sale({ boothId: 'b2' })];
  const f = { ...DEFAULT_FILTER, range: 'today' as const };
  assert.equal(filterSales(list, f, NOW).length, 3);
  assert.equal(filterSales(list, { ...f, location: 'Senayan City' }, NOW).length, 1);
  assert.equal(filterSales(list, { ...f, boothId: 'b2' }, NOW).length, 1);
});

test('totals: bypass adds sessions and prints but no income', () => {
  const t = totals([sale({ extraPrints: 2, extraAmount: 20000, prints: 3, amount: 55000 }), sale({ method: 'bypass', amount: 0 }), sale({ boothId: 'b2', sessions: 2, amount: 60000 })]);
  assert.deepEqual(t, { booths: 2, sessions: 4, prints: 5, income: 115000, extraIncome: 20000, transactions: 2, average: 57500 });
  assert.equal(totals([]).average, 0);
});

test('breakdown has one row per photobox, by location, biggest income first', () => {
  const rows = breakdown([sale({}), sale({}), sale({ boothId: 'b2', amount: 90000 }), sale({ location: 'Grand Indonesia', boothId: 'b9' })]);
  assert.deepEqual(rows.map((r) => [r.location, r.boothId, r.sessions, r.income]), [['Grand Indonesia', 'b9', 1, 35000], ['PIM', 'b2', 1, 90000], ['PIM', 'b1', 2, 70000]]);
});

test('the trend has a point for every day, even empty ones', () => {
  const t = trend([sale({ at: at(13) }), sale({ at: at(13), method: 'bypass', amount: 0 }), sale({ at: at(15), amount: 10000 })], { from: '2026-12-13', to: '2026-12-16' });
  assert.equal(t.by, 'day');
  assert.deepEqual(t.points.map((p) => [p.key, p.transactions, p.income, p.sessions]), [['2026-12-13', 1, 35000, 2], ['2026-12-14', 0, 0, 0], ['2026-12-15', 1, 10000, 1], ['2026-12-16', 0, 0, 0]]);
  assert.deepEqual(trend([], { from: '2026-12-16', to: '2026-12-13' }).points, []);
});

test('a long trend goes by month and an open range starts at the first sale', () => {
  const list = [sale({ at: at(31, 7) }), sale({ at: at(1, 9), amount: 5000 }), sale({ at: at(15) })];
  const t = trend(list, { from: '', to: '' }, NOW);
  assert.equal(t.by, 'month');
  assert.deepEqual(t.points.map((p) => [p.key, p.income]), [['2026-08', 35000], ['2026-09', 0], ['2026-10', 5000], ['2026-11', 0], ['2026-12', 35000]]);
  assert.deepEqual(trend([], { from: '', to: '' }, NOW).points, []);
});

test('axis values are round and reach the highest bar', () => {
  assert.deepEqual(axisTicks(0), [0]);
  assert.deepEqual(axisTicks(35000), [0, 10000, 20000, 30000, 40000]);
  assert.deepEqual(axisTicks(3), [0, 1, 2, 3]);
  for (const max of [7, 99, 1234, 87_500, 2_345_678]) assert.ok(axisTicks(max).at(-1)! >= max, String(max));
});

test('a stored filter is read back; junk falls back to the default', () => {
  assert.equal(parseFilter(JSON.stringify({ ...DEFAULT_FILTER, range: '30d', bypass: false })).range, '30d');
  assert.equal(parseFilter(JSON.stringify({ range: 'nope', from: 'x' })).range, '7d');
  assert.deepEqual(parseFilter('{bad'), DEFAULT_FILTER);
  assert.deepEqual(parseFilter(null), DEFAULT_FILTER);
});
