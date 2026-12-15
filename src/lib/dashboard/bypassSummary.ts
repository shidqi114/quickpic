// Totals for the Bypass page.
// Pure module: unit tests import it directly.

export interface BypassRow {
  at: number;
  amount: number;
  by?: string;
}

export interface BypassTotals {
  count: number;
  amount: number;
  byStaff: Array<{ by: string; count: number; amount: number }>;
}

/** Entries with no staff name count under an empty name, shown as "Staff PIN". */
export function summarizeBypass(rows: BypassRow[]): BypassTotals {
  const map = new Map<string, { count: number; amount: number }>();
  let amount = 0;
  for (const r of rows) {
    amount += r.amount;
    const k = r.by ?? '';
    const cur = map.get(k) ?? { count: 0, amount: 0 };
    map.set(k, { count: cur.count + 1, amount: cur.amount + r.amount });
  }
  const byStaff = [...map.entries()].map(([by, v]) => ({ by, ...v })).sort((a, b) => b.amount - a.amount || a.by.localeCompare(b.by));
  return { count: rows.length, amount, byStaff };
}

/** Rows inside a range of local days (inclusive, YYYY-MM-DD); an empty bound is open. */
export function inRange<T extends { at: number }>(rows: T[], from: string, to: string): T[] {
  const p = (n: number) => String(n).padStart(2, '0');
  const key = (at: number) => {
    const d = new Date(at);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  return rows.filter((r) => (!from || key(r.at) >= from) && (!to || key(r.at) <= to));
}
