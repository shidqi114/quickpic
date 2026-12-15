import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown, dailySeries, DEFAULT_FILTER, filterTx, parseFilter, rangeDays, totals, type Tx } from '../src/lib/dashboard/finance.ts';

const NOW = new Date(2026, 11, 15, 12).getTime();
const at = (d: number) => new Date(2026, 11, d, 10).getTime();
const tx = (o: Partial<Tx>): Tx => ({
  boothId: 'b1', ownerId: 'o', outletId: 'x1', sessionId: 's', at: at(15), method: 'qris', amount: 35000, discount: 0,
  sessions: 1, prints: 1, extraPrints: 0, extraAmount: 0, ...o,
});

test('ranges: today, yesterday, 7 and 30 days, custom', () => {
  assert.deepEqual(rangeDays({ range: 'today', from: '', to: '' }, NOW), { from: '2026-12-15', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'yesterday', from: '', to: '' }, NOW), { from: '2026-12-14', to: '2026-12-14' });
  assert.deepEqual(rangeDays({ range: '7d', from: '', to: '' }, NOW), { from: '2026-12-09', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: '30d', from: '', to: '' }, NOW), { from: '2026-11-16', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '2026-12-01', to: '2026-12-03' }, NOW), { from: '2026-12-01', to: '2026-12-03' });
});

test('free event sessions never count; paid and bypass can be switched off', () => {
  const list = [tx({}), tx({ method: 'bypass', amount: 0 }), tx({ method: 'event', amount: 0 }), tx({ method: 'voucher', amount: 20000 })];
  const f = { ...DEFAULT_FILTER, range: 'today' as const };
  assert.equal(filterTx(list, f, NOW).length, 3);
  assert.equal(filterTx(list, { ...f, bypass: false }, NOW).length, 2);
  assert.equal(filterTx(list, { ...f, paid: false }, NOW).length, 1);
});

test('filters by day, outlet and booth', () => {
  const list = [tx({ at: at(15) }), tx({ at: at(1) }), tx({ outletId: 'x2' }), tx({ boothId: 'b2' })];
  const f = { ...DEFAULT_FILTER, range: 'today' as const };
  assert.equal(filterTx(list, f, NOW).length, 3);
  assert.equal(filterTx(list, { ...f, outletId: 'x2' }, NOW).length, 1);
  assert.equal(filterTx(list, { ...f, boothId: 'b2' }, NOW).length, 1);
});

test('totals: bypass adds sessions and prints but no income', () => {
  const t = totals([tx({ extraPrints: 2, extraAmount: 20000, prints: 3, amount: 55000 }), tx({ method: 'bypass', amount: 0 }), tx({ boothId: 'b2', sessions: 2, amount: 60000 })]);
  assert.deepEqual(t, { booths: 2, sessions: 4, prints: 5, extraPrints: 2, income: 115000, extraIncome: 20000, transactions: 2, average: 57500 });
  assert.equal(totals([]).average, 0);
});

test('breakdown has one row per booth', () => {
  const rows = breakdown([tx({}), tx({}), tx({ boothId: 'b2', amount: 90000 }), tx({ outletId: 'x0', boothId: 'b9' })]);
  assert.deepEqual(rows.map((r) => [r.outletId, r.boothId, r.sessions, r.income]), [['x0', 'b9', 1, 35000], ['x1', 'b2', 1, 90000], ['x1', 'b1', 2, 70000]]);
});

test('daily series has a point for every day, even empty ones', () => {
  const s = dailySeries([tx({ at: at(13) }), tx({ at: at(13), method: 'bypass', amount: 0 }), tx({ at: at(15), amount: 10000 })], '2026-12-13', '2026-12-16');
  assert.deepEqual(s.map((d) => [d.day, d.transactions, d.income, d.sessions]), [['2026-12-13', 1, 35000, 2], ['2026-12-14', 0, 0, 0], ['2026-12-15', 1, 10000, 1], ['2026-12-16', 0, 0, 0]]);
  assert.deepEqual(dailySeries([], '2026-12-16', '2026-12-13'), []);
});

test('a stored filter is read back; junk falls back to the default', () => {
  assert.deepEqual(parseFilter(JSON.stringify({ ...DEFAULT_FILTER, range: '30d', bypass: false })).range, '30d');
  assert.equal(parseFilter(JSON.stringify({ range: 'nope', from: 'x' })).range, '7d');
  assert.deepEqual(parseFilter('{bad'), DEFAULT_FILTER);
  assert.deepEqual(parseFilter(null), DEFAULT_FILTER);
});
