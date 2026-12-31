import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStore, memoryKeyValue, type Where } from '../src/lib/cloud/store.ts';

const ids = (docs: Array<{ id: string }>) => docs.map((d) => d.id).sort();
const settled = () => new Promise((r) => setTimeout(r, 0));

test('a list is filtered by value, by a number from a minimum, and by a nested field', async () => {
  const store = createLocalStore(memoryKeyValue());
  await store.set('sessions/a', { ownerId: 'o1', at: 10, consent: { granted: true } });
  await store.set('sessions/b', { ownerId: 'o1', at: 20, consent: { granted: false } });
  await store.set('sessions/c', { ownerId: 'o2', at: 30 });
  await store.set('sessions/d', { ownerId: 'o1' });
  assert.deepEqual(ids(await store.list('sessions', [['ownerId', 'o1']])), ['a', 'b', 'd']);
  assert.deepEqual(ids(await store.list('sessions', [['ownerId', 'o1'], ['at', '>=', 20]])), ['b']);
  assert.deepEqual(ids(await store.list('sessions', [['consent.granted', true]])), ['a']);
});

test('a list can hold only the highest few, and be counted', async () => {
  const store = createLocalStore(memoryKeyValue());
  for (const [id, at] of [['a', 10], ['b', 40], ['c', 20], ['d', 30]] as const) await store.set(`sessions/${id}`, { ownerId: 'o1', at });
  await store.set('sessions/e', { ownerId: 'o1' });
  const newest = async (where: Where[], limit: number) => (await store.list('sessions', where, { by: 'at', limit })).map((d) => d.id);
  assert.deepEqual(await newest([['ownerId', 'o1']], 3), ['b', 'd', 'c']);
  assert.deepEqual(await newest([['ownerId', 'o1'], ['at', '>=', 20], ['at', '<=', 30]], 9), ['d', 'c']);
  assert.equal(await store.count('sessions', [['at', '<=', 20]], 'at'), 2);
});

test('a merge keeps other fields, also nested ones; a plain save replaces', async () => {
  const store = createLocalStore(memoryKeyValue());
  await store.set('booths/b1', { name: 'One', fields: { price: { v: 1 }, pin: { v: 'x' } } });
  await store.set('booths/b1', { fields: { price: { v: 2 } } }, { merge: true });
  assert.deepEqual(await store.get('booths/b1'), { name: 'One', fields: { price: { v: 2 }, pin: { v: 'x' } } });
  await store.set('booths/b1', { name: 'Two' });
  assert.deepEqual(await store.get('booths/b1'), { name: 'Two' });
});

test('adding counts up a number and never makes a new document', async () => {
  const store = createLocalStore(memoryKeyValue());
  await store.set('vouchers/v', { code: 'A', usageCount: 2 });
  await store.add('vouchers/v', 'usageCount', 1);
  await store.add('vouchers/v', 'usageCount', 1);
  assert.deepEqual(await store.get('vouchers/v'), { code: 'A', usageCount: 4 });
  await store.add('vouchers/gone', 'usageCount', 1);
  assert.equal(await store.get('vouchers/gone'), null);
});

test('a change is made of what is there, or not at all', async () => {
  const store = createLocalStore(memoryKeyValue());
  await store.set('pickups/p', { open: true, prints: 2 });
  const take = () => store.change('pickups/p', (now) => (now?.open ? { open: false } : null));
  await take();
  assert.deepEqual(await store.get('pickups/p'), { open: false, prints: 2 });
  await take();
  await store.change('pickups/gone', (now) => now && { open: false });
  assert.equal(await store.get('pickups/gone'), null);
});

test('a watched list reports changes in its own collection until it is stopped', async () => {
  const store = createLocalStore(memoryKeyValue());
  const seen: string[][] = [];
  const stop = store.watchList('sessions', [['ownerId', 'o1']], (docs) => seen.push(ids(docs)));
  await settled();
  await store.set('sessions/a', { ownerId: 'o1' });
  await store.set('sessions/b', { ownerId: 'o2' });
  await store.set('booths/x', { ownerId: 'o1' });
  await store.remove('sessions/a');
  stop();
  await store.set('sessions/c', { ownerId: 'o1' });
  assert.deepEqual(seen, [[], ['a'], ['a'], []]);
});
