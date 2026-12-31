import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOutbox } from '../src/lib/booth/outbox.ts';
import { createLocalStore, memoryKeyValue, type DocData, type DocStore } from '../src/lib/cloud/store.ts';

const SALE = { ownerId: 'o1', boothId: 'b1', amount: 35000 };
const BOOTH = { ownerId: 'o1', boothId: 'b1' };
const settled = () => new Promise((r) => setTimeout(r, 5));

/** A cloud that answers as `answer` says. `has` is what arrived there, `tries` every attempt. */
function cloud(answer: (path: string) => Promise<void>, knowsBooth = true) {
  const has = new Map<string, DocData>();
  const tries: string[] = [];
  const store = {
    kind: 'firestore',
    async set(path: string, data: DocData) {
      tries.push(path);
      await answer(path);
      has.set(path, data);
    },
    async add(path: string, field: string, n: number) {
      await store.set(path, { [field]: Number(has.get(path)?.[field] ?? 0) + n });
    },
    async get() {
      if (knowsBooth) return { ownerId: 'o1' };
      throw refused();
    },
  } as unknown as DocStore;
  return { store, has, tries };
}
const refused = () => Object.assign(new Error('refused'), { code: 'permission-denied' });
const here = (local: DocStore) => local.list('transactions');

test('a sale stays on this computer until the cloud has it', async () => {
  const local = createLocalStore(memoryKeyValue());
  let arrive = () => {};
  const c = cloud(() => new Promise((r) => (arrive = r)));
  const box = createOutbox(local, c.store);
  await box.add('transactions/tx_1', SALE); // Not held up by a cloud that doesn't answer.
  assert.equal((await here(local)).length, 1);

  // The start screen comes by several times meanwhile: nothing is sent twice.
  await box.flush(BOOTH);
  await box.flush(BOOTH);
  assert.deepEqual(c.tries, ['transactions/tx_1']);

  arrive();
  await settled();
  assert.deepEqual(c.has.get('transactions/tx_1'), SALE);
  assert.deepEqual(await here(local), []);
});

test('a sale made offline is sent after a restart', async () => {
  const kv = memoryKeyValue();
  await createOutbox(createLocalStore(kv), cloud(() => new Promise(() => {})).store).add('transactions/tx_1', SALE);
  const local = createLocalStore(kv);
  const c = cloud(async () => {});
  await createOutbox(local, c.store).flush(BOOTH);
  await settled();
  assert.deepEqual(c.has.get('transactions/tx_1'), SALE);
  assert.deepEqual(await here(local), []);
});

test("another Owner's records wait for their own booth", async () => {
  const local = createLocalStore(memoryKeyValue());
  await local.set('bypassLog/byp_1', { ownerId: 'o2', boothId: 'b9' });
  const c = cloud(async () => {});
  await createOutbox(local, c.store).flush(BOOTH);
  await settled();
  assert.deepEqual(c.tries, []);
});

test('a refused record stays, and does not hold up the others', async () => {
  const local = createLocalStore(memoryKeyValue());
  await local.set('transactions/tx_1', SALE);
  await local.set('transactions/tx_2', SALE);
  const c = cloud(async (path) => {
    if (path.endsWith('tx_1')) throw refused();
  }, false);
  await createOutbox(local, c.store).flush(BOOTH);
  await settled();
  assert.deepEqual([...c.has.keys()], ['transactions/tx_2']);
  assert.deepEqual((await here(local)).map((s) => s.id), ['tx_1']);
});

test('refused by a cloud that knows the booth means it had arrived before', async () => {
  const local = createLocalStore(memoryKeyValue());
  await local.set('transactions/tx_1', SALE);
  await createOutbox(local, cloud(async () => Promise.reject(refused())).store).flush(BOOTH);
  await settled();
  assert.deepEqual(await here(local), []);
});

test('full storage does not stop a sale from being sent', async () => {
  const kv = memoryKeyValue();
  kv.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  const c = cloud(async () => {});
  await createOutbox(createLocalStore(kv), c.store).add('transactions/tx_1', SALE);
  await settled();
  assert.equal(c.has.size, 1);
});

test('a voucher use counts once, also when the connection comes back after a restart', async () => {
  const kv = memoryKeyValue();
  const use = { ownerId: 'o1', boothId: 'b1', voucher: 'o1_HALF' };
  await createOutbox(createLocalStore(kv), cloud(() => new Promise(() => {})).store).add('voucherUses/1', use);
  const c = cloud(async () => {});
  const box = createOutbox(createLocalStore(kv), c.store);
  await box.flush(BOOTH);
  await settled();
  await box.flush(BOOTH);
  await settled();
  assert.deepEqual([...c.has], [['vouchers/o1_HALF', { usageCount: 1 }]]);
});

test('a pickup that changes while its first state is on the way arrives as it is now', async () => {
  const PATH = 'pickups/s1';
  const owed = { ownerId: 'o1', boothId: 'b1', open: true };
  const printed = { ...owed, open: false };
  const local = createLocalStore(memoryKeyValue());
  const arrive: Array<() => void> = [];
  const c = cloud(() => new Promise((r) => void arrive.push(r)));
  const box = createOutbox(local, c.store);
  // Offline: the print fails, staff put in paper and print it again.
  await box.add(PATH, owed);
  await box.add(PATH, printed);
  await box.flush(BOOTH);
  assert.deepEqual([c.tries, await local.get(PATH)], [[PATH], printed]);

  arrive.shift()!();
  await settled();
  arrive.shift()!();
  await settled();
  assert.deepEqual(c.has.get(PATH), printed);
  assert.deepEqual([c.tries.length, await local.list('pickups')], [2, []]);
});

test('a pickup that another booth has taken is let go of', async () => {
  const local = createLocalStore(memoryKeyValue());
  await createOutbox(local, cloud(async () => Promise.reject(refused())).store).add('pickups/s1', { ownerId: 'o1', boothId: 'b1', open: false });
  await settled();
  assert.deepEqual(await local.list('pickups'), []);
});

test('in the demo the browser is where everything stays', async () => {
  const local = createLocalStore(memoryKeyValue());
  const box = createOutbox(local, local);
  await local.set('vouchers/o1_HALF', { usageCount: 2 });
  await box.add('transactions/tx_1', SALE);
  await box.add('voucherUses/1', { ...BOOTH, voucher: 'o1_HALF' });
  await box.flush(BOOTH);
  await settled();
  assert.equal((await here(local)).length, 1);
  assert.deepEqual(await local.get('vouchers/o1_HALF'), { usageCount: 3 });
  assert.deepEqual(await local.list('voucherUses'), []);
});
