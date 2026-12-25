// Team members and invites. Pure module: unit tests import it directly.

/** 'admin', 'staff', or the id of a role the owner made (starts with r_). */
export type MemberRole = string;

/** An invite waits until the person with that email signs in and answers it. */
export interface Invite {
  /** The name of its record, once there is one. */
  id?: string;
  email: string;
  ownerId: string;
  role: MemberRole;
  createdAt: number;
  /** The email of whoever sent it. Older ones have none. */
  by?: string;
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

const isRole = (r: unknown): r is MemberRole => r === 'admin' || r === 'staff' || (typeof r === 'string' && /^r_[a-z0-9]+$/.test(r));

export function toInvite(raw: Record<string, unknown>): Invite | null {
  const email = typeof raw.email === 'string' ? normalizeEmail(raw.email) : '';
  if (!email || typeof raw.ownerId !== 'string' || !isRole(raw.role)) return null;
  return {
    email,
    ownerId: raw.ownerId,
    role: raw.role,
    createdAt: Number(raw.createdAt) || 0,
    ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
    ...(typeof raw.by === 'string' && raw.by ? { by: raw.by } : {}),
  };
}

/** Removed members keep their owner id with role "removed", so they can't fall back to owning an account. */
export function toMember(raw: Record<string, unknown>): Member | null {
  const uid = String(raw.uid ?? raw.id ?? '');
  if (!uid || !isRole(raw.role)) return null;
  const email = typeof raw.email === 'string' ? raw.email : '';
  return { uid, email, displayName: typeof raw.displayName === 'string' ? raw.displayName : email, role: raw.role };
}
