'use client';

import { getCachedUser } from '@/lib/firebase';

export const DEMO_OWNER_ID = 'usr-demo-01';

/** The owner whose booths the signed-in account manages, or the demo owner offline/dev. */
export function currentOwnerId(): string {
  const u = getCachedUser();
  return u?.ownerId ?? u?.uid ?? DEMO_OWNER_ID;
}
