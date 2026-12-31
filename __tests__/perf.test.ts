import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { forgetReadings, note, slowSpots, stopwatch, TARGETS, typical, watchTaps, type Spot } from '../src/lib/perf.ts';

beforeEach(forgetReadings);

const times = (spot: Spot, count: number, ms: number) => {
  for (let i = 0; i < count; i++) note(spot, ms);
};

test('every target has a reason', () => {
  for (const [spot, { ms, why }] of Object.entries(TARGETS)) {
    assert.ok(ms > 0, spot);
    assert.ok(why.length > 20, spot);
  }
});

test('a reading is typical when three out of four are as fast', () => {
  assert.equal(typical('tap'), null);
  [10, 40, 20, 30].forEach((ms) => note('tap', ms));
  assert.deepEqual(typical('tap'), { ms: 30, count: 4 });
});

test('only the newest readings count', () => {
  times('tap', 60, 900);
  times('tap', 60, 20);
  assert.deepEqual(typical('tap'), { ms: 20, count: 60 });
});

test('impossible readings are left out', () => {
  note('qr', NaN);
  note('qr', -5);
  assert.equal(typical('qr'), null);
});

test('a stopwatch measures the time in between', async () => {
  const stop = stopwatch('qr');
  await new Promise((r) => setTimeout(r, 30));
  stop();
  const { ms } = typical('qr')!;
  assert.ok(ms >= 29 && ms < 500, `${ms}`);
});

test('a booth is slow only when it clearly is, and after enough guests', () => {
  assert.deepEqual(slowSpots(), []);
  note('qr', 60_000);
  assert.deepEqual(slowSpots(), [], 'one guest says too little');
  forgetReadings();
  times('qr', 3, TARGETS.qr.ms * 1.9);
  assert.deepEqual(slowSpots(), [], 'over the target, but nobody would complain');
  times('photo', 4, 1_300);
  times('tap', 20, 900);
  assert.deepEqual(slowSpots(), [{ spot: 'tap', ms: 900 }, { spot: 'photo', ms: 1_300 }], 'the worst first');
});

test('a browser that can not time taps is left alone', () => {
  const { PerformanceObserver: real } = globalThis;
  globalThis.PerformanceObserver = class {
    constructor() {
      throw new Error('not here');
    }
  } as never;
  assert.doesNotThrow(() => watchTaps()());
  globalThis.PerformanceObserver = real;
});
