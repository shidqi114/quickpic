import type { NavKey } from '@/lib/dashboard/access';
import { mayOpen, roleDocId } from '@/lib/dashboard/roles';
import { readRecord } from './firestoreRest';
import { verifyIdToken, type TokenClaims } from './idToken';

export interface Caller {
  uid: string;
  kind: 'device' | 'person';
  /** The Owner whose files this caller may write. */
  ownerId: string;
  /** Whether a person's Role opens one of these dashboard pages. A booth opens none. */
  opens: (...pages: NavKey[]) => Promise<boolean>;
}

/** Local demo (no Firebase configured) skips the sign-in check; production never does. */
export const demoOpen = () => !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NODE_ENV !== 'production';

const projectId = () => process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';

const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

const tokenOf = (req: Request) => /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1];

/** What the bearer token says, which needs no Firestore. Null without a good one. */
export async function claimsOf(req: Request): Promise<TokenClaims | null> {
  const token = tokenOf(req);
  return token ? verifyIdToken(token, projectId()) : null;
}

/**
 * Who is calling, from the bearer token. A booth is accepted only while Firestore, under the rules,
 * still lets that device read its own booth; a person acts for their Owner unless removed.
 * Null for anybody else. Throws when Firestore gives no answer: then nobody knows, and trying again helps.
 */
export async function callerOf(req: Request): Promise<Caller | null> {
  const token = tokenOf(req);
  const claims = await claimsOf(req);
  if (!token || !claims) return null;
  if (claims.provider === 'anonymous') {
    const dev = await readRecord(`devices/${claims.uid}`, { token });
    const boothId = text(dev?.boothId);
    const ownerId = text(dev?.ownerId);
    if (!boothId || !ownerId || !(await readRecord(`booths/${boothId}`, { token }))) return null;
    return { uid: claims.uid, kind: 'device', ownerId, opens: async () => false };
  }
  const me = await readRecord(`users/${claims.uid}`, { token });
  if (!me || me.role === 'removed') return null;
  const person = { role: text(me.role), ownerId: text(me.ownerId) };
  const ownerId = person.ownerId ?? claims.uid;
  return {
    uid: claims.uid,
    kind: 'person',
    ownerId,
    opens: async (...pages) => {
      const hasRole = person.ownerId && person.role && person.role !== 'admin';
      // Fails unless it is certain that the Role has no record: Staff would get its default pages.
      const role = hasRole ? await readRecord(`roles/${roleDocId(ownerId, person.role!)}`, { token }) : null;
      return pages.some((page) => mayOpen(person, role, page));
    },
  };
}
