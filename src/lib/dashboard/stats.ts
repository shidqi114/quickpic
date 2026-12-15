// Numbers for the dashboard home.
// Pure module: unit tests import it directly.

export const ONLINE_WINDOW_MS = 3 * 60_000;

export function startOfDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function isOnline(lastSeenAt: number | undefined, now: number): boolean {
  return typeof lastSeenAt === 'number' && now - lastSeenAt <= ONLINE_WINDOW_MS;
}

interface SessionLike {
  id: string;
  createdAt: number;
  boothId?: string;
  prints?: number;
}

export interface TodayStats {
  sessions: number;
  prints: number;
  online: number;
  booths: number;
}

export function todayStats(
  sessions: SessionLike[],
  booths: Array<{ id: string; lastSeenAt?: number }>,
  now: number,
): TodayStats {
  const ids = new Set(booths.map((b) => b.id));
  const from = startOfDay(now);
  const seen = new Set<string>();
  let count = 0;
  let prints = 0;
  for (const s of sessions) {
    if (seen.has(s.id) || s.createdAt < from || !s.boothId || !ids.has(s.boothId)) continue;
    seen.add(s.id);
    count++;
    prints += s.prints ?? 0;
  }
  return {
    sessions: count,
    prints,
    online: booths.filter((b) => isOnline(b.lastSeenAt, now)).length,
    booths: booths.length,
  };
}

export interface OutletStats {
  outletId: string;
  sessions: number;
  prints: number;
  online: number;
  booths: number;
}

/** Today's numbers for each outlet, in the order the outlets are given. */
export function outletStats(
  sessions: SessionLike[],
  booths: Array<{ id: string; outletId: string; lastSeenAt?: number }>,
  outletIds: string[],
  now: number,
): OutletStats[] {
  return outletIds.map((outletId) => {
    const mine = booths.filter((b) => b.outletId === outletId);
    return { outletId, ...todayStats(sessions, mine, now) };
  });
}

/** Newest sessions of these booths, each session once. */
export function recentSessions<T extends SessionLike>(sessions: T[], boothIds: string[], limit = 8): T[] {
  const ids = new Set(boothIds);
  const seen = new Set<string>();
  return [...sessions]
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((s) => s.boothId && ids.has(s.boothId) && !seen.has(s.id) && !!seen.add(s.id))
    .slice(0, limit);
}
