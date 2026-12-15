import test from 'node:test';
import assert from 'node:assert/strict';
import { claimInvite, isEmail, normalizeEmail, toInvite, toMember } from '../src/lib/dashboard/members.ts';
import { canOpen, dashRole } from '../src/lib/dashboard/access.ts';

test('invites are keyed by the lower-case email', () => {
  assert.equal(normalizeEmail('  Ana@Mail.COM '), 'ana@mail.com');
  assert.equal(isEmail('ana@mail.com'), true);
  assert.equal(isEmail('ana@mail'), false);
});

test('invites and members need a known role', () => {
  assert.deepEqual(toInvite({ email: 'A@b.co', ownerId: 'o1', role: 'staff', createdAt: 5 }), {
    email: 'a@b.co', ownerId: 'o1', role: 'staff', createdAt: 5,
  });
  assert.equal(toInvite({ email: 'a@b.co', ownerId: 'o1', role: 'owner' }), null);
  assert.equal(toMember({ id: 'u1', email: 'a@b.co', role: 'removed', ownerId: 'o1' }), null);
  assert.equal(toMember({ id: 'u1', email: 'a@b.co', role: 'admin' })?.uid, 'u1');
});

test('an invited staff account opens only gallery and bypass log', () => {
  const claim = claimInvite(toInvite({ email: 'a@b.co', ownerId: 'o1', role: 'staff' }));
  const role = dashRole({ ...claim });
  assert.equal(role, 'staff');
  for (const p of ['/dashboard', '/dashboard/photobox', '/dashboard/users', '/dashboard/vouchers', '/dashboard/settings']) {
    assert.equal(canOpen(role, p), false, p);
  }
  assert.equal(canOpen(role, '/dashboard/gallery'), true);
  assert.equal(canOpen(role, '/dashboard/bypass'), true);
});

test('a removed member has no dashboard', () => {
  assert.equal(dashRole({ ownerId: 'o1', role: 'removed' }), null);
  assert.equal(dashRole({ ownerId: 'o1', role: 'admin' }), 'admin');
});
