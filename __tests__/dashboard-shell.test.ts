import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canOpen, dashRole, navFor, navKeyOf } from '../src/lib/dashboard/access.ts';
import { isOnline, startOfDay, todayStats } from '../src/lib/dashboard/stats.ts';

test('an account without ownerId is an owner; members need admin or staff', () => {
  assert.equal(dashRole({ role: 'operator' }), 'owner');
  assert.equal(dashRole({ role: 'admin', ownerId: 'o1' }), 'admin');
  assert.equal(dashRole({ role: 'staff', ownerId: 'o1' }), 'staff');
  assert.equal(dashRole({ role: 'operator', ownerId: 'o1' }), null);
  assert.equal(dashRole(null), null);
});

test('staff see only gallery and bypass', () => {
  assert.deepEqual(navFor('staff').map((n) => n.key), ['gallery', 'bypass']);
  assert.equal(navFor('owner').length, 15);
  assert.equal(canOpen('staff', '/dashboard/gallery/abc'), true);
  assert.equal(canOpen('staff', '/dashboard/photobox'), false);
  assert.equal(canOpen('staff', '/dashboard'), false);
  assert.equal(canOpen('owner', '/dashboard/photobox'), true);
  assert.equal(canOpen(null, '/dashboard'), false);
});

test('navKeyOf matches nested paths and not lookalikes', () => {
  assert.equal(navKeyOf('/dashboard'), 'home');
  assert.equal(navKeyOf('/dashboard/'), 'home');
  assert.equal(navKeyOf('/dashboard/frames/new'), 'frames');
  assert.equal(navKeyOf('/dashboard/framesx'), null);
  assert.equal(navKeyOf('/booth'), null);
});

test('today stats count only this owner’s booths since midnight', () => {
  const now = new Date(2026, 11, 15, 14, 0).getTime();
  const today = startOfDay(now) + 1000;
  const s = todayStats(
    [
      { id: 'a', createdAt: today, boothId: 'b1', prints: 2 },
      { id: 'a', createdAt: today, boothId: 'b1', prints: 2 },
      { id: 'b', createdAt: today, boothId: 'b2' },
      { id: 'c', createdAt: today - 2 * 86_400_000, boothId: 'b1', prints: 1 },
      { id: 'd', createdAt: today, boothId: 'other', prints: 5 },
    ],
    [
      { id: 'b1', lastSeenAt: now - 60_000 },
      { id: 'b2', lastSeenAt: now - 10 * 60_000 },
    ],
    now,
  );
  assert.deepEqual(s, { sessions: 2, prints: 2, online: 1, booths: 2 });
  assert.equal(isOnline(undefined, now), false);
});

test('an update is new for 14 days', async () => {
  const { isNewUpdate } = await import('../src/lib/dashboard/updates.ts');
  const day = Date.parse('2026-12-15T00:00:00Z');
  assert.equal(isNewUpdate('2026-12-15', day + 3600_000), true);
  assert.equal(isNewUpdate('2026-12-15', day + 13 * 86_400_000), true);
  assert.equal(isNewUpdate('2026-12-15', day + 14 * 86_400_000), false);
  assert.equal(isNewUpdate('2026-12-15', day - 1), false);
  assert.equal(isNewUpdate('nope', day), false);
});

test('outlet stats split today by outlet; recent sessions are unique and newest first', async () => {
  const { outletStats, recentSessions } = await import('../src/lib/dashboard/stats.ts');
  const now = new Date(2026, 11, 15, 14).getTime();
  const t0 = new Date(2026, 11, 15, 9).getTime();
  const sessions = [
    { id: 'a', createdAt: t0, boothId: 'b1', prints: 1 },
    { id: 'b', createdAt: t0 + 1000, boothId: 'b2', prints: 2 },
    { id: 'b', createdAt: t0 + 1000, boothId: 'b2', prints: 2 },
    { id: 'c', createdAt: t0 + 2000, boothId: 'zz', prints: 9 },
  ];
  const booths = [
    { id: 'b1', outletId: 'x1', lastSeenAt: now - 1000 },
    { id: 'b2', outletId: 'x2' },
  ];
  const o = outletStats(sessions, booths, ['x1', 'x2'], now);
  assert.deepEqual(o.map((x) => [x.outletId, x.sessions, x.prints, x.online, x.booths]), [['x1', 1, 1, 1, 1], ['x2', 1, 2, 0, 1]]);
  assert.deepEqual(recentSessions(sessions, ['b1', 'b2']).map((s) => s.id), ['b', 'a']);
});
