// Roles: a name and the dashboard pages its users may open. Pure module.

import { secureRandom } from '../random.ts';
import { dashRole, NAV, navFor, type NavKey } from './access.ts';

export interface Role {
  id: string;
  /** Empty on Admin and the default Staff, which take their names from the dashboard language. */
  name: string;
  pages: NavKey[];
  createdAt: number;
  /** Staff only: the owner deleted it, so the default doesn't come back. */
  deleted?: boolean;
}

export const ALL_PAGES: NavKey[] = NAV.map((n) => n.key);

export const ADMIN_ROLE: Role = { id: 'admin', name: '', pages: ALL_PAGES, createdAt: 0 };
const STAFF_DEFAULT: Role = { id: 'staff', name: '', pages: ['gallery', 'bypass'], createdAt: 1 };

export const roleDocId = (ownerId: string, id: string) => `${ownerId}__${id}`;

export function toRole(raw: Record<string, unknown>): Role | null {
  // The store puts the doc id in `id`, so the role's own id is `roleId`.
  const id = typeof raw.roleId === 'string' ? raw.roleId : '';
  if (id !== 'staff' && !/^r_[a-z0-9]+$/.test(id)) return null;
  const pages = Array.isArray(raw.pages) ? (raw.pages.filter((p) => ALL_PAGES.includes(p as NavKey)) as NavKey[]) : [];
  return { id, name: typeof raw.name === 'string' ? raw.name : '', pages, createdAt: Number(raw.createdAt) || 0, ...(raw.deleted === true ? { deleted: true } : {}) };
}

/** Stored roles plus the built-in Admin, and Staff unless the owner has changed it. Admin first, then by creation. */
export function withBuiltins(stored: Role[]): Role[] {
  const found = stored.find((r) => r.id === 'staff');
  const staff = found ? (found.deleted ? null : found) : STAFF_DEFAULT;
  const rest = stored.filter((r) => r.id !== 'staff' && r.id !== 'admin').sort((a, b) => a.createdAt - b.createdAt);
  return staff ? [ADMIN_ROLE, staff, ...rest] : [ADMIN_ROLE, ...rest];
}

/**
 * Whether a person may open a page, from their own record and their Role's, if it has one.
 * The same answer as canOpen() in firestore.rules.
 */
export function mayOpen(person: { role?: string; ownerId?: string }, roleDoc: Record<string, unknown> | null, page: NavKey): boolean {
  const role = roleDoc && toRole(roleDoc);
  const pages = roleDoc ? (role && !role.deleted ? role.pages : []) : undefined;
  return navFor(dashRole(person), pages).some((n) => n.key === page);
}

export function newRoleId(rand: () => number = secureRandom): string {
  return `r_${Math.floor(rand() * 36 ** 8).toString(36).padStart(8, '0')}`;
}

/** `others` are the display names of the owner's other roles. */
export function roleProblem(name: string, others: string[]): 'name' | 'nameTaken' | null {
  const n = name.trim().toLowerCase();
  if (!n) return 'name';
  return others.some((o) => o.trim().toLowerCase() === n) ? 'nameTaken' : null;
}

export const pagesOf = (roles: Role[], id: string): NavKey[] | undefined => roles.find((r) => r.id === id)?.pages;
