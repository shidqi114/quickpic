// Numbers for the dashboard's first page.
// Pure module: unit tests import it directly.
import { startOfDay } from '../day.ts';
import { boothLocations, locationByBooth } from '../booth/templates.ts';

const ONLINE_WINDOW_MS = 3 * 60_000;

export function isOnline(lastSeenAt: number | undefined, now: number): boolean {
  return typeof lastSeenAt === 'number' && now - lastSeenAt <= ONLINE_WINDOW_MS;
}

interface SessionLike {
  id: string;
  createdAt: number;
  boothId?: string;
  prints?: number;
}

interface BoothLike {
  id: string;
  location?: string;
  lastSeenAt?: number;
}

export interface TodayStats {
  sessions: number;
  prints: number;
  online: number;
  booths: number;
}

/** Today's numbers of these booths. Sessions of other booths, such as removed ones, are left out. */
export function todayStats(sessions: SessionLike[], booths: BoothLike[], now: number): TodayStats {
  const ids = new Set(booths.map((b) => b.id));
  const from = startOfDay(now);
  const today = sessions.filter((s) => s.createdAt >= from && s.boothId && ids.has(s.boothId));
  return {
    sessions: today.length,
    prints: today.reduce((n, s) => n + (s.prints ?? 0), 0),
    online: booths.filter((b) => isOnline(b.lastSeenAt, now)).length,
    booths: booths.length,
  };
}

export type LocationStat = TodayStats & { location: string };

/** Today's numbers per location, none when no booth has one. Booths without a location come last, under ''. */
export function locationStats(sessions: SessionLike[], booths: BoothLike[], now: number): LocationStat[] {
  const places = boothLocations(booths);
  if (!places.length) return [];
  const place = locationByBooth(booths);
  if (booths.some((b) => !place.get(b.id))) places.push('');
  return places.map((location) => ({ location, ...todayStats(sessions, booths.filter((b) => place.get(b.id) === location), now) }));
}
