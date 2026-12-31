import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { newRequestNumber } from '../src/lib/booth/pairing.ts';
import { askerIn, nextName, photoboxFor } from '../src/lib/dashboard/pairHere.ts';

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;
const booth = (id: string, more: { pairedAt?: number; lastSeenAt?: number; unpairedAt?: number } = {}) => ({ id, name: id, ownerId: 'o', outletId: 'main', createdAt: 1, ...more });
const waiting = (id: string) => booth(id);
const running = (id: string) => booth(id, { pairedAt: NOW - 30 * HOUR, lastSeenAt: NOW - 60_000 });
const off = (id: string) => booth(id, { pairedAt: NOW - 30 * HOUR, lastSeenAt: NOW - 9 * HOUR });
const unpaired = (id: string) => booth(id, { pairedAt: NOW - 30 * HOUR, unpairedAt: NOW - HOUR });
const pick = (booths: ReturnType<typeof booth>[], memory = {}) => {
  const found = photoboxFor(booths, memory, NOW);
  return typeof found === 'object' ? (found?.id ?? null) : found;
};

describe('which photobox a new computer becomes', () => {
  it('is clear when only one waits for a computer', () => {
    assert.equal(pick([]), 'new');
    assert.equal(pick([waiting('a')]), 'a');
    assert.equal(pick([running('a'), waiting('b')]), 'b');
  });

  it('is a new one when all others are running', () => assert.equal(pick([running('a'), running('b')]), 'new'));

  it('is asked when one that is switched off could be meant', () => {
    assert.equal(pick([off('a')]), null);
    assert.equal(pick([off('a'), waiting('b')]), null);
    assert.equal(pick([unpaired('a')]), null);
    assert.equal(pick([waiting('a'), waiting('b')]), null);
  });

  it('is the one whose code was just looked at', () => {
    const wanted = (boothId: string, at = NOW - HOUR) => ({ wanted: { boothId, at } });
    assert.equal(pick([waiting('a'), waiting('b')], wanted('b')), 'b');
    assert.equal(pick([off('a'), unpaired('b')], wanted('b')), 'b');
    // Yesterday's, or one that has a computer by now.
    assert.equal(pick([waiting('a'), waiting('b')], wanted('b', NOW - 30 * HOUR)), null);
    assert.equal(pick([off('a'), waiting('b'), waiting('c')], wanted('a')), null);
    assert.equal(pick([running('a')], wanted('gone')), 'new');
  });

  it('is the same as before when QuickPic is installed again', () => {
    const at = NOW - 30 * HOUR - 60_000;
    const here = (boothId: string) => ({ here: { boothId, at } });
    assert.equal(pick([off('a'), off('b')], here('b')), 'b');
    assert.equal(pick([off('a'), unpaired('b')], here('b')), 'b');
    // Another computer took its place later.
    assert.equal(pick([off('a'), { ...off('b'), pairedAt: NOW - 2 * HOUR }], here('b')), null);
  });
});

it('a new photobox gets a name that is free', () => {
  assert.equal(nextName([]), 'Photobox 1');
  assert.equal(nextName([{ name: 'Mall' }]), 'Photobox 2');
  assert.equal(nextName([{ name: 'Mall' }, { name: ' photobox 3' }, { name: 'Photobox 4' }].slice(0, 2)), 'Photobox 4');
});

describe('who asks to be paired', () => {
  const state = 'a'.repeat(32);
  it('is the app on this computer, or a photobox on somebody’s phone', () => {
    assert.deepEqual(askerIn(`#port=51234&state=${state}`), { port: 51234, state });
    assert.deepEqual(askerIn('#ask=abcdefghijkmnpqrst23'), { request: 'abcdefghijkmnpqrst23' });
  });
  it('is nobody when the address was changed', () => {
    for (const bad of ['', '#', `#port=80&state=${state}`, `#port=99999&state=${state}`, `#port=51234@evil.example&state=${state}`, '#port=51234&state=1', '#ask=../booths/abcdefghijk', '#ask=short'])
      assert.equal(askerIn(bad), null, bad);
  });
});

it('the number to compare has four digits', () => {
  const fill = (n: number) => (buf: Uint32Array) => buf.fill(n);
  assert.equal(newRequestNumber(fill(7)), '0007');
  assert.equal(newRequestNumber(fill(4_294_967_295)), '7295');
});
