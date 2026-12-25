import { ownerStore, type DocData } from '@/lib/cloud';
import { problemOf } from '@/lib/problem';
import { normalizeEmail, toInvite, toMember, type Invite, type Member, type MemberRole } from './members';

const compact = <T,>(xs: Array<T | null>) => xs.filter((x): x is T => x !== null);

export async function listMembers(ownerId: string): Promise<Member[]> {
  const docs = await ownerStore().list<DocData>('users', [['ownerId', ownerId]]);
  return compact(docs.map(toMember)).sort((a, b) => a.email.localeCompare(b.email));
}

/** The account with this email, if it was on the team before and was removed. */
export async function removedMember(ownerId: string, email: string): Promise<string | undefined> {
  const gone = await ownerStore().list<{ email?: unknown }>('users', [['ownerId', ownerId], ['role', 'removed']]);
  return gone.find((m) => normalizeEmail(String(m.email ?? '')) === email)?.id;
}

const inviteOf = (ownerId: string, email: string) => `invites/${ownerId}__${email}`;
/** Older versions filed an invite under the email alone, so only one Owner could invite it. */
const olderInviteOf = (email: string) => `invites/${email}`;

/** The invites an Owner sent, newest first. */
export async function listInvites(ownerId: string): Promise<Invite[]> {
  const docs = await ownerStore().list<DocData>('invites', [['ownerId', ownerId]]);
  return compact(docs.map(toInvite)).sort((a, b) => b.createdAt - a.createdAt);
}

/** The invites that wait for this email. Only its confirmed owner may read them. */
export async function invitesTo(email: string): Promise<Invite[]> {
  const docs = await ownerStore().list<DocData>('invites', [['email', normalizeEmail(email)]]);
  return compact(docs.map(toInvite));
}

/** The one invite that access rules from before `invitesTo` let its person read. */
export async function olderInviteTo(email: string): Promise<Invite[]> {
  const id = normalizeEmail(email);
  const doc = await ownerStore().get<DocData>(olderInviteOf(id));
  return compact([doc && toInvite({ ...doc, id })]);
}

export async function saveInvite({ by, ...invite }: Invite) {
  try {
    await ownerStore().set(inviteOf(invite.ownerId, invite.email), { ...invite, by });
  } catch (err) {
    if (problemOf(err) !== 'denied') throw err;
    // Access rules from before that name refuse it.
    return ownerStore().set(olderInviteOf(invite.email), { ...invite });
  }
  await ownerStore().remove(olderInviteOf(invite.email));
}

export async function revokeInvite(ownerId: string, email: string) {
  await ownerStore().remove(inviteOf(ownerId, normalizeEmail(email)));
  await ownerStore().remove(olderInviteOf(normalizeEmail(email)));
}

export async function setMemberRole(uid: string, role: MemberRole | 'removed') {
  await ownerStore().set(`users/${uid}`, { role }, { merge: true });
}
