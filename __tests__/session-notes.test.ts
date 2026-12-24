import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { failedPrints, latePrices, printFailureText, recordLatePrice, recordPrint } from '../src/lib/booth/sessionNotes.ts';

function memory(first: Record<string, string> = {}) {
  const v = new Map(Object.entries(first));
  return { getItem: (k: string) => v.get(k) ?? null, setItem: (k: string, x: string) => void v.set(k, x) };
}

describe('Failed prints', () => {
  it('remembers how many prints are owed, and forgets them once a print goes through', () => {
    const s = memory();
    recordPrint('a', false, 2, s);
    recordPrint('a', false, 3, s);
    recordPrint('b', false, 1, s);
    assert.deepEqual(failedPrints(s), { a: 3, b: 1 });
    recordPrint('a', true, 3, s);
    assert.deepEqual(failedPrints(s), { b: 1 });
  });

  it('a session that printed is never listed', () => {
    const s = memory();
    recordPrint('a', true, 1, s);
    assert.deepEqual(failedPrints(s), {});
  });

  it('reads the older list, which had no number of prints', () => {
    const s = memory({ quickpic_failed_prints: '["a","b"]' });
    assert.deepEqual(failedPrints(s), { a: 0, b: 0 });
    recordPrint('a', true, 1, s);
    assert.deepEqual(failedPrints(s), { b: 0 });
  });

  it('survives damaged or full storage', () => {
    for (const bad of ['{oops', 'null', '5', '{"a":"x"}', '[1]']) assert.deepEqual(failedPrints(memory({ quickpic_failed_prints: bad })), {}, bad);
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    assert.doesNotThrow(() => recordPrint('a', false, 1, full));
  });

  it('keeps the newest hundred', () => {
    const s = memory();
    for (let i = 0; i < 120; i++) recordPrint(`s${i}`, false, 1, s);
    recordPrint('s30', false, 2, s);
    const kept = Object.keys(failedPrints(s));
    assert.equal(kept.length, 100);
    assert.deepEqual([kept[0], kept.at(-1)], ['s20', 's30']);
  });

  it('names the reason in plain words', () => {
    assert.equal(printFailureText('paper'), 'Out of paper');
    assert.equal(printFailureText('something new' as never), 'Print failed');
  });
});

it('prices typed later are kept apart from failed prints', () => {
  const s = memory();
  recordLatePrice('a', 50000, s);
  recordPrint('a', false, 1, s);
  assert.deepEqual([latePrices(s), failedPrints(s)], [{ a: 50000 }, { a: 1 }]);
});
