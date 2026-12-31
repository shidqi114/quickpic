import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Check } from '../src/lib/booth/checks.ts';
import { isThere, needed, onlyPrints, realPrinters } from '../src/lib/booth/firstStart.ts';

const ok = (id: Check['id']): Check => ({ id, status: 'ok' });
const bad = (id: Check['id'], tag?: string): Check => ({ id, status: 'fail', tag });

describe('a photobox that was just installed', () => {
  it('looks at what guests can’t do without, always in the same order', () => {
    const checks = [bad('printer', 'missing'), ok('clock'), ok('camera'), ok('internet'), { id: 'update', status: 'warn' } as Check, { id: 'cloud', status: 'skip' } as Check, ok('service')];
    assert.deepEqual(needed(checks).map((c) => c.id), ['internet', 'service', 'camera', 'printer']);
  });

  it('can start without printing when only the printer is missing', () => {
    assert.equal(onlyPrints([ok('camera'), bad('printer', 'driver')]), true);
    assert.equal(onlyPrints([bad('camera', 'none'), bad('printer', 'driver')]), false);
    // Something that can wait doesn't count.
    assert.equal(onlyPrints([bad('printer', 'driver'), { id: 'clock', status: 'warn', n: 9 }]), true);
  });

  it('takes a printer that is switched off or empty for one that is there', () => {
    for (const state of ['ready', 'offline', 'paper', 'stopped'] as const) assert.equal(isThere(state), true, state);
    for (const state of ['missing', 'driver'] as const) assert.equal(isThere(state), false, state);
  });

  it('never offers a program that poses as a printer', () => {
    const names = ['Microsoft Print to PDF', 'EPSON L3110 Series', 'Microsoft XPS Document Writer', 'OneNote (Desktop)', 'Fax', 'HP LaserJet P1102', 'Send To OneNote 2016', 'Adobe PDF'];
    assert.deepEqual(realPrinters(names.map((name) => ({ name, label: name, state: 'ready' as const }))).map((p) => p.name), ['EPSON L3110 Series', 'HP LaserJet P1102']);
  });
});
