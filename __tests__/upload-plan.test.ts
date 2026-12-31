import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UploadPlan } from '../src/lib/booth/uploadPlan.ts';

const LIST = ['a', 'b', 'c'];

test('waiting sessions go one by one, oldest first', () => {
  const plan = new UploadPlan();
  assert.equal(plan.next(LIST, 0), 'a');
  plan.done('a');
  assert.equal(plan.next(LIST, 0), 'b');
  plan.done('b');
  plan.done('c');
  assert.equal(plan.next(LIST, 0), null);
  assert.equal(plan.next([], 0), null);
});

test('the guest in front of the booth goes first, and at once', () => {
  const plan = new UploadPlan();
  plan.failed('a', 0);
  assert.equal(plan.next(LIST, 1), null);
  plan.rush('c');
  assert.equal(plan.next(LIST, 1), 'c');
  // Once its turn failed, it waits like the others.
  plan.failed('c', 1);
  assert.equal(plan.next(LIST, 2), null);
  assert.equal(plan.next(LIST, 60_000), 'b');
});

test('one session that keeps failing doesn\'t hold up the rest', () => {
  const plan = new UploadPlan();
  plan.failed('a', 0);
  assert.equal(plan.next(LIST, 5_000), 'b');
  plan.done('b');
  assert.equal(plan.next(LIST, 5_000), 'c');
  plan.done('c');
  assert.equal(plan.next(LIST, 5_000), 'a');
});

test('pauses grow while everything fails, up to five minutes, and one success ends them', () => {
  const plan = new UploadPlan();
  const pause = (now: number) => {
    plan.failed('a', now);
    let ms = 0;
    while (plan.next(['a'], now + ms) === null) ms += 1000;
    return ms / 1000;
  };
  assert.deepEqual([0, 1e6, 2e6, 3e6, 4e6, 5e6, 6e6, 7e6].map(pause), [5, 10, 20, 40, 80, 160, 300, 300]);
  plan.done('b');
  assert.equal(pause(8e6), 5);
});

test('staff can end a pause, and see whether the last try failed', () => {
  const plan = new UploadPlan();
  assert.equal(plan.failing, false);
  plan.failed('a', 0);
  assert.equal(plan.failing, true);
  assert.equal(plan.next(['a'], 1), null);
  plan.tryNow();
  assert.equal(plan.next(['a'], 1), 'a');
  plan.done('a');
  assert.equal(plan.failing, false);
});
