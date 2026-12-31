import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HELP_MS, helpDue, toCheckup, toHelp, type Checkup, type HelpRequest } from '../src/lib/booth/help.ts';

const NOW = 1_700_000_000_000;
const ask = (over: Partial<HelpRequest> = {}): HelpRequest => ({ id: 'h1', wants: 'fix', at: NOW, ...over });
const answer = (over: Partial<Checkup> = {}): Checkup => ({ helpId: 'h1', state: 'done', at: NOW, checks: [], fixed: [], tried: [], ...over });

describe('what a photobox does when the dashboard asks for help', () => {
  test('what it was asked for, once', () => {
    assert.equal(helpDue(undefined, undefined, NOW), null);
    assert.equal(helpDue(ask(), undefined, NOW), 'fix');
    assert.equal(helpDue(ask(), answer({ helpId: 'an older one' }), NOW), 'fix');
    assert.equal(helpDue(ask(), answer(), NOW), null);
  });
  test('a question that waited for a guest is still open', () => {
    assert.equal(helpDue(ask({ wants: 'check' }), answer({ state: 'busy' }), NOW), 'check');
  });
  test('one that nobody waits for any longer is dropped', () => {
    assert.equal(helpDue(ask({ at: NOW - HELP_MS }), undefined, NOW), 'fix');
    assert.equal(helpDue(ask({ at: NOW - HELP_MS - 1 }), undefined, NOW), null);
  });
  test('it starts again only once, and then says how it is', () => {
    assert.equal(helpDue(ask({ wants: 'restart' }), undefined, NOW), 'restart');
    assert.equal(helpDue(ask({ wants: 'restart' }), answer({ state: 'working' }), NOW), 'check');
  });
  test('a repair that a power cut stopped goes on', () => {
    assert.equal(helpDue(ask(), answer({ state: 'working' }), NOW), 'fix');
  });
});

describe('reading a question and an answer', () => {
  test('as they were written', () => {
    assert.deepEqual(toHelp({ ...ask() }), ask());
    const full = answer({ checks: [{ id: 'paper', status: 'warn', tag: 'low', n: 12, fix: 'newPaper' }], fixed: ['printer'], tried: ['resumePrinter'] });
    assert.deepEqual(toCheckup(JSON.parse(JSON.stringify(full))), full);
  });
  test('a photobox does nothing it does not know', () => {
    for (const raw of [undefined, null, 'fix', {}, { id: 'h1', at: NOW }, { id: 'h1', wants: 'format', at: NOW }, { wants: 'fix', at: NOW }]) assert.equal(toHelp(raw), undefined);
  });
  test('the dashboard skips what a newer photobox says and it does not know', () => {
    const raw = { helpId: 'h1', state: 'done', at: NOW, checks: [{ id: 'lamp', status: 'fail' }, { id: 'printer', status: 'odd' }, null, { id: 'camera', status: 'ok', fix: 'dance' }], fixed: ['lamp', 'camera'], tried: 'x' };
    assert.deepEqual(toCheckup(raw), answer({ checks: [{ id: 'camera', status: 'ok' }], fixed: ['camera'] }));
    assert.equal(toCheckup({ helpId: 'h1', state: 'asleep' }), undefined);
    assert.equal(toCheckup(undefined), undefined);
  });
});
