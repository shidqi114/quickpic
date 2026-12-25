// Attacks against firestore.rules, run in the Firestore emulator: npm run test:rules
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { emptied } from '../../src/lib/booth/sessionAssets.ts';

let env: RulesTestEnvironment;
const ok = async (p: Promise<unknown>) => void (await assertSucceeds(p));
const no = async (p: Promise<unknown>) => void (await assertFails(p));
const FAR = Date.now() + 10 * 60_000;

const owner = (uid = 'ownerA') => env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: true }).firestore();
const person = (uid: string, verified = true) => env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: verified }).firestore();
const device = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();

async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/ownerA'), { role: 'owner' });
    await setDoc(doc(db, 'users/ownerB'), { role: 'owner' });
    await setDoc(doc(db, 'users/adminA'), { role: 'admin', ownerId: 'ownerA' });
    await setDoc(doc(db, 'users/staffA'), { role: 'staff', ownerId: 'ownerA' });
    await setDoc(doc(db, 'users/gone'), { role: 'removed', ownerId: 'ownerA' });
    await setDoc(doc(db, 'booths/boothA'), { ownerId: 'ownerA', outletId: 'o', name: 'A', createdAt: 1, deviceUid: 'devA' });
    await setDoc(doc(db, 'booths/boothB'), { ownerId: 'ownerB', outletId: 'o', name: 'B', createdAt: 1, deviceUid: 'devB' });
    await setDoc(doc(db, 'booths/fresh'), { ownerId: 'ownerA', outletId: 'o', name: 'F', createdAt: 1 });
    await setDoc(doc(db, 'devices/devA'), { boothId: 'boothA', ownerId: 'ownerA', outletId: 'o', pairCode: '1', pairedAt: 1 });
    await setDoc(doc(db, 'devices/devB'), { boothId: 'boothB', ownerId: 'ownerB', outletId: 'o', pairCode: '2', pairedAt: 1 });
    await setDoc(doc(db, 'pairingCodes/1234567890'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', expiresAt: FAR });
    await setDoc(doc(db, 'pairingCodes/1111111111'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', expiresAt: 1 });
    await setDoc(doc(db, 'staff/ownerA__bob'), { ownerId: 'ownerA', userId: 'bob', pinHash: 'abc' });
    await setDoc(doc(db, 'staffPins/ownerA__bob'), { ownerId: 'ownerA', userId: 'bob', pin: '123456' });
    await setDoc(doc(db, 'vouchers/ownerA_X'), { ownerId: 'ownerA', code: 'X', usageCount: 0 });
    await setDoc(doc(db, 'frames/f1'), { ownerId: 'ownerA' });
    await setDoc(doc(db, 'photo_sessions/s1'), { id: 's1', ownerId: 'ownerA', consent: { granted: false } });
    await setDoc(doc(db, 'photo_sessions/s2'), { id: 's2', ownerId: 'ownerA', eventId: 'e', consent: { granted: true } });
    await setDoc(doc(db, 'invites/new@x.test'), { email: 'new@x.test', ownerId: 'ownerA', role: 'staff' });
    await setDoc(doc(db, 'transactions/t1'), { ownerId: 'ownerA' });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-quickpic',
    firestore: { rules: readFileSync(process.env.RULES_FILE || 'firestore.rules', 'utf8') },
  });
});
after(async () => env.cleanup());
beforeEach(seed);

describe('booth takeover (C1)', () => {
  it('refuses an unsigned writer', () => no(updateDoc(doc(nobody(), 'booths/boothA'), { fields: { pin: '0' } })));
  it('refuses a device that is not bound to the booth', () => no(updateDoc(doc(device('devB'), 'booths/boothA'), { fields: { pin: '0' } })));
  it('lets the bound device report fields and last seen', () => ok(updateDoc(doc(device('devA'), 'booths/boothA'), { fields: {}, lastSeenAt: 5 })));
  it('lets only the bound device report the printer', async () => {
    const health = { printer: 'paper', uploads: 2, at: 5 };
    await ok(updateDoc(doc(device('devA'), 'booths/boothA'), { health }));
    await no(updateDoc(doc(device('devB'), 'booths/boothA'), { health }));
    await no(updateDoc(doc(nobody(), 'booths/boothA'), { health }));
  });
  it('stops the bound device renaming or moving the booth', async () => {
    await no(updateDoc(doc(device('devA'), 'booths/boothA'), { ownerId: 'ownerB' }));
    await no(updateDoc(doc(device('devA'), 'booths/boothA'), { name: 'mine', deviceUid: 'other' }));
  });
  it('refuses reading a booth unsigned', () => no(getDoc(doc(nobody(), 'booths/boothA'))));
  it('refuses another Owner reading the booth', () => no(getDoc(doc(owner('ownerB'), 'booths/boothA'))));
  it('stops an Owner re-binding the booth to their own device', () =>
    no(updateDoc(doc(owner('ownerB'), 'booths/boothA'), { deviceUid: 'ownerB' })));
});

