// Attacks against firestore.rules, run in the Firestore emulator: npm run test:rules
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { emptied } from '../../src/lib/booth/sessionAssets.ts';

let env: RulesTestEnvironment;
const ok = async (p: Promise<unknown>) => void (await assertSucceeds(p));
const no = async (p: Promise<unknown>) => void (await assertFails(p));
const FAR = Date.now() + 10 * 60_000;

const owner = (uid = 'ownerA') => env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: true }).firestore();
const person = (uid: string, verified = true) => env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: verified }).firestore();
const device = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();
/** A dashboard account of ownerA whose Role opens only these pages. */
const only = async (...pages: string[]) => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users/customA'), { role: 'r_abc', ownerId: 'ownerA' });
    await setDoc(doc(ctx.firestore(), 'roles/ownerA__r_abc'), { ownerId: 'ownerA', roleId: 'r_abc', name: 'x', pages, createdAt: 1 });
  });
  return person('customA');
};
const ownedBy = (db: ReturnType<typeof nobody>, col: string, ownerId = 'ownerA') => getDocs(query(collection(db, col), where('ownerId', '==', ownerId)));

const hash = 'a'.repeat(64);
const pin = { ownerId: 'ownerA', userId: 'bob', pinHash: hash, canBypass: true, createdAt: 1 };
const voucher = { ownerId: 'ownerA', code: 'X', type: 'free', value: 100, description: '', validUntil: '', isActive: true, usageCount: 0 };
const sale = { boothId: 'boothA', ownerId: 'ownerA', outletId: 'o', sessionId: 's1', at: 5, method: 'qris', amount: 35000, discount: 0, sessions: 1, prints: 2, extraPrints: 0, extraAmount: 0 };
const bypass = { boothId: 'boothA', ownerId: 'ownerA', outletId: 'o', kind: 'payment', amount: 35000, at: 5 };
const picture = 'https://res.cloudinary.com/x/strip.jpg';
const session = (id: string, change = {}) => ({ id, ownerId: 'ownerA', boothId: 'boothA', createdAt: 5, expiresAt: 9, compositeUrl: picture, rawPhotos: [picture], livePhotos: [], consent: { granted: false }, ...change });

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
    await setDoc(doc(db, 'staff/ownerA__bob'), pin);
    await setDoc(doc(db, 'staffPins/ownerA__bob'), { ownerId: 'ownerA', userId: 'bob', pin: '123456' });
    await setDoc(doc(db, 'vouchers/ownerA_X'), voucher);
    await setDoc(doc(db, 'sharing/ownerA'), { ownerId: 'ownerA' });
    await setDoc(doc(db, 'bioPages/page-a'), { ownerId: 'ownerA', slug: 'page-a', title: 'A', links: [] });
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

