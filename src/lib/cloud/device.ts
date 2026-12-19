'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { firebaseConfig, isFirebaseConfigured } from '@/lib/firebase';

const DEVICE_APP = 'quickpic-booth';

/**
 * A booth signs in as its own anonymous device on a separate Firebase app, so an Owner signed in
 * on the same browser keeps their session. Under the rules the device acts only for the booth
 * it was paired to.
 */
export const onBoothRoute = () => typeof window !== 'undefined' && /^\/booth(\/|$)/.test(window.location.pathname);

export interface DeviceFirebase {
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
  /** The device's uid, or null when Anonymous sign-in is off (the booth then runs unsigned, as before). */
  ready: Promise<string | null>;
}

let device: DeviceFirebase | null | undefined;

export function deviceFirebase(): DeviceFirebase | null {
  if (device !== undefined) return device;
  if (!isFirebaseConfigured || typeof window === 'undefined') return (device = null);
  let app: FirebaseApp;
  try {
    app = getApps().some((a) => a.name === DEVICE_APP) ? getApp(DEVICE_APP) : initializeApp(firebaseConfig, DEVICE_APP);
  } catch (err) {
    console.warn('Device app unavailable:', err);
    return (device = null);
  }
  const auth = getAuth(app);
  const ready = (async () => {
    try {
      await auth.authStateReady();
      return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid;
    } catch (err) {
      console.warn('Anonymous sign-in failed:', err);
      return null;
    }
  })();
  device = { auth, db: getFirestore(app), storage: getStorage(app), ready };
  return device;
}
