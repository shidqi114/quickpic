import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPin, hashPin, isStaffPin, matchStaff, normalizeUserId, randomPin, staffDocId, staffProblem, toStaff, type StaffMember } from '../src/lib/booth/staff.ts';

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

test('the PIN pad reads the Users again before refusing a PIN', async () => {
  const rina = await member('o1', 'rina', '111111');
  const base = { entry: '111111', staff: [], boothPin: '' };
  assert.deepEqual(await checkPin({ ...base, reload: async () => [rina] }), { ok: true, who: rina });
  assert.deepEqual(await checkPin({ ...base, staff: [await member('o1', 'rina', '999999')], reload: async () => [rina] }), { ok: true, who: rina });
  assert.deepEqual(await checkPin({ ...base, staff: [rina], reload: async () => null }), { ok: true, who: rina });
});

test('the PIN pad says why a PIN is refused', async () => {
  const rina = await member('o1', 'rina', '111111');
  const why = async (o: Partial<Parameters<typeof checkPin>[0]>) => {
    const r = await checkPin({ entry: '111111', staff: [], boothPin: '', reload: async () => [], ...o });
    return r.ok ? 'ok' : r.reason;
  };
  assert.equal(await why({}), 'noUsers');
  assert.equal(await why({ reload: async () => null }), 'offline');
  assert.equal(await why({ staff: [rina], needBypass: true, reload: async () => [rina] }), 'noBypass');
  assert.equal(await why({ staff: [rina], entry: '222222', reload: async () => null }), 'wrong');
  assert.equal(await why({ boothPin: '4821', entry: '4821' }), 'ok');
  assert.equal(await why({ boothPin: '4821', entry: '1144' }), 'wrong');
});
