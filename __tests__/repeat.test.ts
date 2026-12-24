import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeat } from '../src/lib/booth/repeat.ts';

const settled = () => new Promise((r) => setImmediate(r));

test('works at once and at every turn, also after a failure', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  let turns = 0;
  const stop = repeat(1000, async () => {
    turns++;
    throw new Error('refused');
  });
  assert.equal(turns, 1);
  for (const n of [2, 3]) {
    await settled();
    t.mock.timers.tick(1000);
    assert.equal(turns, n);
  }
  stop();
  t.mock.timers.tick(5000);
  assert.equal(turns, 3);
});

test('waits for an answer, and then goes again when that took long', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  let turns = 0;
  let answer = () => {};
  const stop = repeat(1000, () => {
    turns++;
    return new Promise<void>((r) => (answer = r));
  });
  t.mock.timers.tick(60_000);
  assert.equal(turns, 1);
  answer();
  await settled();
  assert.equal(turns, 2);
  // Stopped while waiting: the late answer starts nothing.
  t.mock.timers.tick(60_000);
  stop();
  answer();
  await settled();
  assert.equal(turns, 2);
});
