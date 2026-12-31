import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { verifyIdToken, type JwkSet } from '../src/lib/server/idToken.ts';

const PID = 'quickpic-test';
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
let keys: JwkSet;
let priv: CryptoKey;
let otherPriv: CryptoKey;

async function sign(payload: Record<string, unknown>, opts: { kid?: string; alg?: string; key?: CryptoKey } = {}) {
  const head = enc({ alg: opts.alg ?? 'RS256', kid: opts.kid ?? 'k1', typ: 'JWT' });
  const body = enc(payload);
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', opts.key ?? priv, new TextEncoder().encode(`${head}.${body}`))).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const NOW = 1_800_000_000_000;
const good = () => ({
  aud: PID, iss: `https://securetoken.google.com/${PID}`, sub: 'u1',
  iat: NOW / 1000 - 10, exp: NOW / 1000 + 3000, firebase: { sign_in_provider: 'anonymous' },
});
const check = (t: string) => verifyIdToken(t, PID, async () => keys, NOW);

before(async () => {
  const gen = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const a = await gen();
  const b = await gen();
  priv = a.privateKey;
  otherPriv = b.privateKey;
  keys = { keys: [{ ...(await crypto.subtle.exportKey('jwk', a.publicKey)), kid: 'k1' }] };
});

describe('Firebase ID token check', () => {
  it('accepts a good token', async () => {
    assert.deepEqual(await check(await sign(good())), { uid: 'u1', provider: 'anonymous', emailVerified: false, signedInAt: NOW - 10_000 });
  });
  it('says since when a device is signed in, also after its token was renewed', async () => {
    assert.equal((await check(await sign({ ...good(), auth_time: NOW / 1000 - 86_400 })))?.signedInAt, NOW - 86_400_000);
  });
  it('refuses a token signed by another key', async () => assert.equal(await check(await sign(good(), { key: otherPriv })), null));
  it('refuses an unsigned or HS256-labelled token', async () => {
    assert.equal(await check(`${enc({ alg: 'none', kid: 'k1' })}.${enc(good())}.`), null);
    assert.equal(await check(await sign(good(), { alg: 'HS256' })), null);
  });
  it('refuses a changed payload', async () => {
    const t = (await sign(good())).split('.');
    assert.equal(await check(`${t[0]}.${enc({ ...good(), sub: 'admin' })}.${t[2]}`), null);
  });
  it('refuses wrong project, issuer, expired, future, or unknown key', async () => {
    assert.equal(await check(await sign({ ...good(), aud: 'other' })), null);
    assert.equal(await check(await sign({ ...good(), iss: 'https://evil.example' })), null);
    assert.equal(await check(await sign({ ...good(), exp: NOW / 1000 - 1 })), null);
    assert.equal(await check(await sign({ ...good(), iat: NOW / 1000 + 9999 })), null);
    assert.equal(await check(await sign(good(), { kid: 'nope' })), null);
    assert.equal(await check(await sign({ ...good(), sub: '' })), null);
  });
  it('refuses garbage', async () => {
    assert.equal(await check('x.y'), null);
    assert.equal(await check(''), null);
  });
});