describe('pairing with a phone', () => {
  const ID = 'abcdefghijkmnpqrst23';
  const path = `pairingRequests/${ID}`;
  const asked = { deviceUid: 'new', number: '0427', expiresAt: FAR };
  const put = (change = {}) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), { ...asked, ...change }));

  it('lets a photobox without an Owner ask, and look at its own request', async () => {
    await ok(setDoc(doc(device('new'), path), asked));
    await ok(getDoc(doc(device('new'), path)));
    await no(getDoc(doc(device('other'), path)));
  });
  it('refuses a request in somebody else’s name, without an end, or with more in it', async () => {
    await no(setDoc(doc(device('other'), path), asked));
    await no(setDoc(doc(owner(), path), { ...asked, deviceUid: 'ownerA' }));
    await no(setDoc(doc(nobody(), path), asked));
    await no(setDoc(doc(device('new'), path), { ...asked, expiresAt: FAR + 2 * 3_600_000 }));
    await no(setDoc(doc(device('new'), path), { ...asked, number: 'call me' }));
    await no(setDoc(doc(device('new'), path), { ...asked, code: '1234567890' }));
    await no(setDoc(doc(device('new'), 'pairingRequests/short'), asked));
  });

  it('lets whoever may pair photoboxes answer it, once, with a code of their own', async () => {
    await put();
    await ok(getDoc(doc(owner(), path)));
    // No such code, or one of another Owner.
    await no(updateDoc(doc(owner(), path), { code: '9999999999' }));
    await no(updateDoc(doc(owner('ownerB'), path), { code: '1234567890' }));
    await no(updateDoc(doc(owner(), path), { code: '1234567890', deviceUid: 'other' }));
    await ok(updateDoc(doc(owner(), path), { code: '1234567890' }));
    // From here on it is only for the photobox.
    await no(updateDoc(doc(owner(), path), { code: '1111111111' }));
    await no(getDoc(doc(owner(), path)));
    await ok(getDoc(doc(device('new'), path)));
  });
  it('lets a Role with the Photobox page answer, and no other', async () => {
    await put();
    await no(updateDoc(doc(await only('gallery'), path), { code: '1234567890' }));
    await ok(updateDoc(doc(await only('photobox'), path), { code: '1234567890' }));
  });
  it('refuses an answer after its time, or from a photobox', async () => {
    await put();
    await no(updateDoc(doc(device('new'), path), { code: '1234567890' }));
    await no(updateDoc(doc(device('devA'), path), { code: '1234567890' }));
    await put({ expiresAt: 1 });
    await no(updateDoc(doc(owner(), path), { code: '1234567890' }));
    await no(getDoc(doc(owner(), path)));
  });

  it('refuses to list them, and only its photobox takes one away', async () => {
    await put();
    await no(getDocs(collection(owner(), 'pairingRequests')));
    await no(getDocs(collection(device('new'), 'pairingRequests')));
    await no(deleteDoc(doc(owner(), path)));
    await no(deleteDoc(doc(device('other'), path)));
    await ok(deleteDoc(doc(device('new'), path)));
  });
});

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
  it('lets the team ask for a repair, and only the bound device answer', async () => {
    const help = { id: 'h', wants: 'fix', at: 5 };
    const checkup = { helpId: 'h', state: 'done', at: 6, checks: [{ id: 'printer', status: 'ok' }], fixed: ['printer'], tried: ['resumePrinter'] };
    const at = (db: ReturnType<typeof nobody>, change: object) => setDoc(doc(db, 'booths/boothA'), change, { merge: true });
    await ok(at(owner('ownerA'), { help }));
    await ok(at(await only('photobox'), { help }));
    const other = { help: { ...help, id: 'other' }, checkup: { ...checkup, state: 'busy' } };
    for (const db of [await only('gallery'), owner('ownerB'), device('devA'), device('devB'), nobody()]) await no(at(db, { help: other.help }));
    await no(at(owner('ownerA'), { help: 'fix' }));
    await ok(at(device('devA'), { checkup }));
    // Everything a booth may tell at once stays below what the rules engine is willing to work out.
    await ok(at(device('devA'), { checkup, fields: { price: { v: 1, at: 1 } }, lastSeenAt: 7, camera: { at: 1 }, health: { printer: 'ready' } }));
    for (const db of [device('devB'), owner('ownerA'), nobody()]) await no(at(db, { checkup: other.checkup }));
    await no(at(device('devA'), { checkup: 'fine' }));
  });
  it('stops the bound device renaming or moving the booth', async () => {
    await no(updateDoc(doc(device('devA'), 'booths/boothA'), { ownerId: 'ownerB' }));
    await no(updateDoc(doc(device('devA'), 'booths/boothA'), { name: 'mine', deviceUid: 'other' }));
  });
  it('refuses reading a booth unsigned', () => no(getDoc(doc(nobody(), 'booths/boothA'))));
  it('refuses another Owner reading the booth', () => no(getDoc(doc(owner('ownerB'), 'booths/boothA'))));
  it('stops an Owner re-binding the booth to their own device', () =>
    no(updateDoc(doc(owner('ownerB'), 'booths/boothA'), { deviceUid: 'ownerB' })));
  it('lets people cut the device off, but not choose one', async () => {
    await no(updateDoc(doc(owner('ownerA'), 'booths/boothA'), { deviceUid: 'devB' }));
    await ok(updateDoc(doc(owner('ownerA'), 'booths/boothA'), { deviceUid: '', unpairedAt: 5 }));
  });
  it('refuses settings, a camera or a time of the wrong kind', async () => {
    for (const change of [{ fields: 'x' }, { camera: 1 }, { health: [] }, { lastSeenAt: 'now' }]) await no(updateDoc(doc(device('devA'), 'booths/boothA'), change));
    await no(updateDoc(doc(owner('ownerA'), 'booths/boothA'), { location: 5 }));
    await no(updateDoc(doc(owner('ownerA'), 'booths/boothA'), { name: { a: 1 } }));
  });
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
  it("refuses a code for another Owner's photobox, and a device that comes with one", async () => {
    const code = { boothId: 'fresh', ownerId: 'ownerB', outletId: 'o', expiresAt: FAR };
    await no(setDoc(doc(owner('ownerB'), 'pairingCodes/7777777777'), code));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'pairingCodes/7777777777'), code));
    await no(setDoc(doc(device('newdev'), 'devices/newdev'), { boothId: 'fresh', ownerId: 'ownerB', outletId: 'o', pairCode: '7777777777', pairedAt: 2 }));
  });
  it('refuses a code that changes or stays for days', async () => {
    await no(updateDoc(doc(owner('ownerA'), 'pairingCodes/1234567890'), { boothId: 'boothA' }));
    await no(setDoc(doc(owner('ownerA'), 'pairingCodes/7777777777'), { boothId: 'fresh', ownerId: 'ownerA', outletId: 'o', expiresAt: FAR + 2 * 3_600_000 }));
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
  // Six digits are guessed from their hash in a second.
  it('hides PIN hashes from every Role but Admin', async () => {
    await no(ownedBy(await only('users'), 'staff'));
    await ok(ownedBy(person('adminA'), 'staff'));
  });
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
  const list = (db: ReturnType<typeof nobody>) => ownedBy(db, 'vouchers');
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
  it('counts sessions for those who may open the Gallery only', async () => {
    const count = (db: ReturnType<typeof nobody>) => getCountFromServer(query(collection(db, 'photo_sessions'), where('ownerId', '==', 'ownerA')));
    await ok(count(owner('ownerA')));
    await ok(count(await only('gallery')));
    await no(count(await only('income')));
    await no(count(owner('ownerB')));
    await no(count(nobody()));
  });
  it('lets anyone list the photos guests agreed to share', () =>
    ok(getDocs(query(collection(nobody(), 'photo_sessions'), where('ownerId', '==', 'ownerA'), where('eventId', '==', 'e'), where('consent.granted', '==', true)))));
  it('refuses the shared photos of all Owners at once', () => no(getDocs(query(collection(nobody(), 'photo_sessions'), where('consent.granted', '==', true)))));
  it('lists sessions for Roles with the Gallery or the Dashboard page only', async () => {
    await no(ownedBy(await only('income', 'vouchers'), 'photo_sessions'));
    await ok(ownedBy(await only('gallery'), 'photo_sessions'));
    await ok(ownedBy(await only('home'), 'photo_sessions'));
  });
  it('opens a strip by its id', () => ok(getDoc(doc(nobody(), 'photo_sessions/s1'))));
  it('refuses unsigned writes and overwrites', async () => {
    await no(setDoc(doc(nobody(), 'photo_sessions/s1'), { id: 's1', ownerId: 'ownerA' }));
    await no(deleteDoc(doc(owner('ownerB'), 'photo_sessions/s1')));
  });
  it('lets a bound booth save for its own Owner only', async () => {
    await ok(setDoc(doc(device('devA'), 'photo_sessions/s3'), session('s3')));
    await no(setDoc(doc(device('devA'), 'photo_sessions/s4'), session('s4', { ownerId: 'ownerB' })));
    await no(setDoc(doc(device('devA'), 'photo_sessions/s1'), session('s1', { ownerId: 'ownerB' })));
  });
  it('takes only pictures from Cloudinary, and records of the right kind', async () => {
    const save = (change: object) => setDoc(doc(device('devA'), 'photo_sessions/s3'), session('s3', change));
    for (const compositeUrl of ['javascript:alert(1)', 'https://res.cloudinary.com.evil.test/x.jpg', 'http://res.cloudinary.com/x.jpg', 'https://res.cloudinary.com/x\njavascript:alert(1)', 5]) await no(save({ compositeUrl }));
    for (const change of [{ rawPhotos: 'x' }, { livePhotos: 'x' }, { createdAt: 'x' }, { expiresAt: 'x' }, { consent: 'yes' }, { id: 's9' }, { deletedAt: 5 }]) await no(save(change));
    await ok(save({ compositeUrl: '', rawPhotos: ['', picture] }));
  });
  it('keeps the record of a session for good', async () => {
    for (const db of [owner('ownerA'), person('staffA'), device('devA')]) await no(deleteDoc(doc(db, 'photo_sessions/s1')));
  });
});