describe('pairing (M3)', () => {
  const bind = async (uid: string, code: string) => {
    const db = device(uid);
    await setDoc(doc(db, `devices/${uid}`), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', pairCode: code, pairedAt: 2 });
    await updateDoc(doc(db, 'booths/fresh'), { deviceUid: uid, pairedAt: 2 });
  };
  it('binds a device with a live code', () => ok(bind('newdev', '1234567890')));
  it('refuses an expired code', () => no(bind('newdev', '1111111111')));
  it('refuses a made-up code', () => no(bind('newdev', '9999999999')));
  it('refuses binding with a person account', () => no(setDoc(doc(person('p1'), 'devices/p1'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', pairCode: '1234567890', pairedAt: 2 })));
  it('refuses a second device once the code is used', async () => {
    await bind('first', '1234567890');
    await ok(deleteDoc(doc(device('first'), 'pairingCodes/1234567890')));
    await no(bind('second', '1234567890'));
  });
  it('refuses listing codes', () => no(getDocs(collection(owner('ownerA'), 'pairingCodes'))));
  it('refuses reading a code unsigned', () => no(getDoc(doc(nobody(), 'pairingCodes/1234567890'))));
  it("refuses deleting someone else's code", async () => {
    await no(deleteDoc(doc(nobody(), 'pairingCodes/1234567890')));
    await no(deleteDoc(doc(device('devB'), 'pairingCodes/1234567890')));
  });
  it('refuses a short code', () =>
    no(setDoc(doc(owner('ownerA'), 'pairingCodes/123456'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', expiresAt: FAR })));
  it('lets the Owner make a 10-digit code', () =>
    ok(setDoc(doc(owner('ownerA'), 'pairingCodes/5555555555'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', expiresAt: FAR })));
});

describe('PINs (C2, H4)', () => {
  it('hides PIN hashes from the public', () => no(getDocs(query(collection(nobody(), 'staff'), where('ownerId', '==', 'ownerA')))));
  it("hides another Owner's PIN hashes from a device", () => no(getDocs(query(collection(device('devB'), 'staff'), where('ownerId', '==', 'ownerA')))));
  it('gives a bound device its Owner\'s PIN hashes', () => ok(getDocs(query(collection(device('devA'), 'staff'), where('ownerId', '==', 'ownerA')))));
  it('hides plain PINs from a device, Staff and a removed User', async () => {
    for (const db of [device('devA'), person('staffA'), person('gone'), nobody()]) await no(getDoc(doc(db, 'staffPins/ownerA__bob')));
  });
  it('shows plain PINs to the Owner and admins', async () => {
    await ok(getDoc(doc(owner('ownerA'), 'staffPins/ownerA__bob')));
    await ok(getDoc(doc(person('adminA'), 'staffPins/ownerA__bob')));
  });
  it('cuts a removed User off', async () => {
    await no(getDoc(doc(person('gone'), 'frames/f1')));
    await no(getDocs(query(collection(person('gone'), 'users'), where('ownerId', '==', 'ownerA'))));
  });
  it('keeps Staff to their pages', async () => {
    await no(getDocs(query(collection(person('staffA'), 'vouchers'), where('ownerId', '==', 'ownerA'))));
    await no(setDoc(doc(person('staffA'), 'roles/ownerA__staff'), { ownerId: 'ownerA', pages: ['users'] }));
  });
});

describe('vouchers (H1)', () => {
  const list = (db: ReturnType<typeof nobody>) => getDocs(query(collection(db, 'vouchers'), where('ownerId', '==', 'ownerA')));
  it('refuses listing unsigned', () => no(list(nobody())));
  it('refuses listing to another Owner and their device', async () => {
    await no(list(owner('ownerB')));
    await no(list(device('devB')));
  });
  it('lets the booth list and add one use', async () => {
    await ok(list(device('devA')));
    await ok(updateDoc(doc(device('devA'), 'vouchers/ownerA_X'), { usageCount: 1 }));
  });
  it('refuses resetting or jumping the count, or a free-for-all rewrite', async () => {
    await no(updateDoc(doc(device('devA'), 'vouchers/ownerA_X'), { usageCount: 5 }));
    await no(updateDoc(doc(device('devA'), 'vouchers/ownerA_X'), { usageCount: 1, discount: 100 }));
    await no(updateDoc(doc(nobody(), 'vouchers/ownerA_X'), { usageCount: 1 }));
  });
});

describe('sessions across Owners (H2, M5)', () => {
  it("refuses listing another Owner's sessions", async () => {
    await no(getDocs(query(collection(owner('ownerB'), 'photo_sessions'), where('ownerId', '==', 'ownerA'))));
    await no(getDocs(collection(nobody(), 'photo_sessions')));
  });
  it('lists the Owner\'s own sessions', () => ok(getDocs(query(collection(owner('ownerA'), 'photo_sessions'), where('ownerId', '==', 'ownerA')))));
  it('lets anyone list the photos guests agreed to share', () =>
    ok(getDocs(query(collection(nobody(), 'photo_sessions'), where('ownerId', '==', 'ownerA'), where('eventId', '==', 'e'), where('consent.granted', '==', true)))));
  it('opens a strip by its id', () => ok(getDoc(doc(nobody(), 'photo_sessions/s1'))));
  it('refuses unsigned writes and overwrites', async () => {
    await no(setDoc(doc(nobody(), 'photo_sessions/s1'), { id: 's1', ownerId: 'ownerA' }));
    await no(deleteDoc(doc(owner('ownerB'), 'photo_sessions/s1')));
  });
  it('lets a bound booth save for its own Owner only', async () => {
    await ok(setDoc(doc(device('devA'), 'photo_sessions/s3'), { id: 's3', ownerId: 'ownerA' }));
    await no(setDoc(doc(device('devA'), 'photo_sessions/s4'), { id: 's4', ownerId: 'ownerB' }));
    await no(setDoc(doc(device('devA'), 'photo_sessions/s1'), { id: 's1', ownerId: 'ownerB' }));
  });
});

describe("deleting a guest's photos", () => {
  const full = {
    id: 's5', ownerId: 'ownerA', boothId: 'boothA', eventId: 'e', createdAt: 5, expiresAt: 9, prints: 2,
    compositeUrl: 'https://x.test/strip.jpg', rawPhotos: ['https://x.test/1.jpg'], consent: { granted: true, customerHandle: '@guest' },
  };
  const left = emptied(full, 7);
  const at = (db: ReturnType<typeof nobody>) => doc(db, 'photo_sessions/s5');
  const role = (id: string, data: object) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `roles/ownerA__${id}`), { ownerId: 'ownerA', roleId: id, ...data }));
  beforeEach(() =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'photo_sessions/s5'), full);
      await setDoc(doc(ctx.firestore(), 'users/customA'), { role: 'r_abc', ownerId: 'ownerA' });
    })
  );

  it('lets everyone who opens the Gallery do it, also twice', async () => {
    for (const db of [owner('ownerA'), person('adminA'), person('staffA')]) await ok(setDoc(at(db), { ...left, deletedAt: Date.now() }));
    await role('r_abc', { pages: ['gallery'] });
    await ok(setDoc(at(person('customA')), left));
  });
  it('refuses everyone else', async () => {
    await role('staff', { pages: ['bypass'] });
    await role('r_abc', { pages: ['income'] });
    for (const db of [person('staffA'), person('customA'), person('gone'), owner('ownerB'), device('devA'), device('devB'), nobody()]) await no(setDoc(at(db), left));
  });
  it('keeps what counts and lets nothing else in', async () => {
    const db = owner('ownerA');
    for (const change of [{ prints: 0 }, { createdAt: 1 }, { boothId: 'boothB' }, { expiresAt: 99 }, { ownerId: 'ownerB' }, { deletedAt: 'now' }, { compositeUrl: full.compositeUrl }, { consent: full.consent }, { note: 'x' }]) {
      await no(setDoc(at(db), { ...left, ...change }));
    }
    const { deletedAt: _, ...unmarked } = left;
    await no(setDoc(at(db), unmarked));
    await no(updateDoc(at(db), { compositeUrl: 'https://evil.test/x.jpg' }));
    await no(updateDoc(at(db), { deletedAt: 7 }));
  });
  it('keeps a booth from bringing the photos back', async () => {
    await ok(setDoc(at(device('devA')), { ...full, prints: 3 }));
    await ok(setDoc(at(owner('ownerA')), { ...left, prints: 3 }));
    await no(setDoc(at(device('devA')), { ...full, prints: 3 }));
    await no(updateDoc(at(device('devA')), { compositeUrl: full.compositeUrl }));
    await no(deleteDoc(at(device('devA'))));
  });
  it('takes them off the public list and tells the guest', async () => {
    const shared = () => getDocs(query(collection(nobody(), 'photo_sessions'), where('ownerId', '==', 'ownerA'), where('eventId', '==', 'e'), where('consent.granted', '==', true)));
    assert.equal((await shared()).docs.some((d) => d.id === 's5'), true);
    await setDoc(at(owner('ownerA')), left);
    assert.equal((await shared()).docs.some((d) => d.id === 's5'), false);
    assert.deepEqual((await getDoc(at(nobody()))).data(), left);
  });
  it('stops at the edge of the team: another Owner can neither empty nor delete it', async () => {
    await no(setDoc(at(owner('ownerB')), { ...left, ownerId: 'ownerB' }));
    await no(deleteDoc(at(owner('ownerB'))));
  });
});

describe('invites (H3, M6)', () => {
  const join = (db: ReturnType<typeof nobody>, uid: string) => setDoc(doc(db, `users/${uid}`), { role: 'staff', ownerId: 'ownerA' });
  // The dashboard relies on this: it asks everyone to verify before it looks for an invite.
  it('shows an invite to its own email once verified, and to nobody else', async () => {
    const as = (email: string, email_verified: boolean) => getDoc(doc(env.authenticatedContext('n1', { email, email_verified }).firestore(), 'invites/new@x.test'));
    await no(as('new@x.test', false));
    await ok(as('new@x.test', true));
    await no(as('other@x.test', true));
  });
  it('tells a verified email that it has no invite', () =>
    ok(getDoc(doc(env.authenticatedContext('n2', { email: 'n2@x.test', email_verified: true }).firestore(), 'invites/n2@x.test'))));
  it('refuses joining with an unverified email', () =>
    no(join(env.authenticatedContext('n1', { email: 'new@x.test', email_verified: false }).firestore(), 'n1')));
  it('lets a verified email join', () =>
    ok(join(env.authenticatedContext('n1', { email: 'new@x.test', email_verified: true }).firestore(), 'n1')));
  it('refuses claiming a role the invite does not give', () =>
    no(setDoc(doc(env.authenticatedContext('n1', { email: 'new@x.test', email_verified: true }).firestore(), 'users/n1'), { role: 'admin', ownerId: 'ownerA' })));
  it('refuses another Owner overwriting the invite', () =>
    no(setDoc(doc(owner('ownerB'), 'invites/new@x.test'), { email: 'new@x.test', ownerId: 'ownerB', role: 'admin' })));
  it('refuses a User promoting themselves', () => no(updateDoc(doc(person('staffA'), 'users/staffA'), { role: 'admin' })));
});

describe('forged records (H5)', () => {
  it('refuses unsigned transactions and Bypass entries', async () => {
    await no(setDoc(doc(nobody(), 'transactions/x'), { ownerId: 'ownerA' }));
    await no(setDoc(doc(nobody(), 'bypassLog/x'), { ownerId: 'ownerA' }));
  });
  it('refuses a booth writing for another Owner', async () => {
    await no(setDoc(doc(device('devA'), 'transactions/x'), { ownerId: 'ownerB' }));
    await no(setDoc(doc(device('devA'), 'bypassLog/x'), { ownerId: 'ownerB' }));
  });
  it('lets a bound booth log its own', async () => {
    await ok(setDoc(doc(device('devA'), 'transactions/x'), { ownerId: 'ownerA' }));
    await ok(setDoc(doc(device('devA'), 'bypassLog/x'), { ownerId: 'ownerA' }));
  });
  it('hides them from a booth and other Owners', async () => {
    await no(getDoc(doc(device('devA'), 'transactions/t1')));
    await no(getDoc(doc(owner('ownerB'), 'transactions/t1')));
  });
});

describe('prices', () => {
  const main = 'users/ownerA/outlets/main';
  it('lets the Owner and admins set the general price', async () => {
    await ok(setDoc(doc(owner('ownerA'), main), { prices: { price: 1 } }, { merge: true }));
    await ok(setDoc(doc(person('adminA'), main), { prices: { price: 2 } }, { merge: true }));
    await ok(getDoc(doc(person('staffA'), main)));
  });
  it('refuses Staff, another Owner and a booth', async () => {
    for (const db of [person('staffA'), owner('ownerB'), device('devA'), nobody()]) await no(setDoc(doc(db, main), { prices: { price: 1 } }, { merge: true }));
    await no(getDoc(doc(owner('ownerB'), main)));
  });
  it('takes the price of a session once', async () => {
    const price = doc(device('devA'), 'transactions/tx_s1_price');
    await ok(setDoc(price, { ownerId: 'ownerA', amount: 50000 }));
    await no(setDoc(price, { ownerId: 'ownerA', amount: 1000 }));
  });
});

describe('correcting a typed price', () => {
  const typed = { ownerId: 'ownerA', method: 'cash', amount: 350000, extraAmount: 0, sessions: 1, staffId: 'bob' };
  const right = (by: string, change = {}) => ({ amount: 35000, extraAmount: 0, corrected: { from: 350000, by: `${by}@x.test`, at: 1 }, ...change });
  const save = (db: ReturnType<typeof owner>, change: object, id = 'cash') => setDoc(doc(db, `transactions/${id}`), change, { merge: true });
  beforeEach(() =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'transactions/cash'), typed);
      await setDoc(doc(ctx.firestore(), 'transactions/reprint'), { ...typed, sessions: 0, extraAmount: 350000 });
      await setDoc(doc(ctx.firestore(), 'transactions/qris'), { ...typed, method: 'qris' });
    })
  );

  it('lets the Owner and admins do it, more than once', async () => {
    await ok(save(owner('ownerA'), right('ownerA')));
    await ok(save(person('adminA'), right('adminA', { amount: 40000 })));
    await ok(save(owner('ownerA'), right('ownerA', { extraAmount: 35000 }), 'reprint'));
  });
  it('refuses everyone else', async () => {
    for (const [db, by] of [[person('staffA'), 'staffA'], [owner('ownerB'), 'ownerB'], [device('devA'), 'devA'], [nobody(), '']] as const) await no(save(db, right(by)));
  });
  it('keeps what was typed and who changed it', async () => {
    const db = owner('ownerA');
    await no(save(db, right('ownerA', { corrected: { from: 35000, by: 'ownerA@x.test', at: 1 } })));
    await no(save(db, right('adminA')));
    await no(save(db, { amount: 35000 }));
    await ok(save(db, right('ownerA')));
    await no(save(db, right('ownerA', { amount: 1, corrected: { from: 35000, by: 'ownerA@x.test', at: 2 } })));
  });
  it('refuses other sales, other fields and impossible amounts', async () => {
    const db = owner('ownerA');
    await no(save(db, right('ownerA'), 'qris'));
    await no(save(db, right('ownerA', { staffId: 'eve' })));
    for (const amount of [-1, 10_000_001, 1.5, '35000']) await no(save(db, right('ownerA', { amount })));
    await no(save(db, right('ownerA', { extraAmount: 1 })));
    await no(deleteDoc(doc(db, 'transactions/cash')));
  });
});

describe('old collections (M1, M4)', () => {
  it('refuses legacy outlets, events and telemetry', async () => {
    await no(setDoc(doc(owner('ownerA'), 'outlets/x'), { a: 1 }));
    await no(getDoc(doc(nobody(), 'outlets/x')));
    await no(setDoc(doc(nobody(), 'events/x'), { a: 1 }));
    await no(setDoc(doc(nobody(), 'telemetry/boothA'), { a: 1 }));
  });
});
