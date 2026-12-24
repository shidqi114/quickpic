// What each User skipped or took, for the Bypass and Income pages.
// Pure module: unit tests import it directly.

export interface UserTotal {
  by: string;
  count: number;
  amount: number;
}

/** One row per User, biggest amount first. What was done with the booth's own PIN counts under an empty name. */
export function totalsByUser(entries: Array<{ amount: number; by?: string }>): UserTotal[] {
  const users = new Map<string, UserTotal>();
  for (const { by = '', amount } of entries) {
    const sum = users.get(by) ?? { by, count: 0, amount: 0 };
    users.set(by, { by, count: sum.count + 1, amount: sum.amount + amount });
  }
  return [...users.values()].sort((a, b) => b.amount - a.amount || a.by.localeCompare(b.by));
}
