import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBypassEntry, newBypassId } from '../src/lib/booth/bypass.ts';

const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'out1' };

test('bypass entry carries booth, kind, amount, session and who did it', () => {
  const e = makeBypassEntry(pairing, 'reprint', 10000.4, { sessionId: 's1', by: 'rina' }, 123);
  assert.deepEqual(e, { boothId: 'b1', ownerId: 'o1', outletId: 'out1', kind: 'reprint', amount: 10000, sessionId: 's1', by: 'rina', at: 123 });
});

test('what is not known about a bypass is left out, not undefined', () => {
  const e = makeBypassEntry(pairing, 'payment', -5, { packageId: 'session', by: undefined }, 1);
  assert.deepEqual(Object.keys(e).filter((k) => ['sessionId', 'packageId', 'by'].includes(k)), ['packageId']);
  assert.equal(e.amount, 0);
});

test('bypass ids differ per call', () => {
  const ids = new Set(Array.from({ length: 50 }, () => newBypassId(1000)));
  assert.equal(ids.size, 50);
  assert.match(newBypassId(1000, () => 0), /^byp_rs_000000$/);
});
