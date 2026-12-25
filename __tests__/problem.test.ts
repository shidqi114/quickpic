import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authProblem, GoneError, OfflineError, problemOf, VERIFY_EMAIL, within } from '../src/lib/problem.ts';

test('a failure is offline, refused or something else', () => {
  assert.equal(problemOf({ code: 'permission-denied' }), 'denied');
  assert.equal(problemOf({ code: 'unavailable' }), 'offline');
  assert.equal(problemOf(new OfflineError()), 'offline');
  assert.equal(problemOf(new GoneError()), 'gone');
  for (const err of [new Error('x'), undefined, null, 'text']) assert.equal(problemOf(err), 'failed');
});

test('work that takes too long counts as offline', async () => {
  assert.equal(await within(1000, Promise.resolve('done')), 'done');
  await assert.rejects(within(1000, Promise.reject(new Error('real'))), /real/);
  await assert.rejects(within(5, new Promise(() => {})), (err) => problemOf(err) === 'offline');
});

test('sign-in failures get their own text, without telling which part was wrong', () => {
  assert.equal(authProblem({ code: 'auth/wrong-password' }), authProblem({ code: 'auth/user-not-found' }));
  assert.equal(authProblem({ code: 'auth/email-already-in-use' }), 'auth.exists');
  assert.equal(authProblem({ code: VERIFY_EMAIL }), 'auth.verify');
  assert.equal(authProblem({ code: 'auth/network-request-failed' }), 'auth.offline');
  assert.equal(authProblem(new OfflineError()), 'auth.offline');
  assert.equal(authProblem({ code: 'auth/internal-error' }), 'auth.error');
});
