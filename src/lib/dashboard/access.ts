// Who may open which dashboard page.
// Pure module: unit tests import it directly.

export type DashRole = 'owner' | 'admin' | 'staff';

export type NavKey =
  | 'home'
  | 'gallery'
  | 'photobox'
  | 'frames'
  | 'filters'
  | 'vouchers'
  | 'users'
  | 'sharing'
  | 'bypass'
  | 'settings';

/** Sidebar order. `path` is relative to /dashboard. */
export const NAV: Array<{ key: NavKey; path: string }> = [
  { key: 'home', path: '' },
  { key: 'gallery', path: '/gallery' },
  { key: 'photobox', path: '/photobox' },
  { key: 'frames', path: '/frames' },
  { key: 'filters', path: '/filters' },
  { key: 'vouchers', path: '/vouchers' },
  { key: 'users', path: '/users' },
  { key: 'sharing', path: '/sharing' },
  { key: 'bypass', path: '/bypass' },
  { key: 'settings', path: '/settings' },
];

const STAFF: NavKey[] = ['gallery', 'bypass'];

interface ProfileLike {
  role?: string;
  /** Set on invited members: the owner whose booths they manage. */
  ownerId?: string;
}

/** An account without `ownerId` owns its own booths. Members carry their owner's id and a role. */
export function dashRole(profile: ProfileLike | null | undefined): DashRole | null {
  if (!profile) return null;
  if (!profile.ownerId) return 'owner';
  if (profile.role === 'admin') return 'admin';
  if (profile.role === 'staff') return 'staff';
  return null;
}

export function navFor(role: DashRole | null) {
  if (!role) return [];
  return role === 'staff' ? NAV.filter((n) => STAFF.includes(n.key)) : NAV;
}

/** Matches a pathname under /dashboard to its sidebar item. */
export function navKeyOf(pathname: string, base = '/dashboard'): NavKey | null {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length).replace(/\/+$/, '') : null;
  if (rest === null) return null;
  if (rest === '') return 'home';
  const hit = NAV.filter((n) => n.path && (rest === n.path || rest.startsWith(`${n.path}/`)));
  return hit[0]?.key ?? null;
}

export function canOpen(role: DashRole | null, pathname: string, base = '/dashboard'): boolean {
  if (!role) return false;
  if (role !== 'staff') return true;
  const key = navKeyOf(pathname, base);
  return key !== null && STAFF.includes(key);
}
