import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeTeam, searchUsers, userProblem, type PersonRecord } from '../src/lib/dashboard/team.ts';

const rec = (userId: string, o: Partial<PersonRecord> = {}): PersonRecord => ({ userId, email: '', roleId: 'staff', pin: '', canBypass: false, createdAt: 1, ...o });

test('a member takes the User ID from the start of their email', () => {
  const u = mergeTeam({ owner: null, members: [{ uid: 'u1', email: 'Rina.S@mail.com', role: 'admin' }], invites: [], records: [] });
  assert.equal(u[0].userId, 'rina.s');
  assert.equal(u[0].pin, '');
  assert.equal(u[0].status, 'active');
});

test('a kiosk staff entry with the same User ID merges into the member', () => {
  const u = mergeTeam({
    owner: null,
    members: [{ uid: 'u1', email: 'dewa@mail.com', role: 'staff' }],
    invites: [],
    records: [rec('dewa', { pin: '123456', canBypass: true })],
  });
  assert.equal(u.length, 1);
  assert.equal(u[0].pin, '123456');
  assert.equal(u[0].canBypass, true);
});

test('a record with an email joins the account with that email', () => {
  const u = mergeTeam({
    owner: null,
    members: [{ uid: 'u1', email: 'a@mail.com', role: 'staff' }],
    invites: [],
    records: [rec('nick', { email: 'A@mail.com', pin: '111111' })],
  });
  assert.equal(u.length, 1);
  assert.equal(u[0].userId, 'nick');
});

test('the owner is an admin and cannot lose that', () => {
  const u = mergeTeam({ owner: { uid: 'o', email: 'nizar@mail.com' }, members: [], invites: [], records: [] });
  assert.equal(u[0].role, 'admin');
  assert.equal(u[0].isOwner, true);
});

test('an admin sees the Owner first, and cannot delete them', () => {
  const u = mergeTeam({
    owner: null,
    members: [{ uid: 'u1', email: 'sari@mail.com', role: 'admin' }],
    invites: [{ email: 'new@mail.com', role: 'admin' }],
    records: [rec('new', { email: 'New@mail.com', roleId: 'admin' }), rec('nizar', { email: 'nizar@mail.com', roleId: 'admin', pin: '333333' }), rec('sari', { email: 'sari@mail.com', roleId: 'admin' })],
  });
  assert.deepEqual(u.map((x) => [x.userId, x.isOwner, x.status]), [['nizar', true, 'owner'], ['sari', false, 'active'], ['new', false, 'invited']]);
  assert.equal(u[0].pin, '333333');
});

test('staff with no email stay in the list and need one', () => {
  const u = mergeTeam({ owner: null, members: [], invites: [], records: [rec('kasir', { pin: '222222' })] });
  assert.equal(u[0].status, 'none');
  assert.equal(u[0].email, '');
});

test('two accounts with the same email start get different User IDs', () => {
  const u = mergeTeam({ owner: null, members: [{ uid: '1', email: 'a@x.com', role: 'staff' }, { uid: '2', email: 'a@y.com', role: 'staff' }], invites: [], records: [] });
  assert.deepEqual(u.map((x) => x.userId), ['a', 'a2']);
});

test('invites appear as invited users', () => {
  const u = mergeTeam({ owner: null, members: [], invites: [{ email: 'new@x.com', role: 'staff' }], records: [] });
  assert.equal(u[0].status, 'invited');
});

test('a person is in the list once, whatever invites are left over', () => {
  const u = mergeTeam({
    owner: null,
    members: [{ uid: 'u1', email: 'rina@x.com', role: 'staff' }],
    invites: [{ email: 'new@x.com', role: 'admin' }, { email: 'New@x.com', role: 'staff' }, { email: 'rina@x.com', role: 'staff' }],
    records: [rec('new', { email: 'new@x.com', pin: '222222' })],
  });
  assert.deepEqual(u.map((x) => [x.userId, x.status, x.role]), [['rina', 'active', 'staff'], ['new', 'invited', 'admin']]);
});

test('search matches User ID and email', () => {
  const u = mergeTeam({ owner: null, members: [{ uid: '1', email: 'rina@x.com', role: 'staff' }], invites: [], records: [] });
  assert.equal(searchUsers(u, 'RIN').length, 1);
  assert.equal(searchUsers(u, 'zzz').length, 0);
});

