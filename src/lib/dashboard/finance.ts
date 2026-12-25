// Money pages: the filter, totals, the rows per photobox and the trend.
// Pure module: unit tests import it directly.
import type { Transaction } from '../booth/transaction.ts';
import { timeNow } from '../clock.ts';
import { addDays, dayKey, inDays, isDay } from '../day.ts';

/** A sale with the location its photobox has now. */
export type Sale = Transaction & { id: string; location: string };

export const RANGES = ['today', 'yesterday', '7d', '30d', 'custom'] as const;
export type RangeKey = (typeof RANGES)[number];

export interface Range {
  range: RangeKey;
  /** The days of a custom range. An empty one is open. */
  from: string;
  to: string;
}

export interface FinanceFilter extends Range {
  paid: boolean;
  bypass: boolean;
  /** Free event sessions. They carry no money, so only Excel lists them. */
  events: boolean;
  location: string;
  boothId: string;
}

/** No sale is older than this. */
export const FIRST_DAY = '2020-01-01';

export const DEFAULT_FILTER: FinanceFilter = { range: '7d', from: '', to: '', paid: true, bypass: true, events: true, location: '', boothId: '' };

/** First and last day of a range, both included. */
export function rangeDays({ range, from, to }: Range, now = timeNow()): { from: string; to: string } {
  const today = dayKey(now);
  switch (range) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    default:
      return from && to && from > to ? { from: to, to: from } : { from, to };
  }
}

/** A session whose price was typed later has two records: the free one and the price. They become one sale. */
export function joinLate<T extends Transaction>(sales: T[]): T[] {
  const late = new Set(sales.filter((s) => s.late).map((s) => s.sessionId));
  const free = new Map(sales.filter((s) => s.method === 'event' && late.has(s.sessionId)).map((s) => [s.sessionId, s]));
  return sales.flatMap((s) => (s.late ? [{ ...free.get(s.sessionId), ...s }] : free.get(s.sessionId) === s ? [] : [s]));
}

/** Paid sessions are QRIS, cash or voucher. A Bypass and a free event session are kinds of their own. */
export function filterSales<T extends Sale>(sales: T[], f: FinanceFilter, now = timeNow()): T[] {
  const { from, to } = rangeDays(f, now);
  return sales.filter((s) => {
    if (!(s.method === 'event' ? f.events : s.method === 'bypass' ? f.bypass : f.paid)) return false;
    if (f.location && s.location !== f.location) return false;
    if (f.boothId && s.boothId !== f.boothId) return false;
    return inDays(s.at, from, to);
  });
}

/** Bypassed sessions count as sessions and prints but add no income. */
export function totals(sales: Transaction[]) {
  const paid = sales.filter((s) => s.method !== 'bypass');
  const sum = (list: Transaction[], of: (s: Transaction) => number) => list.reduce((n, s) => n + of(s), 0);
  const income = sum(paid, (s) => s.amount);
  return {
    booths: new Set(sales.map((s) => s.boothId)).size,
    sessions: sum(sales, (s) => s.sessions),
    prints: sum(sales, (s) => s.prints),
    income,
    extraIncome: sum(paid, (s) => s.extraAmount),
    transactions: paid.length,
    average: paid.length ? Math.round(income / paid.length) : 0,
  };
}

export interface BreakdownRow {
  location: string;
  boothId: string;
  sessions: number;
  prints: number;
  extraPrints: number;
  income: number;
}

/** One row per photobox, grouped by location, biggest income first. */
export function breakdown(sales: Sale[]): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();
  for (const s of sales) {
    const row = rows.get(s.boothId) ?? { location: s.location, boothId: s.boothId, sessions: 0, prints: 0, extraPrints: 0, income: 0 };
    row.sessions += s.sessions;
    row.prints += s.prints;
    row.extraPrints += s.extraPrints;
    row.income += s.method === 'bypass' ? 0 : s.amount;
    rows.set(s.boothId, row);
  }
  return [...rows.values()].sort((a, b) => a.location.localeCompare(b.location) || b.income - a.income || a.boothId.localeCompare(b.boothId));
}

export interface TrendPoint {
  /** YYYY-MM-DD, or YYYY-MM for a month. */
  key: string;
  transactions: number;
  income: number;
  sessions: number;
}

export interface Trend {
  by: 'day' | 'month';
  points: TrendPoint[];
}

/** Longer ranges go by month: bars per day would be too thin to read. */
const MAX_DAYS = 62;

/** Income over time, without gaps and up to today. An open range starts at the first sale. */
export function trend(sales: Sale[], days: { from: string; to: string }, now = timeNow()): Trend {
  const today = dayKey(now);
  const first = days.from || (sales.length ? dayKey(sales.reduce((at, s) => Math.min(at, s.at), Infinity)) : '');
  const from = first && first < FIRST_DAY ? FIRST_DAY : first;
  const to = days.to && days.to < today ? days.to : today;
  if (!from || from > to) return { by: 'day', points: [] };
  const by = addDays(from, MAX_DAYS) > to ? 'day' : 'month';
  const keyOf = (day: string) => (by === 'day' ? day : day.slice(0, 7));

  const points = new Map<string, TrendPoint>();
  for (let day = from; keyOf(day) <= keyOf(to); day = by === 'day' ? addDays(day, 1) : addDays(`${day.slice(0, 7)}-28`, 4)) {
    points.set(keyOf(day), { key: keyOf(day), transactions: 0, income: 0, sessions: 0 });
  }
  for (const s of sales) {
    const point = points.get(keyOf(dayKey(s.at)));
    if (!point) continue;
    point.sessions += s.sessions;
    if (s.method === 'bypass') continue;
    point.transactions += 1;
    point.income += s.amount;
  }
  return { by, points: [...points.values()] };
}

/** Round axis values from 0 to at least `max`. */
export function axisTicks(max: number, parts = 4): number[] {
  if (max <= 0) return [0];
  const rough = max / parts;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** Reads a stored filter, ignoring anything that is not a valid one. */
export function parseFilter(raw: string | null): FinanceFilter {
  let v: Partial<FinanceFilter> | null = null;
  try {
    v = JSON.parse(raw ?? 'null');
  } catch {
    // Not a filter.
  }
  if (!v || typeof v !== 'object') return DEFAULT_FILTER;
  const text = (x: unknown) => (typeof x === 'string' ? x : '');
  return {
    range: RANGES.includes(v.range as RangeKey) ? (v.range as RangeKey) : DEFAULT_FILTER.range,
    from: isDay(v.from) && v.from >= FIRST_DAY ? v.from : '',
    to: isDay(v.to) && v.to >= FIRST_DAY ? v.to : '',
    paid: v.paid !== false,
    bypass: v.bypass !== false,
    events: v.events !== false,
    location: text(v.location),
    boothId: text(v.boothId),
  };
}
