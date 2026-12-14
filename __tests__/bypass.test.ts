import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBypassEntry, newBypassId, canManualReprint } from '../src/lib/booth/bypass.ts';

const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'out1' };

test('bypass entry carries booth, kind, amount and session', () => {
  const e = makeBypassEntry(pairing, 'reprint', 10000.4, 's1', 123);
  assert.deepEqual(e, { boothId: 'b1', ownerId: 'o1', outletId: 'out1', kind: 'reprint', amount: 10000, sessionId: 's1', at: 123 });
});

test('bypass entry without a session has no sessionId field', () => {
  const e = makeBypassEntry(pairing, 'payment', -5, undefined, 1);
  assert.equal('sessionId' in e, false);
  assert.equal(e.amount, 0);
});

test('bypass ids differ per call', () => {
  const ids = new Set(Array.from({ length: 50 }, () => newBypassId(1000)));
  assert.equal(ids.size, 50);
  assert.match(newBypassId(1000, () => 0), /^byp_rs_000000$/);
});

test('manual reprint needs the exact PIN', () => {
  assert.equal(canManualReprint('', '1144'), false);
  assert.equal(canManualReprint('1145', '1144'), false);
  assert.equal(canManualReprint('1144', '1144'), true);
});
