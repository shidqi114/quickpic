import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { failedPrints, printFailureText, recordPrint } from '../src/lib/booth/failedPrints.ts';

function memory(first?: string) {
  let v: string | null = first ?? null;
  return { getItem: () => v, setItem: (_: string, x: string) => { v = x; } };
}

describe('Failed prints', () => {
  it('remembers a failure once and forgets it when a print goes through', () => {
    const s = memory();
    recordPrint('a', false, s);
    recordPrint('a', false, s);
    recordPrint('b', false, s);
    assert.deepEqual(failedPrints(s), ['a', 'b']);
    recordPrint('a', true, s);
    assert.deepEqual(failedPrints(s), ['b']);
  });

  it('a session that printed is never listed', () => {
    const s = memory();
    recordPrint('a', true, s);
    assert.deepEqual(failedPrints(s), []);
  });

  it('survives damaged or full storage', () => {
    assert.deepEqual(failedPrints(memory('{oops')), []);
    assert.deepEqual(failedPrints(memory('{"a":1}')), []);
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    assert.doesNotThrow(() => recordPrint('a', false, full));
  });

  it('keeps the newest hundred', () => {
    const s = memory();
    for (let i = 0; i < 120; i++) recordPrint(`s${i}`, false, s);
    assert.equal(failedPrints(s).length, 100);
    assert.equal(failedPrints(s).at(-1), 's119');
  });

  it('names the reason in plain words', () => {
    assert.equal(printFailureText('paper'), 'Out of paper');
    assert.equal(printFailureText('something new' as never), 'Print failed');
  });
});
