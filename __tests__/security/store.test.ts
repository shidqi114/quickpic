// The cloud store against the Firestore emulator: npm run test:rules
import { after, before, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { disableNetwork, doc, setDoc, type Firestore } from 'firebase/firestore';
import { createFirestoreStore } from '../../src/lib/cloud/firestore.ts';

const PATH = 'booths/boothA';
const BOOTH = { ownerId: 'ownerA', outletId: 'o', name: 'A', createdAt: 1, deviceUid: 'devA', fields: { flow: { v: 'frame_first', at: 2 } } };

let env: RulesTestEnvironment;
const boothDb = () => env.authenticatedContext('devA', { firebase: { sign_in_provider: 'anonymous' } }).firestore() as unknown as Firestore;

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-quickpic-store', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), PATH), BOOTH);
    await setDoc(doc(ctx.firestore(), 'devices/devA'), { boothId: 'boothA', ownerId: 'ownerA', outletId: 'o', pairCode: '1', pairedAt: 1 });
  });
});

it('a booth first sees its whole record, not only what it has just written there', async () => {
  const store = createFirestoreStore(boothDb());
  const first = new Promise((done) => {
    const stop = store.watch(PATH, (record) => {
      stop();
      done(record);
    });
  });
  await store.set(PATH, { lastSeenAt: 5 }, { merge: true });
  assert.deepEqual(await first, { ...BOOTH, lastSeenAt: 5 });
});

it('without a connection a read fails, instead of giving only what was just written', async () => {
  const db = boothDb();
  const store = createFirestoreStore(db);
  await disableNetwork(db);
  void store.set(PATH, { lastSeenAt: 5 }, { merge: true });
  await assert.rejects(store.get(PATH), { code: 'unavailable' });
});
