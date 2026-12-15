import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventLookFields, framesFor } from '../src/lib/booth/eventLook.ts';
import { toConfig, setField, applyRemote } from '../src/lib/booth/settings.ts';

const ev = {
  id: 'ev-9',
  name: 'Wedding',
  operatingMode: 'regular' as const,
  subtitle: 'Ana & Budi',
  logoUrl: 'https://x/logo.png',
  startLabel: 'Tap',
  backgroundUrl: 'https://x/bg.jpg',
  frameIds: ['a', 'c'],
  filterIds: ['flt-1'],
};

test('picking an event copies its look into the booth config', () => {
  const c = toConfig(eventLookFields(ev, 5));
  assert.equal(c.activeEventId, 'ev-9');
  assert.equal(c.mode, 'regular');
  assert.equal(c.eventTitle, 'Wedding');
  assert.equal(c.eventSubtitle, 'Ana & Budi');
  assert.equal(c.logoUrl, 'https://x/logo.png');
  assert.equal(c.startLabel, 'Tap');
  assert.equal(c.backgroundUrl, 'https://x/bg.jpg');
  assert.deepEqual(c.frameIds, ['a', 'c']);
  assert.deepEqual(c.filterIds, ['flt-1']);
});

test('an explicit title wins over the event name', () => {
  assert.equal(toConfig(eventLookFields({ ...ev, title: 'Welcome' })).eventTitle, 'Welcome');
});

test('switching events clears the old look', () => {
  const first = eventLookFields(ev, 1);
  const second = eventLookFields({ id: 'ev-2', name: 'Expo' }, 2);
  const c = toConfig({ ...first, ...second });
  assert.equal(c.mode, 'event');
  assert.equal(c.logoUrl, '');
  assert.deepEqual(c.frameIds, []);
});

test('frameIds ignores non-arrays and non-string items', () => {
  assert.deepEqual(toConfig({ frameIds: { v: 'a', at: 1 } }).frameIds, []);
  assert.deepEqual(toConfig({ frameIds: { v: ['a', 3, null, 'b'], at: 1 } }).frameIds, ['a', 'b']);
});

test('a new event waits while a guest is in a session', () => {
  const cur = setField({}, 'eventTitle', 'Old', 1);
  const r = applyRemote(cur, eventLookFields(ev, 2), true);
  assert.equal(toConfig(r.applied).eventTitle, 'Old');
  assert.equal(toConfig(applyRemote(cur, r.held!, false).applied).eventTitle, 'Wedding');
});

test('framesFor keeps chosen frames, or all when none match', () => {
  const all = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(framesFor(all, []).map((f) => f.id), ['a', 'b', 'c']);
  assert.deepEqual(framesFor(all, ['c', 'a']).map((f) => f.id), ['a', 'c']);
  assert.deepEqual(framesFor(all, ['zz']).map((f) => f.id), ['a', 'b', 'c']);
});
