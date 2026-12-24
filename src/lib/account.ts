import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase';
import { OfflineError, VERIFY_EMAIL } from '@/lib/problem';
import type { UserProfile } from '@/types/photobooth';

const CACHE_KEY = 'quickpic_auth_user';

/** The person signed in on this browser, as last seen. */
export function getCachedUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as UserProfile | null;
  } catch {
    return null;
  }
}

function setCachedUser(user: UserProfile | null) {
  try {
    if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage is blocked: the sign-in still holds for this visit.
  }
}

/** Reads the person's profile, or makes one: a new account owns its own booths, or joins the team that invited its email. */
async function readProfile(user: User): Promise<UserProfile> {
  const db = getFirebaseDb();
  if (!db) throw new OfflineError();
  const email = user.email ?? '';
  const ref = doc(db, 'users', user.uid);
  const profile: UserProfile = { uid: user.uid, email, displayName: user.displayName || email.split('@')[0], role: 'owner', createdAt: Date.now() };

  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data();
    return {
      ...profile,
      role: data.role || profile.role,
      displayName: data.displayName || profile.displayName,
      createdAt: data.createdAt || profile.createdAt,
      ...(data.ownerId ? { ownerId: data.ownerId } : {}),
    };
  }

  // Only a verified email may read its invite. Without this stop, someone invited would end up the Owner of an empty account.
  if (!user.emailVerified) {
    await sendEmailVerification(user).catch(() => {});
    await signOutUser();
    throw Object.assign(new Error('Verify your email'), { code: VERIFY_EMAIL });
  }
  const inviteRef = doc(db, 'invites', email.trim().toLowerCase());
  const invite = (await getDoc(inviteRef)).data();
  if (invite && typeof invite.ownerId === 'string' && /^(admin|staff|r_[a-z0-9]+)$/.test(String(invite.role))) {
    profile.ownerId = invite.ownerId;
    profile.role = invite.role;
  }
  await setDoc(ref, { ...profile }, { merge: true });
  if (invite) await deleteDoc(inviteRef).catch(() => {});
  return profile;
}

const reading = new Map<string, Promise<UserProfile>>();

/**
 * Signing in and the sign-in listener both ask for the profile at the same moment. They share one
 * read: two at once could each claim the same invite, and the slower one would end up an Owner.
 */
function loadProfile(user: User): Promise<UserProfile> {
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

export async function signInWithEmail(email: string, password: string): Promise<UserProfile> {
  const auth = getFirebaseAuth();
  if (!auth) return demoSignIn();
  return loadProfile((await signInWithEmailAndPassword(auth, email, password)).user);
}

export async function createAccount(email: string, password: string): Promise<UserProfile> {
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
function demoSignIn(): UserProfile {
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
export function subscribeToAuth(callback: (user: UserProfile | null) => void): () => void {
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
