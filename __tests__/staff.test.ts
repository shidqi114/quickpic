import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPin, isStaffPin, matchStaff, normalizeUserId, randomPin, staffDocId, staffProblem, toStaff, type StaffMember } from '../src/lib/booth/staff.ts';

const member = async (ownerId: string, userId: string, pin: string, canBypass = false): Promise<StaffMember> => ({
  ownerId,
  userId,
  pinHash: await hashPin(ownerId, userId, pin),
  canBypass,
  createdAt: 1,
});

test('user ids are lowercase and strip odd characters', () => {
  assert.equal(normalizeUserId('  Rina S! '), 'rinas');
  assert.equal(staffDocId('o1', 'Rina'), 'o1__rina');
});

test('a PIN is six digits; random PINs are always valid', () => {
  assert.equal(isStaffPin('123456'), true);
  assert.equal(isStaffPin('12345'), false);
  assert.equal(isStaffPin('12345a'), false);
  for (let i = 0; i < 50; i++) assert.equal(isStaffPin(randomPin()), true);
});

test('a PIN finds its staff member and nobody else', async () => {
  const list = [await member('o1', 'rina', '111111'), await member('o1', 'dewa', '222222', true)];
  assert.equal((await matchStaff(list, '111111'))?.userId, 'rina');
  assert.equal((await matchStaff(list, '222222'))?.userId, 'dewa');
  assert.equal(await matchStaff(list, '333333'), null);
  assert.equal(await matchStaff(list, '1111'), null);
});

test('skipping payment needs the bypass switch', async () => {
  const list = [await member('o1', 'rina', '111111'), await member('o1', 'dewa', '222222', true)];
  assert.equal(await matchStaff(list, '111111', true), null);
  assert.equal((await matchStaff(list, '222222', true))?.userId, 'dewa');
});

test('the same PIN under another owner does not match', async () => {
  const other = await member('o2', 'rina', '111111');
  assert.equal(await matchStaff([{ ...other, ownerId: 'o1' }], '111111'), null);
});

test('forms need a user id, a six digit PIN, and unique values', () => {
  const others = [{ userId: 'rina', pin: '111111' }];
  assert.equal(staffProblem('r', '123456', others), 'userId');
  assert.equal(staffProblem('dewa', '12', others), 'pin');
  assert.equal(staffProblem('Rina', '123456', others), 'userTaken');
  assert.equal(staffProblem('dewa', '111111', others), 'pinTaken');
  assert.equal(staffProblem('dewa', '222222', others), null);
  // Editing someone: their own PIN is not a clash.
  assert.equal(staffProblem('rina', '111111', [{ userId: 'rina', pin: '111111' }].filter((o) => o.userId !== 'rina')), null);
});

test('stored staff without a hash or owner are ignored', () => {
  assert.equal(toStaff({ id: 'x', ownerId: 'o1', userId: 'rina' }), null);
  assert.equal(toStaff({ id: 'x', userId: 'rina', pinHash: 'h' }), null);
  assert.deepEqual(toStaff({ id: 'x', ownerId: 'o1', userId: 'Rina', pinHash: 'h', canBypass: true, createdAt: 5 }), { ownerId: 'o1', userId: 'rina', pinHash: 'h', canBypass: true, createdAt: 5 });
});
