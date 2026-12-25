import type { NavKey } from '@/lib/dashboard/access';
import { mayOpen, roleDocId } from '@/lib/dashboard/roles';
import { verifyIdToken } from './idToken';

export interface Caller {
  uid: string;
  kind: 'device' | 'person';
  /** The Owner whose files this caller may write. */
  ownerId: string;
  /** Whether a person's Role opens this dashboard page. A booth opens none. */
  opens: (page: NavKey) => Promise<boolean>;
}

/** Local demo (no Firebase configured) skips the sign-in check; production never does. */
export const demoOpen = () => !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NODE_ENV !== 'production';

const projectId = () => process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';

/** Firestore's way of writing a value down, as far as these records use it. */
interface Value {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  arrayValue?: { values?: Value[] };
}
const plain = (v: Value): unknown => (v.arrayValue ? (v.arrayValue.values ?? []).map(plain) : (v.stringValue ?? v.booleanValue ?? v.integerValue));

/** Reads a record as the caller, so the rules decide. Null when it isn't there: they refuse a missing one like a forbidden one. */
async function readDoc(path: string, token: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore answered ${res.status}`);
  const doc = (await res.json()) as { fields?: Record<string, Value> };
  return Object.fromEntries(Object.entries(doc.fields ?? {}).map(([key, value]) => [key, plain(value)]));
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/**
 * Who is calling, from the bearer token. A booth is accepted only while Firestore, under the rules,
 * still lets that device read its own booth; a person acts for their Owner unless removed.
 */
export async function callerOf(req: Request): Promise<Caller | null> {
  const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) return null;
  const claims = await verifyIdToken(token, projectId());
  if (!claims) return null;
  try {
    if (claims.provider === 'anonymous') {
      const dev = await readDoc(`devices/${claims.uid}`, token);
      const boothId = text(dev?.boothId);
      const ownerId = text(dev?.ownerId);
      if (!boothId || !ownerId || !(await readDoc(`booths/${boothId}`, token))) return null;
      return { uid: claims.uid, kind: 'device', ownerId, opens: async () => false };
    }
    const me = await readDoc(`users/${claims.uid}`, token);
    if (!me || me.role === 'removed') return null;
    const person = { role: text(me.role), ownerId: text(me.ownerId) };
    const ownerId = person.ownerId ?? claims.uid;
    return {
      uid: claims.uid,
      kind: 'person',
      ownerId,
      opens: async (page) => {
        const hasRole = person.ownerId && person.role && person.role !== 'admin';
        // Fails unless it is certain that the Role has no record: Staff would get its default pages.
        return mayOpen(person, hasRole ? await readDoc(`roles/${roleDocId(ownerId, person.role!)}`, token) : null, page);
      },
    };
  } catch {
    return null;
  }
}
