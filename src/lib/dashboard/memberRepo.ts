import { ownerStore, removeIfAny, type DocData } from '@/lib/cloud';
import { normalizeEmail, toInvite, toMember, type Invite, type Member, type MemberRole } from './members';

const compact = <T,>(xs: Array<T | null>) => xs.filter((x): x is T => x !== null);

export async function listMembers(ownerId: string): Promise<Member[]> {
  const docs = await ownerStore().list<DocData>('users', [['ownerId', ownerId]]);
  return compact(docs.map(toMember)).sort((a, b) => a.email.localeCompare(b.email));
}

export async function listInvites(ownerId: string): Promise<Invite[]> {
  const docs = await ownerStore().list<DocData>('invites', [['ownerId', ownerId]]);
  return compact(docs.map(toInvite)).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveInvite(invite: Invite) {
  const email = normalizeEmail(invite.email);
  await ownerStore().set(`invites/${email}`, { ...invite, email });
}

export async function revokeInvite(email: string) {
  await removeIfAny(`invites/${normalizeEmail(email)}`);
}

export async function setMemberRole(uid: string, role: MemberRole | 'removed') {
  await ownerStore().set(`users/${uid}`, { role }, { merge: true });
}
