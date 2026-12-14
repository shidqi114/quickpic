import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { backoffMs, dueUploads, enqueue, markDone, markFailed, parseQueue } from '../src/lib/booth/uploadQueue.ts';

describe('Upload queue', () => {
  it('adds a session once and makes it due straight away', () => {
    let q = enqueue([], 's1', 1000);
    q = enqueue(q, 's1', 2000);
    assert.equal(q.length, 1);
    assert.deepEqual(dueUploads(q, 1000).map((x) => x.sessionId), ['s1']);
  });

  it('backs off after each failure, capped at five minutes', () => {
    assert.equal(backoffMs(1), 5_000);
    assert.equal(backoffMs(2), 10_000);
    assert.equal(backoffMs(20), 300_000);
    const q = markFailed(enqueue([], 's1', 0), 's1', 100);
    assert.equal(q[0].attempts, 1);
    assert.equal(dueUploads(q, 5_099).length, 0);
    assert.equal(dueUploads(q, 5_100).length, 1);
  });

  it('keeps the oldest session first and drops it once uploaded', () => {
    let q = enqueue([], 'late', 50);
    q = enqueue(q, 'early', 10);
    assert.deepEqual(dueUploads(q, 100).map((x) => x.sessionId), ['early', 'late']);
    q = markDone(q, 'early');
    assert.deepEqual(q.map((x) => x.sessionId), ['late']);
  });

  it('reads a broken stored list as empty', () => {
    assert.deepEqual(parseQueue('{oops'), []);
    assert.deepEqual(parseQueue(null), []);
    assert.equal(parseQueue('[{"sessionId":"a","addedAt":1,"attempts":0,"nextAt":1},{"x":1}]').length, 1);
  });
});