test('problems: id, taken, pin, email, role', () => {
  const others = mergeTeam({ owner: null, members: [{ uid: '1', email: 'rina@x.com', role: 'staff' }], invites: [], records: [rec('rina', { email: 'rina@x.com', pin: '111111' })] });
  const ok = { userId: 'dewa', pin: '222222', email: 'dewa@x.com', role: 'staff' };
  const roles = ['admin', 'staff'];
  assert.equal(userProblem(ok, others, roles), null);
  assert.equal(userProblem({ ...ok, userId: 'a' }, others, roles), 'userId');
  assert.equal(userProblem({ ...ok, userId: 'new' }, others, roles), 'userId');
  assert.equal(userProblem({ ...ok, userId: 'rina' }, others, roles), 'userTaken');
  assert.equal(userProblem({ ...ok, pin: '12' }, others, roles), 'pin');
  assert.equal(userProblem({ ...ok, pin: '111111' }, others, roles), 'pinTaken');
  assert.equal(userProblem({ ...ok, pin: '' }, others, roles), null);
  assert.equal(userProblem({ ...ok, userId: '...' }, others, roles), 'userId');
  assert.equal(userProblem({ ...ok, userId: 'x'.repeat(41) }, others, roles), 'userId');
  assert.equal(userProblem({ ...ok, userId: 'x'.repeat(40) }, others, roles), null);
  assert.equal(userProblem({ ...ok, email: 'nope' }, others, roles), 'email');
  assert.equal(userProblem({ ...ok, email: `${'x'.repeat(250)}@x.com` }, others, roles), 'email');
  assert.equal(userProblem({ ...ok, email: 'RINA@x.com' }, others, roles), 'emailTaken');
  assert.equal(userProblem({ ...ok, role: 'ghost' }, others, roles), 'role');
});

import { canOpen, dashRole, navFor } from '../src/lib/dashboard/access.ts';
import { toInvite } from '../src/lib/dashboard/members.ts';
import { mayOpen, roleProblem, toRole, withBuiltins, newRoleId } from '../src/lib/dashboard/roles.ts';

test('a custom role opens exactly its pages', () => {
  assert.equal(dashRole({ role: 'r_ab12cd34', ownerId: 'o' }), 'custom');
  assert.equal(dashRole({ role: 'operator', ownerId: 'o' }), null);
  assert.deepEqual(navFor('custom', ['income', 'gallery']).map((n) => n.key), ['income', 'gallery']);
  assert.deepEqual(navFor('custom'), []);
  assert.equal(canOpen('custom', '/dashboard/income', '/dashboard', ['income']), true);
  assert.equal(canOpen('custom', '/dashboard/users', '/dashboard', ['income']), false);
});

test('Staff can be edited and falls back to gallery and bypass', () => {
  assert.deepEqual(navFor('staff', ['frames']).map((n) => n.key), ['frames']);
  assert.deepEqual(navFor('staff').map((n) => n.key), ['gallery', 'bypass']);
});

test('invites accept custom role ids', () => {
  assert.equal(toInvite({ email: 'a@b.co', ownerId: 'o', role: 'r_ab12cd34' })?.role, 'r_ab12cd34');
  assert.equal(toInvite({ email: 'a@b.co', ownerId: 'o', role: 'boss' }), null);
});

test('roles: Admin first and locked to every page, Staff default, custom by creation', () => {
  const stored = [toRole({ roleId: 'r_bbbbbbbb', name: 'Cashier', pages: ['income', 'nope'], createdAt: 5 })!, toRole({ roleId: 'r_aaaaaaaa', name: 'Auditor', pages: [], createdAt: 2 })!];
  const roles = withBuiltins(stored);
  assert.deepEqual(roles.map((r) => r.id), ['admin', 'staff', 'r_aaaaaaaa', 'r_bbbbbbbb']);
  assert.equal(roles[0].pages.length, 15);
  assert.deepEqual(roles[3].pages, ['income']);
  assert.equal(toRole({ roleId: 'admin' }), null);
  assert.match(newRoleId(), /^r_[a-z0-9]{8}$/);
  assert.equal(roleProblem('', []), 'name');
  assert.equal(roleProblem('cashier ', ['Cashier']), 'nameTaken');
  assert.equal(roleProblem('Boss', ['Cashier']), null);
});

test('a deleted Staff role stays gone', () => {
  const roles = withBuiltins([toRole({ roleId: 'staff', deleted: true, pages: [] })!]);
  assert.deepEqual(roles.map((r) => r.id), ['admin']);
});

test('the server lets a person open what the access rules would', () => {
  const gallery = (person: { role?: string; ownerId?: string }, role: Record<string, unknown> | null = null) => mayOpen(person, role, 'gallery');
  assert.equal(gallery({ role: 'owner' }), true);
  assert.equal(gallery({ role: 'admin', ownerId: 'o' }), true);
  // Staff opens the Gallery until the Owner changes or deletes the Role.
  const staff = { role: 'staff', ownerId: 'o' };
  assert.equal(gallery(staff), true);
  assert.equal(gallery(staff, { roleId: 'staff', pages: ['gallery'] }), true);
  assert.equal(gallery(staff, { roleId: 'staff', pages: ['bypass'] }), false);
  assert.equal(gallery(staff, { roleId: 'staff', pages: ['gallery'], deleted: true }), false);
  assert.equal(gallery(staff, {}), false);
  const custom = { role: 'r_ab12cd34', ownerId: 'o' };
  assert.equal(gallery(custom), false);
  assert.equal(gallery(custom, { roleId: 'r_ab12cd34', pages: ['income', 'gallery'] }), true);
  assert.equal(gallery(custom, { roleId: 'r_ab12cd34', pages: ['income'] }), false);
  for (const role of ['removed', 'operator', 'owner', '', undefined]) assert.equal(gallery({ role, ownerId: 'o' }), false, role);
});
