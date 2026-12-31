// The cloud store and the booth's outbox against the Firestore emulator: npm run test:rules
import { after, before, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { disableNetwork, doc, enableNetwork, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { createOutbox } from '../../src/lib/booth/outbox.ts';
import { emptied } from '../../src/lib/booth/sessionAssets.ts';
import { createFirestoreStore } from '../../src/lib/cloud/firestore.ts';
import { createLocalStore, memoryKeyValue } from '../../src/lib/cloud/store.ts';
import { onlineSessions } from '../../src/lib/dashboard/gallery.ts';

const projectId = 'demo-quickpic-store';
const PATH = 'booths/boothA';
const BOOTH = { ownerId: 'ownerA', outletId: 'o', name: 'A', createdAt: 1, deviceUid: 'devA', fields: { flow: { v: 'frame_first', at: 2 } } };
const SALE = { ownerId: 'ownerA', boothId: 'boothA', sessionId: 's1', method: 'qris', at: 1, amount: 35000 };

let env: RulesTestEnvironment;
const boothDb = (at = env) => at.authenticatedContext('devA', { firebase: { sign_in_provider: 'anonymous' } }).firestore() as unknown as Firestore;

before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => env.cleanup());
beforeEach(async () => {
  // The emulator may refuse this once while a stream of the test before is still closing.
  await env.clearFirestore().catch(() => env.clearFirestore());
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), PATH), BOOTH);
    await setDoc(doc(ctx.firestore(), 'devices/devA'), { boothId: 'boothA', ownerId: 'ownerA', outletId: 'o', pairCode: '1', pairedAt: 1 });
  });
});

const inCloud = async (path: string) => {
  let data: unknown;
  await env.withSecurityRulesDisabled(async (ctx) => void (data = (await getDoc(doc(ctx.firestore(), path))).data()));
  return data;
};
const until = async (done: () => Promise<boolean>) => {
  for (let i = 0; i < 100 && !(await done()); i++) await new Promise((r) => setTimeout(r, 50));
};

it('a booth first sees its whole record, not only what it has just written there', async () => {
  const store = createFirestoreStore(boothDb());
  // Written before it listens: a write at the same moment can get lost to a listener, in the emulator only.
  await store.set(PATH, { lastSeenAt: 5 }, { merge: true });
  const first = await new Promise((done) => {
    const stop = store.watch(PATH, (record) => {
      stop();
      done(record);
    });
  });
  assert.deepEqual(first, { ...BOOTH, lastSeenAt: 5 });
});

it('the Gallery reads the newest sessions of a filter, and counts them without reading any', async () => {
  const now = Date.now();
  const DAY = 86_400_000;
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (let i = 0; i < 6; i++) {
      const session = { id: `s${i}`, ownerId: 'ownerA', boothId: i % 2 ? 'boothA' : 'boothB', createdAt: now - i * 1000, expiresAt: now + (i === 1 ? -1 : DAY), consent: { granted: i > 3 } };
      await setDoc(doc(ctx.firestore(), `photo_sessions/s${i}`), session);
    }
  });
  const store = createFirestoreStore(env.authenticatedContext('ownerA', { firebase: { sign_in_provider: 'password' } }).firestore() as unknown as Firestore);
  const asked = async (filter: object, limit: number, until?: number) => (await store.list('photo_sessions', onlineSessions('ownerA', filter, now, until), { by: 'createdAt', limit })).map((s) => s.id);
  assert.deepEqual(await asked({}, 3), ['s0', 's2', 's3']);
  assert.deepEqual(await asked({}, 3, now - 3000), ['s3', 's4', 's5']);
  assert.deepEqual(await asked({ boothId: 'boothA' }, 3), ['s3', 's5']);
  assert.deepEqual(await asked({ boothId: 'boothA', consentOnly: true }, 3), ['s5']);
  assert.equal(await store.count('photo_sessions', onlineSessions('ownerA', {}, now), 'createdAt'), 5);
});

it('without a connection a read fails, instead of giving only what was just written', async () => {
  // Nothing listens there.
  const nowhere = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 9 } });
  const store = createFirestoreStore(boothDb(nowhere));
  void store.set(PATH, { lastSeenAt: 5 }, { merge: true });
  await assert.rejects(store.get(PATH), { code: 'unavailable' });
  await assert.rejects(store.list('vouchers'), { code: 'unavailable' });
  await nowhere.cleanup();
});

it('a sale made without a connection arrives after a restart', async () => {
  const kv = memoryKeyValue();
  const offline = boothDb();
  await disableNetwork(offline);
  await createOutbox(createLocalStore(kv), createFirestoreStore(offline)).add('transactions/tx_1', SALE);
  assert.equal(await inCloud('transactions/tx_1'), undefined);

  const local = createLocalStore(kv);
  await createOutbox(local, createFirestoreStore(boothDb())).flush(SALE);
  await until(async () => !(await local.list('transactions')).length);
  assert.deepEqual(await inCloud('transactions/tx_1'), SALE);
});

it('a sale whose arrival went unnoticed is let go of, not sent for ever', async () => {
  const local = createLocalStore(memoryKeyValue());
  await local.set('transactions/tx_1', SALE);
  await createFirestoreStore(boothDb()).set('transactions/tx_1', SALE);
  await createOutbox(local, createFirestoreStore(boothDb())).flush(SALE);
  await until(async () => !(await local.list('transactions')).length);
  assert.deepEqual(await local.list('transactions'), []);
});

it('a booth that is no longer paired keeps the sale it could not send', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), PATH), { ...BOOTH, deviceUid: 'someone-else' }));
  const local = createLocalStore(memoryKeyValue());
  await createOutbox(local, createFirestoreStore(boothDb())).add('transactions/tx_1', SALE);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await local.list('transactions')).length, 1);
  assert.equal(await inCloud('transactions/tx_1'), undefined);
});

