// Totals for the Bypass page.
// Pure module: unit tests import it directly.

export interface BypassTotals {
  count: number;
  amount: number;
  byUser: Array<{ by: string; count: number; amount: number }>;
}

/** Entries without a name were made with the booth's own PIN. They count under an empty name. */
export function summarizeBypass(entries: Array<{ amount: number; by?: string }>): BypassTotals {
  const users = new Map<string, { count: number; amount: number }>();
  for (const { by = '', amount } of entries) {
    const sum = users.get(by) ?? { count: 0, amount: 0 };
    users.set(by, { count: sum.count + 1, amount: sum.amount + amount });
  }
  return {
    count: entries.length,
    amount: entries.reduce((n, e) => n + e.amount, 0),
    byUser: [...users].map(([by, sum]) => ({ by, ...sum })).sort((a, b) => b.amount - a.amount || a.by.localeCompare(b.by)),
  };
}
