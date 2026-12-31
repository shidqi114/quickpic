/**
 * Checks a Firebase ID token without an admin key: RS256 against Google's published keys,
 * then audience, issuer and times. Pure but for the key fetch, which tests replace.
 */

export interface TokenClaims {
  uid: string;
  /** `anonymous` for a booth, `password` for a person. */
  provider: string;
  emailVerified: boolean;
  /** When this account last signed in. A booth's does so once, at its first start. */
  signedInAt: number;
}

export type JwkSet = { keys: Array<JsonWebKey & { kid?: string }> };
export type KeyFetcher = () => Promise<JwkSet>;

const KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cached: { at: number; set: JwkSet } | null = null;

export const fetchGoogleKeys: KeyFetcher = async () => {
  if (cached && Date.now() - cached.at < 3_600_000) return cached.set;
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error('keys unavailable');
  const set = (await res.json()) as JwkSet;
  cached = { at: Date.now(), set };
  return set;
};

function b64url(s: string): Uint8Array {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s))) as Record<string, unknown>;

/** Which of Google's keys signed it. */
function keyOf(head: string): string | null {
  try {
    const { alg, kid } = json(head);
    return alg === 'RS256' && typeof kid === 'string' ? kid : null;
  } catch {
    return null;
  }
}

/** Null for a token that isn't good. Throws when Google's keys can't be read. */
export async function verifyIdToken(
  token: string,
  projectId: string,
  fetchKeys: KeyFetcher = fetchGoogleKeys,
  now = Date.now(),
): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || !projectId) return null;
  const kid = keyOf(parts[0]);
  if (!kid) return null;
  const jwk = (await fetchKeys()).keys.find((k) => k.kid === kid);
  if (!jwk) return null;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64url(parts[2]) as BufferSource,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!ok) return null;
    const p = json(parts[1]);
    const sec = Math.floor(now / 1000);
    if (p.aud !== projectId || p.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof p.sub !== 'string' || !p.sub || typeof p.exp !== 'number' || typeof p.iat !== 'number') return null;
    if (p.exp <= sec || p.iat > sec + 300) return null;
    const fb = (p.firebase ?? {}) as { sign_in_provider?: string };
    const signedInAt = 1000 * (typeof p.auth_time === 'number' ? p.auth_time : p.iat);
    return { uid: p.sub, provider: fb.sign_in_provider ?? '', emailVerified: p.email_verified === true, signedInAt };
  } catch {
    return null;
  }
}
