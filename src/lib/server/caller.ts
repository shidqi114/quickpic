import { verifyIdToken } from './idToken';

export interface Caller {
  uid: string;
  kind: 'device' | 'person';
  /** The Owner whose files this caller may write. */
  ownerId: string;
}

const projectId = () => process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';

async function readDoc(path: string, token: string): Promise<Record<string, { stringValue?: string }> | null> {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const doc = (await res.json()) as { fields?: Record<string, { stringValue?: string }> };
  return doc.fields ?? {};
}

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
      const boothId = dev?.boothId?.stringValue;
      const ownerId = dev?.ownerId?.stringValue;
      if (!boothId || !ownerId || !(await readDoc(`booths/${boothId}`, token))) return null;
      return { uid: claims.uid, kind: 'device', ownerId };
    }
    const me = await readDoc(`users/${claims.uid}`, token);
    if (!me || me.role?.stringValue === 'removed') return null;
    return { uid: claims.uid, kind: 'person', ownerId: me.ownerId?.stringValue || claims.uid };
  } catch {
    return null;
  }
}