describe("deleting a guest's photos", () => {
  const full = {
    id: 's5', ownerId: 'ownerA', boothId: 'boothA', eventId: 'e', createdAt: 5, expiresAt: 9, prints: 2,
    compositeUrl: picture, rawPhotos: [picture], consent: { granted: true, customerHandle: '@guest' },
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

describe('failed prints that guests collect', () => {
  const HOUR = 3_600_000;
  const owed = (change = {}) => ({ ownerId: 'ownerA', boothId: 'boothA', code: '12345678', prints: 2, anywhere: true, open: true, at: 5, until: Date.now() + HOUR, ...change });
  const at = (db: ReturnType<typeof nobody>) => doc(db, 'pickups/s1');
  const stored = (change = {}) => env.withSecurityRulesDisabled(async (ctx) => setDoc(at(ctx.firestore()), owed(change)));
  /** A second photobox of ownerA. */
  const second = async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'booths/boothA2'), { ownerId: 'ownerA', outletId: 'o', name: 'A2', createdAt: 1, deviceUid: 'devA2' });
      await setDoc(doc(ctx.firestore(), 'devices/devA2'), { boothId: 'boothA2', ownerId: 'ownerA', outletId: 'o', pairCode: '3', pairedAt: 1 });
    });
    return device('devA2');
  };

  it('come from a booth that speaks for itself', async () => {
    for (const bad of [{ boothId: 'boothB' }, { ownerId: 'ownerB' }, { code: '1234' }, { prints: 0 }, { prints: 101 }, { open: 'yes' }, { until: 'x' }, { note: 'x' }]) {
      await no(setDoc(at(device('devA')), owed(bad)));
    }
    for (const db of [nobody(), owner(), device('devB')]) await no(setDoc(at(db), owed()));
    await ok(setDoc(at(device('devA')), owed()));
  });

  it('are printed once: the second booth to ask is refused', async () => {
    await stored();
    const other = await second();
    await ok(updateDoc(at(other), { open: false, boothId: 'boothA2', at: 6 }));
    await no(updateDoc(at(device('devA')), { open: false, boothId: 'boothA', at: 7 }));
    await no(setDoc(at(device('devA')), owed()));
  });

  it('can be given back, by the booth that took them only', async () => {
    await stored({ open: false, boothId: 'boothA2' });
    const other = await second();
    await no(updateDoc(at(device('devA')), { open: true, boothId: 'boothA' }));
    await no(updateDoc(at(other), { open: true, ownerId: 'ownerB' }));
    await ok(updateDoc(at(other), { open: true }));
  });

  it("are not for another Owner's booths", async () => {
    await stored();
    await no(updateDoc(at(device('devB')), { open: false, boothId: 'boothB' }));
    await no(ownedBy(device('devB'), 'pickups'));
    await ok(ownedBy(device('devA'), 'pickups'));
    await ok(getDocs(query(collection(device('devA'), 'pickups'), where('ownerId', '==', 'ownerA'), where('code', '==', '12345678'))));
  });

  it("are shown on the guest's page, but codes can't be tried out from there", async () => {
    await stored();
    await ok(getDoc(at(nobody())));
    await ok(getDoc(doc(nobody(), 'pickups/none')));
    await no(getDocs(query(collection(nobody(), 'pickups'), where('ownerId', '==', 'ownerA'), where('code', '==', '12345678'))));
  });

  it('are deleted once they are too old', async () => {
    await stored();
    await no(deleteDoc(at(device('devA'))));
    await stored({ until: Date.now() - HOUR });
    for (const db of [nobody(), device('devB')]) await no(deleteDoc(at(db)));
    await ok(deleteDoc(at(device('devA'))));
  });
});

