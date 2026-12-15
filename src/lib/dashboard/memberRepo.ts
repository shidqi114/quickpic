import { withFallback } from '@/lib/cloud';
import { normalizeEmail, toInvite, toMember, type Invite, type Member, type MemberRole } from './members';

const compact = <T,>(xs: Array<T | null>) => xs.filter((x): x is T => x !== null);

export async function listMembers(ownerId: string): Promise<Member[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('users', [['ownerId', ownerId]]));
  return compact(result.map(toMember)).sort((a, b) => a.email.localeCompare(b.email));
}

export async function listInvites(ownerId: string): Promise<Invite[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('invites', [['ownerId', ownerId]]));
  return compact(result.map(toInvite)).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveInvite(invite: Invite) {
  const email = normalizeEmail(invite.email);
  await withFallback((s) => s.set(`invites/${email}`, { ...invite, email }));
}

export async function revokeInvite(email: string) {
  await withFallback((s) => s.remove(`invites/${normalizeEmail(email)}`));
}

export async function setMemberRole(uid: string, role: MemberRole | 'removed') {
  await withFallback((s) => s.set(`users/${uid}`, { role }, { merge: true }));
}
