// Money pages: filter, totals, daily series and raw rows from transaction records.
// Pure module: unit tests import it directly.
import type { Transaction } from '../booth/transaction.ts';

export type Tx = Transaction & { id?: string };

export type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export interface FinanceFilter {
  range: RangeKey;
  from: string;
  to: string;
  paid: boolean;
  bypass: boolean;
  outletId: string;
  boothId: string;
}

export const DEFAULT_FILTER: FinanceFilter = { range: '7d', from: '', to: '', paid: true, bypass: true, outletId: '', boothId: '' };

const p2 = (n: number) => String(n).padStart(2, '0');
/** Local calendar day, YYYY-MM-DD. */
export const dayOf = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};

/** First and last day (inclusive) of a range. */
export function rangeDays(f: Pick<FinanceFilter, 'range' | 'from' | 'to'>, now = Date.now()): { from: string; to: string } {
  const day = (back: number) => dayOf(now - back * 86_400_000);
  switch (f.range) {
    case 'today':
      return { from: day(0), to: day(0) };
    case 'yesterday':
      return { from: day(1), to: day(1) };
    case '7d':
      return { from: day(6), to: day(0) };
    case '30d':
      return { from: day(29), to: day(0) };
    default:
      return { from: f.from, to: f.to };
  }
}

/** Paid sessions are QRIS or voucher; bypass is its own kind. Free event sessions carry no money and are left out. */
export function filterTx(txs: Tx[], f: FinanceFilter, now = Date.now()): Tx[] {
  const { from, to } = rangeDays(f, now);
  return txs.filter((t) => {
    if (t.method === 'event') return false;
    if (t.method === 'bypass' ? !f.bypass : !f.paid) return false;
    if (f.outletId && t.outletId !== f.outletId) return false;
    if (f.boothId && t.boothId !== f.boothId) return false;
    const d = dayOf(t.at);
    return (!from || d >= from) && (!to || d <= to);
  });
}

export interface Totals {
  booths: number;
  sessions: number;
  prints: number;
  extraPrints: number;
  income: number;
  extraIncome: number;
  transactions: number;
  average: number;
}

/** Bypassed sessions count as sessions and prints but add no income. */
export function totals(txs: Tx[]): Totals {
  const paid = txs.filter((t) => t.method !== 'bypass');
  const income = paid.reduce((n, t) => n + t.amount, 0);
  const extraIncome = paid.reduce((n, t) => n + t.extraAmount, 0);
  return {
    booths: new Set(txs.map((t) => t.boothId)).size,
    sessions: txs.reduce((n, t) => n + t.sessions, 0),
    prints: txs.reduce((n, t) => n + t.prints, 0),
    extraPrints: txs.reduce((n, t) => n + t.extraPrints, 0),
    income,
    extraIncome,
    transactions: paid.length,
    average: paid.length ? Math.round(income / paid.length) : 0,
  };
}

export interface BreakdownRow {
  outletId: string;
  boothId: string;
  sessions: number;
  prints: number;
  extraPrints: number;
  income: number;
}

/** One row per booth, grouped by outlet, biggest income first within an outlet. */
export function breakdown(txs: Tx[]): BreakdownRow[] {
  const map = new Map<string, BreakdownRow>();
  for (const t of txs) {
    const k = `${t.outletId}|${t.boothId}`;
    const r = map.get(k) ?? { outletId: t.outletId, boothId: t.boothId, sessions: 0, prints: 0, extraPrints: 0, income: 0 };
    r.sessions += t.sessions;
    r.prints += t.prints;
    r.extraPrints += t.extraPrints;
    r.income += t.method === 'bypass' ? 0 : t.amount;
    map.set(k, r);
  }
  return [...map.values()].sort((a, b) => a.outletId.localeCompare(b.outletId) || b.income - a.income || a.boothId.localeCompare(b.boothId));
}

export interface DayPoint {
  day: string;
  transactions: number;
  income: number;
  sessions: number;
}

/** Every day from `from` to `to` (no gaps), so the chart keeps its shape. */
export function dailySeries(txs: Tx[], from: string, to: string): DayPoint[] {
  if (!from || !to || from > to) return [];
  const map = new Map<string, DayPoint>();
  for (const t of txs) {
    const day = dayOf(t.at);
    const r = map.get(day) ?? { day, transactions: 0, income: 0, sessions: 0 };
    r.sessions += t.sessions;
    if (t.method !== 'bypass') {
      r.transactions += 1;
      r.income += t.amount;
    }
    map.set(day, r);
  }
  const out: DayPoint[] = [];
  const end = new Date(`${to}T12:00:00`);
  for (let d = new Date(`${from}T12:00:00`); d <= end && out.length < 400; d = new Date(d.getTime() + 86_400_000)) {
    const k = dayOf(d.getTime());
    out.push(map.get(k) ?? { day: k, transactions: 0, income: 0, sessions: 0 });
  }
  return out;
}

export const FILTER_KEY = 'quickpic_finance_filter';

/** Reads a stored filter, ignoring anything that is not a valid filter. */
export function parseFilter(raw: string | null): FinanceFilter {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<FinanceFilter> | null;
    if (!v || typeof v !== 'object') return DEFAULT_FILTER;
    const range = (['today', 'yesterday', '7d', '30d', 'custom'] as const).includes(v.range as RangeKey) ? (v.range as RangeKey) : DEFAULT_FILTER.range;
    const day = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : '');
    return {
      range,
      from: day(v.from),
      to: day(v.to),
      paid: v.paid !== false,
      bypass: v.bypass !== false,
      outletId: typeof v.outletId === 'string' ? v.outletId : '',
      boothId: typeof v.boothId === 'string' ? v.boothId : '',
    };
  } catch {
    return DEFAULT_FILTER;
  }
}