describe('invites (H3, M6)', () => {
  const as = (email: string, email_verified = true, uid = 'n1') => env.authenticatedContext(uid, { email, email_verified }).firestore();
  const profile = (email: string, uid = 'n1') => ({ uid, email, displayName: 'n', createdAt: 1 });
  const invite = (ownerId: string, email: string, change = {}) => ({ email, ownerId, role: 'staff', createdAt: 1, by: `${ownerId}@x.test`, ...change });
  const invitesTo = (db: ReturnType<typeof nobody>, email: string) => getDocs(query(collection(db, 'invites'), where('email', '==', email)));
  const send = (ownerId: string, email: string, change = {}) => setDoc(doc(owner(ownerId), `invites/${ownerId}__${email}`), invite(ownerId, email, change));

  it('shows an invite to its own email once verified, and to nobody else', async () => {
    await ok(send('ownerA', 'fresh@x.test'));
    await no(invitesTo(as('fresh@x.test', false), 'fresh@x.test'));
    await no(invitesTo(as('other@x.test'), 'fresh@x.test'));
    await ok(invitesTo(as('fresh@x.test'), 'fresh@x.test'));
  });
  it('lets two Owners invite the same email, and neither act for the other', async () => {
    await ok(send('ownerA', 'fresh@x.test'));
    await ok(send('ownerB', 'fresh@x.test'));
    assert.equal((await invitesTo(as('fresh@x.test'), 'fresh@x.test')).size, 2);
    await no(setDoc(doc(owner('ownerB'), 'invites/ownerA__fresh@x.test'), invite('ownerB', 'fresh@x.test')));
    await no(setDoc(doc(owner('ownerB'), 'invites/ownerB__fresh@x.test'), invite('ownerA', 'fresh@x.test')));
    await no(deleteDoc(doc(owner('ownerB'), 'invites/ownerA__fresh@x.test')));
  });
  it('names who sends it', async () => {
    await no(send('ownerB', 'fresh@x.test', { by: 'ownerA@x.test' }));
    await no(send('ownerB', 'fresh@x.test', { role: 'owner' }));
    await no(setDoc(doc(person('staffA'), 'invites/ownerA__fresh@x.test'), invite('ownerA', 'fresh@x.test', { by: 'staffA@x.test' })));
  });
  it('lets a verified email join, with the Role it was given', async () => {
    await send('ownerA', 'fresh@x.test');
    const join = (db: ReturnType<typeof nobody>, change = {}) => setDoc(doc(db, 'users/n1'), { ...profile('fresh@x.test'), ownerId: 'ownerA', role: 'staff', ...change });
    await no(join(as('fresh@x.test', false)));
    await no(join(as('fresh@x.test'), { role: 'admin' }));
    await no(join(as('fresh@x.test'), { ownerId: 'ownerB' }));
    await ok(join(as('fresh@x.test')));
    await ok(deleteDoc(doc(as('fresh@x.test'), 'invites/ownerA__fresh@x.test')));
  });
  it('lets an account of its own and a removed User join later', async () => {
    await send('ownerA', 'fresh@x.test');
    await send('ownerB', 'gone@x.test');
    const mine = doc(as('fresh@x.test'), 'users/n1');
    await ok(setDoc(mine, { ...profile('fresh@x.test'), role: 'owner' }));
    await no(updateDoc(mine, { ownerId: 'ownerA', role: 'admin' }));
    await ok(updateDoc(mine, { ownerId: 'ownerA', role: 'staff' }));
    const removed = doc(as('gone@x.test', true, 'gone'), 'users/gone');
    await no(setDoc(removed, { ...profile('gone@x.test', 'gone'), role: 'staff', ownerId: 'ownerA' }));
    await ok(setDoc(removed, { ...profile('gone@x.test', 'gone'), role: 'staff', ownerId: 'ownerB' }));
  });
  it('still takes an invite that is filed under the email alone', async () => {
    const db = as('new@x.test');
    await ok(getDoc(doc(db, 'invites/new@x.test')));
    await no(getDoc(doc(as('new@x.test', false), 'invites/new@x.test')));
    await no(getDoc(doc(as('other@x.test'), 'invites/new@x.test')));
    await no(deleteDoc(doc(as('new@x.test', false), 'invites/new@x.test')));
    await ok(setDoc(doc(db, 'users/n1'), { ...profile('new@x.test'), role: 'staff', ownerId: 'ownerA' }));
    await ok(deleteDoc(doc(db, 'invites/new@x.test')));
  });
  it('tells a verified email that it has no invite', () => ok(getDoc(doc(as('n2@x.test'), 'invites/n2@x.test'))));
  it('refuses a User promoting or renaming themselves', async () => {
    await no(updateDoc(doc(person('staffA'), 'users/staffA'), { role: 'admin' }));
    await no(updateDoc(doc(person('staffA'), 'users/staffA'), { email: 'ownerA@x.test' }));
    await no(updateDoc(doc(person('staffA'), 'users/staffA'), { userId: 'owner' }));
  });
  it('starts a new account only with a verified email and its own details', async () => {
    const start = (db: ReturnType<typeof nobody>, change = {}) => setDoc(doc(db, 'users/n1'), { ...profile('fresh@x.test'), role: 'owner', ...change });
    await no(start(as('fresh@x.test', false)));
    for (const change of [{ email: 'ownerA@x.test' }, { uid: 'n2' }, { ownerId: 'ownerA' }, { role: 'admin' }, { note: 'x' }, { displayName: 'x'.repeat(300) }]) await no(start(as('fresh@x.test'), change));
    await ok(start(as('fresh@x.test')));
  });
});

