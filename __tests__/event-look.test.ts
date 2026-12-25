import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedTemplate, framesFor, templateConfig, type EventLook } from '../src/lib/booth/eventLook.ts';
import { stampFields, toConfig } from '../src/lib/booth/settings.ts';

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
const look = (e: EventLook | undefined, at: number) => stampFields(templateConfig(e), {}, at);

test('picking an event copies its look into the booth config', () => {
  const c = toConfig(look(ev, 5));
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
  assert.equal(toConfig(look({ ...ev, title: 'Welcome' }, 5)).eventTitle, 'Welcome');
});

test('switching events clears the old look', () => {
  const first = look(ev, 1);
  const second = look({ id: 'ev-2', name: 'Expo' }, 2);
  const c = toConfig({ ...first, ...second });
  assert.equal(c.mode, 'event');
  assert.equal(c.logoUrl, '');
  assert.deepEqual(c.frameIds, []);
});

test('frameIds ignores non-arrays and non-string items', () => {
  assert.deepEqual(toConfig({ frameIds: { v: 'a', at: 1 } }).frameIds, []);
  assert.deepEqual(toConfig({ frameIds: { v: ['a', 3, null, 'b'], at: 1 } }).frameIds, ['a', 'b']);
});

test('taking the template off clears the look and keeps the mode', () => {
  const c = toConfig({ ...look(ev, 1), ...look(undefined, 2) });
  assert.equal(c.activeEventId, '');
  assert.equal(c.eventTitle, '');
  assert.equal(c.backgroundUrl, '');
  assert.equal(c.mode, 'regular');
});

test('a changed template keeps the price chosen on the booth itself', () => {
  const wedding = { id: 'ev-3', name: 'Wedding' };
  const renamed = { ...wedding, name: 'Ana & Budi' };
  assert.equal(changedTemplate({ mode: 'event' }, wedding, renamed).mode, 'event');
  assert.equal(changedTemplate({ mode: 'regular' }, wedding, renamed).mode, undefined);
  assert.equal(changedTemplate({ mode: 'regular' }, wedding, renamed).eventTitle, 'Ana & Budi');
  assert.equal(changedTemplate({ mode: 'event' }, wedding, { ...renamed, operatingMode: 'regular' }).mode, 'regular');
});

test('framesFor keeps chosen frames, or all when none match', () => {
  const all = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(framesFor(all, []).map((f) => f.id), ['a', 'b', 'c']);
  assert.deepEqual(framesFor(all, ['c', 'a']).map((f) => f.id), ['a', 'c']);
  assert.deepEqual(framesFor(all, ['zz']).map((f) => f.id), ['a', 'b', 'c']);
});
