import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { ownerStore } from '@/lib/cloud';
import { invitesTo, olderInviteTo } from '@/lib/dashboard/memberRepo';
import type { Invite } from '@/lib/dashboard/members';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase';
import { OfflineError, problemOf, VERIFY_EMAIL } from '@/lib/problem';
import type { UserProfile } from '@/types/photobooth';

/** Who is signed in. `invites` are from teams that still wait for an answer. */
export type Account = UserProfile & { invites?: Invite[] };

const CACHE_KEY = 'quickpic_auth_user';

/** The person signed in on this browser, as last seen. */
export function getCachedUser(): Account | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Account | null;
  } catch {
    return null;
  }
}

function setCachedUser(user: Account | null) {
  try {
    if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage is blocked: the sign-in still holds for this visit.
  }
}

const recordOf = (uid: string) => `users/${uid}`;

/** The invites for an account without a team. */
async function openInvites(email: string, isNew: boolean): Promise<Invite[]> {
  try {
    return await invitesTo(email);
  } catch (err) {
    // Whoever has an account can use it. The invites wait for the next sign-in.
    if (!isNew) return [];
    // Access rules from before `invitesTo` refuse it.
    if (problemOf(err) !== 'denied') throw err;
    return olderInviteTo(email);
  }
}

/** Reads the person's profile. A new account owns its own booths, unless it was invited: then it is asked first. */
async function readProfile(user: User): Promise<Account> {
  const store = ownerStore();
  const email = user.email ?? '';
  const fresh: UserProfile = { uid: user.uid, email, displayName: user.displayName || email.split('@')[0], role: 'owner', createdAt: Date.now() };
  const saved = await store.get<Partial<UserProfile>>(recordOf(user.uid));

  // Only a verified email may read its invites. Without this stop, someone invited would end up the Owner of an empty account.
  if (!saved && !user.emailVerified) {
    await sendEmailVerification(user).catch(() => {});
    await signOutUser();
    throw Object.assign(new Error('Verify your email'), { code: VERIFY_EMAIL });
  }
  const profile: UserProfile = {
    ...fresh,
    role: saved?.role || fresh.role,
    displayName: saved?.displayName || fresh.displayName,
    createdAt: saved?.createdAt || fresh.createdAt,
    ...(saved?.ownerId ? { ownerId: saved.ownerId } : {}),
  };
  const teamless = !profile.ownerId || profile.role === 'removed';
  const invites = teamless && user.emailVerified ? await openInvites(email, !saved) : [];
  if (invites.length) return { ...profile, invites };
  if (!saved) await store.set(recordOf(user.uid), { ...profile });
  return profile;
}

/** Joins the team that sent the invite, or turns it down. Gives the account as it is after that. */
export async function answerInvite({ uid, email, displayName, createdAt }: Account, invite: Invite, join: boolean): Promise<Account> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new OfflineError();
  if (join) await ownerStore().set(recordOf(uid), { uid, email, displayName, createdAt, ownerId: invite.ownerId, role: invite.role }, { merge: true });
  await ownerStore().remove(`invites/${invite.id}`);
  return loadProfile(user);
}

const reading = new Map<string, Promise<Account>>();

/** Signing in and the sign-in listener both ask for the profile at the same moment. They share one read. */
function loadProfile(user: User): Promise<Account> {
  const busy = reading.get(user.uid);
  if (busy) return busy;
  const work = readProfile(user)
    .catch((err) => {
      if ((err as { code?: string }).code === VERIFY_EMAIL) throw err;
      // Offline: go on with what this browser knew about the same person.
      const cached = getCachedUser();
      if (cached?.uid === user.uid) return cached;
      throw err;
    })
    .then((profile) => {
      setCachedUser(profile);
      return profile;
    })
    .finally(() => reading.delete(user.uid));
  reading.set(user.uid, work);
  return work;
}

export async function signInWithEmail(email: string, password: string): Promise<Account> {
  const auth = getFirebaseAuth();
  if (!auth) return demoSignIn();
  return loadProfile((await signInWithEmailAndPassword(auth, email, password)).user);
}

export async function createAccount(email: string, password: string): Promise<Account> {
  const auth = getFirebaseAuth();
  if (!auth) return demoSignIn();
  return loadProfile((await createUserWithEmailAndPassword(auth, email, password)).user);
}

/** Sends a reset link. An unknown address looks the same as a known one. */
export async function sendPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await sendPasswordResetEmail(auth, email).catch((err) => {
    if ((err as { code?: string }).code !== 'auth/user-not-found') throw err;
  });
}

/** Without Firebase (local development) one made-up Owner is always signed in. */
function demoSignIn(): Account {
  const profile: UserProfile = { uid: 'usr-demo-01', email: 'owner@quickpic.local', displayName: 'Owner', role: 'operator', createdAt: Date.now() };
  setCachedUser(profile);
  return profile;
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) await signOut(auth).catch(() => {});
  setCachedUser(null);
}

/** Reports who is signed in: at once from this browser's memory, then from Firebase. */
export function subscribeToAuth(callback: (user: Account | null) => void): () => void {
  callback(isFirebaseConfigured ? getCachedUser() : demoSignIn());
  const auth = getFirebaseAuth();
  if (!auth) return () => {};
  const nobody = () => {
    setCachedUser(null);
    callback(null);
  };
  return onAuthStateChanged(auth, (user) => {
    if (user) loadProfile(user).then(callback, nobody);
    else nobody();
  });
}