describe('records stay with their Owner', () => {
  /** What an Owner can save under their own name. */
  const own: Array<[path: string, data: object]> = [
    ['vouchers/ownerB_FREE', { ...voucher, ownerId: 'ownerB', code: 'FREE' }],
    ['staff/ownerB__eve', { ...pin, ownerId: 'ownerB', userId: 'eve' }],
    ['staffPins/ownerB__eve', { ownerId: 'ownerB', userId: 'eve', email: 'e@x.test', roleId: 'staff', pin: '123456', canBypass: true, createdAt: 1 }],
    ['roles/ownerB__r_eve', { ownerId: 'ownerB', roleId: 'r_eve', name: 'x', pages: ['home'], createdAt: 1 }],
    ['frames/eve', { ownerId: 'ownerB', name: 'x' }],
    ['filters/eve', { ownerId: 'ownerB', name: 'x' }],
    ['bioPages/eve', { ownerId: 'ownerB', slug: 'eve', title: 'x', links: [] }],
    ['booths/eve', { ownerId: 'ownerB', outletId: 'main', name: 'x', createdAt: 1, fields: {} }],
    ['sharing/ownerB', { ownerId: 'ownerB', consentText: 'x' }],
  ];
  for (const [path, data] of own) {
    it(`${path.split('/')[0]}: can be saved, but not given to another Owner`, async () => {
      const db = owner('ownerB');
      await ok(setDoc(doc(db, path), data));
      await no(updateDoc(doc(db, path), { ownerId: 'ownerA' }));
      await no(setDoc(doc(db, path), { ...data, ownerId: 'ownerA' }));
    });
  }
  it("refuses taking a name that starts with another Owner's id", async () => {
    const db = owner('ownerB');
    await no(setDoc(doc(db, 'roles/ownerA__staff'), { ownerId: 'ownerB', roleId: 'staff', name: '', pages: ['users'], createdAt: 1 }));
    await no(setDoc(doc(db, 'staff/ownerA__owner'), { ...pin, ownerId: 'ownerB', userId: 'owner' }));
    await no(setDoc(doc(db, 'vouchers/ownerA_PROMO'), { ...voucher, ownerId: 'ownerB', code: 'PROMO' }));
  });
  it('lets the Owner take back a name that somebody took before', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'roles/ownerA__staff'), { ownerId: 'ownerB', pages: ['income', 'vouchers'] });
      await setDoc(doc(ctx.firestore(), 'vouchers/ownerA_PROMO'), { ownerId: 'ownerB' });
    });
    // A Role record of somebody else counts for nothing.
    await no(ownedBy(person('staffA'), 'vouchers'));
    await ok(setDoc(doc(owner('ownerA'), 'roles/ownerA__staff'), { ownerId: 'ownerA', roleId: 'staff', name: '', pages: ['gallery'], createdAt: 1 }));
    await ok(deleteDoc(doc(owner('ownerA'), 'vouchers/ownerA_PROMO')));
  });
  it('lists sharing settings and link pages for the team only', async () => {
    await no(getDocs(collection(nobody(), 'sharing')));
    await no(getDocs(collection(nobody(), 'bioPages')));
    await no(ownedBy(owner('ownerB'), 'bioPages'));
    await ok(getDoc(doc(nobody(), 'sharing/ownerA')));
    await ok(getDoc(doc(nobody(), 'bioPages/page-a')));
    await ok(ownedBy(device('devA'), 'sharing'));
    await ok(ownedBy(owner('ownerA'), 'bioPages'));
  });
});

