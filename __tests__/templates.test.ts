import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_OUTLET, boothLocations, locationByBooth, mergeTemplates, templateOutletIds } from '../src/lib/booth/templates.ts';

const ev = (id: string, createdAt: number, outletId = MAIN_OUTLET) =>
  ({ id, outletId, userId: 'u1', name: id, date: '', hashtag: '', operatingMode: 'event' as const, frameIds: [], createdAt });

test('templateOutletIds covers main, owner outlets and booth outlets once each', () => {
  assert.deepEqual(templateOutletIds(['gi-01', 'main'], [{ outletId: 'gi-01' }, { outletId: 'old' }, { outletId: '' }]), ['main', 'gi-01', 'old']);
});

test('mergeTemplates keeps each id once, drops demo ids, newest first', () => {
  const merged = mergeTemplates([[ev('a', 1), ev('demo', 9)], [ev('b', 5, 'gi-01'), ev('a', 1, 'gi-01')]], new Set(['demo']));
  assert.deepEqual(merged.map((e) => e.id), ['b', 'a']);
});

test('boothLocations lists distinct typed locations, sorted', () => {
  assert.deepEqual(boothLocations([{ location: ' Senayan City ' }, {}, { location: '' }, { location: 'Grand Indonesia' }, { location: 'Senayan City' }]), ['Grand Indonesia', 'Senayan City']);
});

test('locationByBooth groups spellings that differ only in case', () => {
  const booths = [{ id: 'a', location: 'Grand Indonesia' }, { id: 'b', location: ' grand indonesia' }, { id: 'c', location: 'PIM' }, { id: 'd' }];
  assert.deepEqual(boothLocations(booths), ['Grand Indonesia', 'PIM']);
  assert.deepEqual([...locationByBooth(booths)], [['a', 'Grand Indonesia'], ['b', 'Grand Indonesia'], ['c', 'PIM'], ['d', '']]);
});
