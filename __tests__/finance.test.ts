import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisTicks, breakdown, DEFAULT_FILTER, filterSales, joinLate, parseFilter, rangeDays, totals, trend, type Sale } from '../src/lib/dashboard/finance.ts';

const NOW = new Date(2026, 11, 15, 12).getTime();
const at = (d: number, month = 11) => new Date(2026, month, d, 10).getTime();
const sale = (o: Partial<Sale>): Sale => ({
  id: 'tx_s', boothId: 'b1', ownerId: 'o', outletId: 'main', location: 'PIM', sessionId: 's', at: at(15), method: 'qris', amount: 35000, discount: 0,
  sessions: 1, prints: 1, extraPrints: 0, extraAmount: 0, ...o,
});

test('ranges: today, yesterday, 7 and 30 days, custom', () => {
  assert.deepEqual(rangeDays({ range: 'today', from: '', to: '' }, NOW), { from: '2026-12-15', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'yesterday', from: '', to: '' }, NOW), { from: '2026-12-14', to: '2026-12-14' });
  assert.deepEqual(rangeDays({ range: '7d', from: '', to: '' }, NOW), { from: '2026-12-09', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: '30d', from: '', to: '' }, NOW), { from: '2026-11-16', to: '2026-12-15' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '2026-12-01', to: '2026-12-03' }, NOW), { from: '2026-12-01', to: '2026-12-03' });
});

test('a custom range takes its days in either order, and either end may be open', () => {
  assert.deepEqual(rangeDays({ range: 'custom', from: '2026-12-09', to: '2026-12-03' }, NOW), { from: '2026-12-03', to: '2026-12-09' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '', to: '2026-12-03' }, NOW), { from: '', to: '2026-12-03' });
  assert.deepEqual(rangeDays({ range: 'custom', from: '', to: '' }, NOW), { from: '', to: '' });
});

test('paid, Bypass and free event sessions can each be left out', () => {
  const list = [sale({}), sale({ method: 'bypass', amount: 0 }), sale({ method: 'event', amount: 0 }), sale({ method: 'voucher', amount: 20000 })];
  const count = (part: object) => filterSales(list, { ...DEFAULT_FILTER, range: 'today', ...part }, NOW).length;
  assert.deepEqual([count({}), count({ paid: false }), count({ bypass: false }), count({ events: false })], [4, 2, 3, 3]);
});

test('cash is income like QRIS', () => {
  const list = [sale({}), sale({ method: 'cash', amount: 50000, staffId: 'rina' })];
  assert.equal(filterSales(list, { ...DEFAULT_FILTER, range: 'today', paid: false }, NOW).length, 0);
  const t = totals(list);
  assert.deepEqual([t.income, t.sessions, t.transactions], [85000, 2, 2]);
});

test('a price typed later takes the place of the free session, with its frame and guest', () => {
  const free = sale({ id: 'tx_s', method: 'event', amount: 0, frameName: 'Gold', customer: { name: 'Sari', whatsapp: '62811' }, at: at(14) });
  const late = sale({ id: 'tx_s_price', method: 'cash', amount: 50000, staffId: 'rina', late: true });
  const other = sale({ id: 'tx_o', sessionId: 'o', method: 'event', amount: 0 });
  const reprint = sale({ id: 'tx_s_1', amount: 10000, sessions: 0 });
  const joined = joinLate([late, reprint, other, free]);
  assert.deepEqual(joined.map((s) => s.id), ['tx_s_price', 'tx_s_1', 'tx_o']);
  const [paid] = joined;
  assert.deepEqual([paid.method, paid.amount, paid.at, paid.frameName, paid.customer?.name, paid.sessions], ['cash', 50000, at(15), 'Gold', 'Sari', 1]);
  // The free record may be from before the chosen days.
  assert.deepEqual(joinLate([late]), [late]);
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
  const t = trend([sale({ at: at(13) }), sale({ at: at(13), method: 'bypass', amount: 0 }), sale({ at: at(15), amount: 10000 })], { from: '2026-12-12', to: '2026-12-15' }, NOW);
  assert.equal(t.by, 'day');
  assert.deepEqual(t.points.map((p) => [p.key, p.transactions, p.income, p.sessions]), [['2026-12-12', 0, 0, 0], ['2026-12-13', 1, 35000, 2], ['2026-12-14', 0, 0, 0], ['2026-12-15', 1, 10000, 1]]);
  assert.deepEqual(trend([], { from: '2026-12-15', to: '2026-12-13' }, NOW).points, []);
});

test('the trend never draws days before the app or after today', () => {
  const t = trend([sale({ at: at(15) }), sale({ at: 0 })], { from: '0002-01-01', to: '9999-12-31' }, NOW);
  assert.deepEqual([t.points[0].key, t.points.at(-1)!.key, t.points.length], ['2020-01', '2026-12', 84]);
  assert.deepEqual(trend([], { from: '2027-01-01', to: '2027-02-01' }, NOW).points, []);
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
  assert.deepEqual([parseFilter('{"range":"custom","from":"0002-12-01","to":"2026-12-03"}')].map((f) => [f.from, f.to]), [['', '2026-12-03']]);
});
