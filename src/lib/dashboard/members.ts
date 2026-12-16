// Team members and invites. Pure module: unit tests import it directly.

/** 'admin', 'staff', or the id of a role the owner made (starts with r_). */
export type MemberRole = string;

/** An invite waits under the invited email until that person creates an account. */
export interface Invite {
  email: string;
  ownerId: string;
  role: MemberRole;
  createdAt: number;
}

export interface Member {
  uid: string;
  email: string;
  displayName: string;
  role: MemberRole;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const isRole = (r: unknown): r is MemberRole => r === 'admin' || r === 'staff' || (typeof r === 'string' && /^r_[a-z0-9]+$/.test(r));

export function toInvite(raw: Record<string, unknown>): Invite | null {
  const email = typeof raw.email === 'string' ? normalizeEmail(raw.email) : '';
  if (!email || typeof raw.ownerId !== 'string' || !isRole(raw.role)) return null;
  return { email, ownerId: raw.ownerId, role: raw.role, createdAt: Number(raw.createdAt) || 0 };
}

/** Removed members keep their owner id with role "removed", so they can't fall back to owning an account. */
export function toMember(raw: Record<string, unknown>): Member | null {
  const uid = String(raw.uid ?? raw.id ?? '');
  if (!uid || !isRole(raw.role)) return null;
  const email = typeof raw.email === 'string' ? raw.email : '';
  return { uid, email, displayName: typeof raw.displayName === 'string' ? raw.displayName : email, role: raw.role };
}

/** What a new account's profile takes from its invite, if any. */
export function claimInvite(invite: Invite | null): { ownerId: string; role: MemberRole } | null {
  return invite ? { ownerId: invite.ownerId, role: invite.role } : null;
}