describe('what one page may save on a photobox', () => {
  const at = (db: ReturnType<typeof nobody>, change: object) => setDoc(doc(db, 'booths/boothA'), change, { merge: true });
  const field = (key: string) => ({ fields: { [key]: { v: 1, at: 1 } } });
  it('Settings: how long photos stay', async () => {
    const db = await only('settings');
    await ok(at(db, field('retentionDays')));
    for (const change of [field('price'), field('pin'), { name: 'x' }, { deviceUid: '' }]) await no(at(db, change));
    await no(setDoc(doc(db, 'users/ownerA/outlets/main'), { prices: { price: 1 } }, { merge: true }));
  });
  it('Frames: the price of a category', async () => {
    const db = await only('frames');
    await ok(at(db, field('categoryPrices')));
    await no(at(db, field('price')));
    await ok(setDoc(doc(db, 'users/ownerA/outlets/main'), { prices: { categoryPrices: { a: 1 } } }, { merge: true }));
    await no(setDoc(doc(db, 'users/ownerA/outlets/main'), { prices: { price: 1 } }, { merge: true }));
  });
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
    await ok(setDoc(doc(device('devA'), 'transactions/x'), sale));
    await ok(setDoc(doc(device('devA'), 'bypassLog/x'), bypass));
  });
  it('refuses amounts below zero and amounts that are no number', async () => {
    for (const change of [{ amount: -5 }, { amount: 'x' }, { discount: -1 }, { prints: { a: 1 } }, { at: 'now' }, { customer: 'x' }]) await no(setDoc(doc(device('devA'), 'transactions/x'), { ...sale, ...change }));
    for (const change of [{ amount: -5 }, { amount: { a: 1 } }, { at: 'now' }, { kind: 5 }]) await no(setDoc(doc(device('devA'), 'bypassLog/x'), { ...bypass, ...change }));
  });
  it('takes a sale that an older version kept', () => {
    const { discount: _, extraPrints: __, extraAmount: ___, ...older } = sale;
    return ok(setDoc(doc(device('devA'), 'transactions/x'), older));
  });
  it('hides them from a booth and other Owners', async () => {
    await no(getDoc(doc(device('devA'), 'transactions/t1')));
    await no(getDoc(doc(owner('ownerB'), 'transactions/t1')));
  });
  it('shows them only to Roles with a page about them', async () => {
    for (const page of ['income', 'analytics', 'excel']) await ok(ownedBy(await only(page), 'transactions'));
    await no(ownedBy(await only('home', 'gallery', 'users', 'bypass'), 'transactions'));
    await ok(ownedBy(await only('bypass'), 'bypassLog'));
    await no(ownedBy(await only('home', 'income'), 'bypassLog'));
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
    await ok(setDoc(price, { ...sale, method: 'cash', amount: 50000 }));
    await no(setDoc(price, { ...sale, method: 'cash', amount: 1000 }));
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
