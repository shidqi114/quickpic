// One list of Users from the owner's three records: dashboard accounts, invites and booth PIN records.
// Pure module: unit tests import it directly.

import { normalizeUserId, isStaffPin } from '../booth/staff.ts';

export const ADMIN = 'admin';
export const STAFF = 'staff';
export const MAX_USER_ID = 40;
/** Taken by the "add user" route. */
export const RESERVED_IDS = ['new'];

/** A booth PIN record, as the dashboard reads it. */
export interface PersonRecord {
  userId: string;
  email: string;
  roleId: string;
  /** Empty until the owner sets one. */
  pin: string;
  canBypass: boolean;
  createdAt: number;
}

export interface Account {
  uid: string;
  email: string;
  role: string;
}

export type UserStatus = 'owner' | 'active' | 'invited' | 'none';

export interface TeamUser {
  userId: string;
  email: string;
  role: string;
  pin: string;
  canBypass: boolean;
  createdAt: number;
  status: UserStatus;
  /** Set once the person has signed up. */
  uid?: string;
  isOwner: boolean;
}

const lower = (s: string) => s.trim().toLowerCase();
const prefixOf = (email: string) => normalizeUserId(email.split('@')[0] ?? '') || 'user';

interface Source {
  email: string;
  role: string;
  status: UserStatus;
  uid?: string;
  isOwner: boolean;
}

/**
 * Accounts come first (owner, members, invites). Each takes the PIN record with its email,
 * or else the one whose User ID matches the start of its email. Records left over are users
 * with no dashboard sign-in.
 *
 * `owner` is null for everyone but the Owner, whose account nobody else can read. Admins still see
 * the Owner: the admin record with an email that no account or invite has.
 */
export function mergeTeam(input: { owner: { uid: string; email: string } | null; members: Account[]; invites: Array<{ email: string; role: string }>; records: PersonRecord[] }): TeamUser[] {
  const left = [...input.records];
  const used = new Set<string>();
  const out: TeamUser[] = [];

  const take = (email: string): PersonRecord | undefined => {
    const e = lower(email);
    let hit = left.find((r) => r.email && lower(r.email) === e);
    if (!hit) {
      const p = prefixOf(email);
      hit = left.find((r) => !r.email && r.userId === p);
    }
    if (hit) left.splice(left.indexOf(hit), 1);
    return hit;
  };

  const add = (s: Source) => {
    const rec = take(s.email);
    let userId = rec?.userId ?? prefixOf(s.email);
    // Two accounts can share an email prefix; the second gets a number.
    for (let n = 2; used.has(userId); n++) userId = `${rec?.userId ?? prefixOf(s.email)}${n}`;
    used.add(userId);
    out.push({
      userId,
      email: s.email,
      role: s.isOwner ? ADMIN : s.role,
      pin: rec?.pin ?? '',
      canBypass: rec?.canBypass ?? false,
      createdAt: rec?.createdAt ?? 0,
      status: s.status,
      uid: s.uid,
      isOwner: s.isOwner,
    });
  };

  const known = new Set([...input.members, ...input.invites].map((a) => lower(a.email)));
  const owner = input.owner ?? input.records.find((r) => r.roleId === ADMIN && r.email && !known.has(lower(r.email)));
  if (owner) add({ email: owner.email, role: ADMIN, status: 'owner', uid: input.owner?.uid, isOwner: true });
  for (const m of input.members) add({ email: m.email, role: m.role, status: 'active', uid: m.uid, isOwner: false });
  // An invite can be there twice, or stay behind after its person joined.
  const shown = new Set(out.map((u) => lower(u.email)));
  for (const i of input.invites) {
    if (shown.has(lower(i.email))) continue;
    shown.add(lower(i.email));
    add({ email: i.email, role: i.role, status: 'invited', isOwner: false });
  }
  // Records that no account claimed. Reserve their ids first so accounts above kept theirs.
  for (const r of left) {
    let userId = r.userId;
    for (let n = 2; used.has(userId); n++) userId = `${r.userId}${n}`;
    used.add(userId);
    out.push({ userId, email: r.email, role: r.roleId || STAFF, pin: r.pin, canBypass: r.canBypass, createdAt: r.createdAt, status: 'none', isOwner: false });
  }
  return out;
}

export function searchUsers(users: TeamUser[], q: string): TeamUser[] {
  const s = lower(q);
  return s ? users.filter((u) => u.userId.includes(s) || lower(u.email).includes(s)) : users;
}

export type UserProblem = 'userId' | 'userTaken' | 'pin' | 'pinTaken' | 'email' | 'emailTaken' | 'role';

/** Why a user can't be saved, or null. `others` are the owner's other users. */
export function userProblem(
  form: { userId: string; pin: string; email: string; role: string },
  others: TeamUser[],
  roleIds: string[],
  opts: { emailLocked?: boolean } = {}
): UserProblem | null {
  const id = normalizeUserId(form.userId);
  if (id.replace(/[^a-z0-9]/g, '').length < 2 || id.length > MAX_USER_ID || RESERVED_IDS.includes(id)) return 'userId';
  if (others.some((o) => o.userId === id)) return 'userTaken';
  if (form.pin && !isStaffPin(form.pin)) return 'pin';
  if (form.pin && others.some((o) => o.pin === form.pin)) return 'pinTaken';
  if (!opts.emailLocked) {
    const email = lower(form.email);
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email) || email.length > 254) return 'email';
    if (others.some((o) => lower(o.email) === email)) return 'emailTaken';
  }
  if (!roleIds.includes(form.role)) return 'role';
  return null;
}