it('without a connection a voucher used on this booth counts as used, and the cloud hears of it later', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'vouchers/ownerA_HALF'), { ownerId: 'ownerA', code: 'HALF', maxUses: 1, usageCount: 0 }));
  const db = boothDb();
  const store = createFirestoreStore(db);
  const counts: unknown[] = [];
  const stop = store.watchList('vouchers', [['ownerId', 'ownerA']], (list) => counts.push(list[0]?.usageCount));
  await until(async () => counts.length > 0);
  await disableNetwork(db);
  const local = createLocalStore(memoryKeyValue());
  await createOutbox(local, store).add('voucherUses/1', { ownerId: 'ownerA', boothId: 'boothA', voucher: 'ownerA_HALF' });
  await until(async () => counts.length > 1);
  assert.deepEqual(counts, [0, 1]);
  await enableNetwork(db);
  await until(async () => !(await local.list('voucherUses')).length);
  assert.equal(((await inCloud('vouchers/ownerA_HALF')) as { usageCount: number }).usageCount, 1);
  assert.deepEqual(counts, [0, 1]);
  stop();
});

it('uses of one voucher made offline all count, and a use of a deleted voucher is let go of', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'vouchers/ownerA_HALF'), { ownerId: 'ownerA', code: 'HALF', usageCount: 3 }));
  const local = createLocalStore(memoryKeyValue());
  const use = (id: number, code: string) => local.set(`voucherUses/${id}`, { ownerId: 'ownerA', boothId: 'boothA', voucher: `ownerA_${code}` });
  await use(1, 'HALF');
  await use(2, 'HALF');
  await use(3, 'GONE');
  await createOutbox(local, createFirestoreStore(boothDb())).flush(SALE);
  await until(async () => !(await local.list('voucherUses')).length);
  assert.deepEqual(await local.list('voucherUses'), []);
  assert.equal(((await inCloud('vouchers/ownerA_HALF')) as { usageCount: number }).usageCount, 5);
});

it('a booth hears that photos were deleted, and what it saved meanwhile does not bring them back', async () => {
  const PHOTOS = 'photo_sessions/s1';
  const session = { id: 's1', ownerId: 'ownerA', boothId: 'boothA', createdAt: 1, expiresAt: 9, prints: 2, compositeUrl: 'https://res.cloudinary.com/x/strip.jpg', rawPhotos: ['https://res.cloudinary.com/x/1.jpg'] };
  const db = boothDb();
  const store = createFirestoreStore(db);
  await store.set(PHOTOS, session);
  const seen: unknown[] = [];
  const stop = store.watch(PHOTOS, (record) => seen.push(record));
  await until(async () => seen.length > 0);

  await disableNetwork(db);
  const late = assert.rejects(store.set(PHOTOS, { ...session, rawPhotos: ['https://res.cloudinary.com/x/1.jpg', 'https://res.cloudinary.com/x/2.jpg'] }), { code: 'permission-denied' });
  const owner = env.authenticatedContext('ownerA', { email: 'a@x.test', email_verified: true }).firestore() as unknown as Firestore;
  const left = emptied(session, 7);
  await createFirestoreStore(owner).set(PHOTOS, { ...left });
  await enableNetwork(db);
  await late;
  await until(async () => 'deletedAt' in (seen.at(-1) as object));
  assert.deepEqual(seen.at(-1), left);
  assert.deepEqual(await inCloud(PHOTOS), left);
  stop();
});

it('two booths that take the same print at once: one gets it', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'booths/boothB'), { ...BOOTH, name: 'B', deviceUid: 'devB' });
    await setDoc(doc(ctx.firestore(), 'devices/devB'), { boothId: 'boothB', ownerId: 'ownerA', outletId: 'o', pairCode: '2', pairedAt: 1 });
    await setDoc(doc(ctx.firestore(), 'pickups/s1'), { ownerId: 'ownerA', boothId: 'boothA', code: '12345678', prints: 1, anywhere: true, open: true, at: 1, until: 9e12 });
  });
  const take = async (uid: string, boothId: string) => {
    const store = createFirestoreStore(env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore() as unknown as Firestore);
    let mine = false;
    await store.change('pickups/s1', (now) => ((mine = now?.open === true) ? { open: false, boothId, at: 2 } : null));
    return mine;
  };
  const got = await Promise.all([take('devA', 'boothA'), take('devB', 'boothB')]);
  assert.deepEqual([...got].sort(), [false, true]);
  assert.deepEqual(await inCloud('pickups/s1'), { ownerId: 'ownerA', boothId: got[0] ? 'boothA' : 'boothB', code: '12345678', prints: 1, anywhere: true, open: false, at: 2, until: 9e12 });
});

it('without a connection nothing is taken', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'pickups/s1'), { ownerId: 'ownerA', boothId: 'boothA', code: '12345678', prints: 1, anywhere: true, open: true, at: 1, until: 9e12 });
  });
  const nowhere = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 9 } });
  // The library tries it five times first.
  await assert.rejects(createFirestoreStore(boothDb(nowhere)).change('pickups/s1', () => ({ open: false, boothId: 'boothA', at: 2 })), { code: 'unavailable' });
  await nowhere.cleanup();
  assert.equal((await inCloud('pickups/s1') as { open: boolean }).open, true);
});

it('a change that the rules refuse stays refused', async () => {
  await assert.rejects(createFirestoreStore(boothDb()).change('vouchers/ownerA_X', () => ({ value: 100 })), { code: 'permission-denied' });
});
