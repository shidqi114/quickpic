'use client';

import { getCachedUser } from '@/lib/firebase';

export const DEMO_OWNER_ID = 'usr-demo-01';

/** The signed-in owner's id, or the demo owner when nobody is signed in (offline/dev). */
export function currentOwnerId(): string {
  return getCachedUser()?.uid ?? DEMO_OWNER_ID;
}
