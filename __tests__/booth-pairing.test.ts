import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePairingCode,
  isPairingCode,
  newBoothId,
  isCodeExpired,
  isPairingRevoked,
  boothStatus,
  type BoothDoc,
  type LocalPairing,
} from '../src/lib/booth/pairing.ts';
import { createLocalStore, memoryKeyValue, deepMerge } from '../src/lib/cloud/store.ts';

const fixed = (n: number) => (buf: Uint32Array) => buf.fill(n);

describe('booth pairing', () => {
  it('makes 6-digit codes, zero padded', () => {
    assert.equal(generatePairingCode(fixed(42)), '000042');
    assert.equal(generatePairingCode(fixed(1_234_567)), '234567');
    assert.ok(isPairingCode(generatePairingCode()));
    assert.ok(!isPairingCode('12345'));
    assert.ok(!isPairingCode('12a456'));
  });

  it('makes 20-character booth ids', () => {
    assert.equal(newBoothId().length, 20);
    assert.notEqual(newBoothId(), newBoothId());
  });

  it('expires codes', () => {
    assert.ok(isCodeExpired({ expiresAt: 1000 }, 1000));
    assert.ok(!isCodeExpired({ expiresAt: 1001 }, 1000));
  });

  const booth: BoothDoc = { ownerId: 'o1', outletId: 'x', name: 'A', createdAt: 1, pairedAt: 10 };
  const pairing: LocalPairing = { boothId: 'b', ownerId: 'o1', outletId: 'x', pairedAt: 10, source: 'local' };

  it('notices unpairing and deletion', () => {
    assert.ok(!isPairingRevoked(booth, pairing));
    assert.ok(isPairingRevoked(null, pairing));
    assert.ok(isPairingRevoked({ ...booth, unpairedAt: 20 }, pairing));
    assert.ok(isPairingRevoked({ ...booth, ownerId: 'o2' }, pairing));
    // The first snapshot after pairing can carry only the booth's own pairedAt write.
    assert.ok(!isPairingRevoked({ pairedAt: 10 } as BoothDoc, pairing));
    // An old unpair from before this device paired doesn't count.
    assert.ok(!isPairingRevoked({ ...booth, unpairedAt: 5 }, pairing));
  });

  it('reports booth status', () => {
    assert.equal(boothStatus({ ...booth, pairedAt: undefined }), 'waiting');
    assert.equal(boothStatus(booth), 'paired');
    assert.equal(boothStatus({ ...booth, unpairedAt: 11 }), 'unpaired');
  });
});

describe('local document store', () => {
  it('sets, merges, lists, watches and removes', async () => {
    const s = createLocalStore(memoryKeyValue());
    const seen: unknown[] = [];
    const stop = s.watch('booths/a', (d) => seen.push(d));
    await s.set('booths/a', { ownerId: 'o1', fields: { pin: { v: '1', at: 1 } } });
    await s.set('booths/a', { fields: { shotMax: { v: 4, at: 2 } } }, { merge: true });
    await s.set('booths/b', { ownerId: 'o2' });
    await s.set('booths/a/sub/c', { ownerId: 'o1' });
    assert.deepEqual(await s.get('booths/a'), {
      ownerId: 'o1',
      fields: { pin: { v: '1', at: 1 }, shotMax: { v: 4, at: 2 } },
    });
    const mine = await s.list('booths', [['ownerId', 'o1']]);
    assert.deepEqual(mine.map((d) => d.id), ['a']);
    await s.remove('booths/a');
    assert.equal(await s.get('booths/a'), null);
    await new Promise((r) => setTimeout(r, 0));
    stop();
    assert.equal(seen.at(-1), null);
  });

  it('deep merges plain maps only', () => {
    assert.deepEqual(deepMerge({ a: { b: 1 }, l: [1] }, { a: { c: 2 }, l: [2] }), { a: { b: 1, c: 2 }, l: [2] });
  });
});
