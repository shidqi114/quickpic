import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClock, setClock, timeNow } from '../src/lib/clock.ts';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 2000, `${a - b} ms apart`);
const DAY = 86_400_000;

test('a computer whose clock is wrong still tells the right time', () => {
  for (const off of [2 * DAY, -20 * DAY, 5 * 60_000]) {
    setClock(Date.now() - off);
    close(timeNow(), Date.now() - off);
  }
});

test('a clock that is right to the minute is left alone', () => {
  setClock(Date.now() + 40_000);
  close(timeNow(), Date.now());
});

test('the website names the time; without an answer the last comparison counts', async () => {
  const real = globalThis.fetch;
  const answer = (headers: Record<string, string>) => (globalThis.fetch = async () => new Response(null, { headers }));
  try {
    answer({ date: new Date(Date.now() - DAY).toUTCString() });
    await checkClock();
    close(timeNow(), Date.now() - DAY);
    for (const odd of [{}, { date: 'soon' }]) {
      answer(odd as Record<string, string>);
      await checkClock();
      close(timeNow(), Date.now() - DAY);
    }
    globalThis.fetch = async () => Promise.reject(new TypeError('offline'));
    await checkClock();
    close(timeNow(), Date.now() - DAY);
  } finally {
    globalThis.fetch = real;
    setClock(Date.now());
  }
});
