'use client';

import { deviceFirebase, onBoothRoute } from '@/lib/cloud/device';
import { getFirebaseAuth } from '@/lib/firebase';

/** `Authorization` for our own server routes: the booth's device token, or the signed-in person's. Empty when neither exists. */
export async function authHeader(): Promise<Record<string, string>> {
  try {
    let token: string | undefined;
    if (onBoothRoute()) {
      const d = deviceFirebase();
      if (d) {
        await d.ready;
        token = await d.auth.currentUser?.getIdToken();
      }
    } else {
      token = await getFirebaseAuth()?.currentUser?.getIdToken();
    }
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

/** A folder name our upload routes accept. */
export const safeSegment = (s: string, fallback = 'default') => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || fallback;
