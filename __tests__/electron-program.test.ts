import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';

const { stopProgram, untilTrue } = createRequire(import.meta.url)('../electron/program.js');

const program = async (code: string) => {
  const child = spawn(process.execPath, ['-e', `${code}; setInterval(() => {}, 1000); console.log('up')`]);
  await once(child.stdout, 'data');
  return child;
};

test('a program that listens ends by itself', async () => {
  const child = await program('');
  await stopProgram(child, 5_000);
  assert.equal(child.signalCode, 'SIGTERM');
});

test('a program that hangs is ended by force', async () => {
  const child = await program("process.on('SIGTERM', () => {})");
  await stopProgram(child, 100);
  assert.equal(child.signalCode, 'SIGKILL');
});

test('one that has ended, or never started, needs no waiting', async () => {
  const child = await program('');
  child.kill();
  await once(child, 'exit');
  await stopProgram(child);
  const missing = spawn('/no/such/program');
  missing.on('error', () => {});
  await stopProgram(missing);
});

test('asks until the answer is yes, but not forever', async () => {
  let asked = 0;
  assert.equal(await untilTrue(async () => ++asked === 3, 2_000, 5), true);
  assert.equal(asked, 3);
  assert.equal(await untilTrue(async () => false, 30, 5), false);
});
