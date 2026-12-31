import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { boothProblems, healthToSave, sameHealth, toHealth, troubleIn } from '../src/lib/booth/health.ts';

describe('Booth health', () => {
  it('a healthy booth, one without printing and one that never reported show nothing', () => {
    assert.deepEqual(boothProblems({ printer: 'ready', uploads: 0, at: 1 }), []);
    assert.deepEqual(boothProblems({ printer: 'off', uploads: 0, at: 1 }), []);
    assert.deepEqual(boothProblems(undefined), []);
  });

  it('names the printer problem and the waiting uploads', () => {
    assert.deepEqual(boothProblems({ printer: 'paper', uploads: 3, at: 1 }), [
      { key: 'photobox.printer.paper' },
      { key: 'photobox.uploads', n: 3 },
    ]);
  });

  it('names a camera that is gone, and says nothing of a printer behind a service that is down', () => {
    assert.deepEqual(boothProblems({ printer: 'paper', uploads: 0, trouble: 'cameraGone', at: 1 }), [{ key: 'photobox.trouble.cameraGone' }, { key: 'photobox.printer.paper' }]);
    assert.deepEqual(boothProblems({ printer: 'offline', uploads: 1, trouble: 'service', at: 1 }), [{ key: 'photobox.trouble.service' }, { key: 'photobox.uploads', n: 1 }]);
  });

  it('says that the paper is almost used up while the printer still prints', () => {
    assert.deepEqual(boothProblems({ printer: 'ready', uploads: 0, paperLow: true, at: 1 }), [{ key: 'photobox.paperLow' }]);
    assert.deepEqual(boothProblems({ printer: 'paper', uploads: 0, paperLow: true, at: 1 }), [{ key: 'photobox.printer.paper' }]);
    assert.deepEqual(boothProblems({ printer: 'off', uploads: 0, paperLow: true, at: 1 }), []);
  });

  it('finds the trouble in what a check says, but not what guests don’t notice', () => {
    assert.equal(troubleIn([{ id: 'service', status: 'fail', tag: 'down' }]), 'service');
    assert.equal(troubleIn([{ id: 'service', status: 'ok' }, { id: 'camera', status: 'fail', tag: 'stuck' }]), 'cameraStuck');
    assert.equal(troubleIn([{ id: 'camera', status: 'fail', tag: 'gone' }]), 'cameraGone');
    assert.equal(troubleIn([{ id: 'camera', status: 'warn', tag: 'stuck' }]), undefined);
    assert.equal(troubleIn([{ id: 'service', status: 'fail', tag: 'browser' }]), undefined);
  });

  it('a trouble that is over reads as none', () => {
    assert.deepEqual(toHealth({ printer: 'ready', uploads: 0, trouble: '', at: 1 }), { printer: 'ready', uploads: 0, at: 1 });
    assert.equal(toHealth({ printer: 'ready', uploads: 0, trouble: 'service', at: 1 })?.trouble, 'service');
    assert.equal(toHealth({ printer: 'ready', uploads: 0, paperLow: true, at: 1 })?.paperLow, true);
    assert.deepEqual(toHealth({ printer: 'ready', uploads: 0, paperLow: 'yes', at: 1 }), { printer: 'ready', uploads: 0, at: 1 });
  });

  it('saved over an older report, it leaves nothing of that', () => {
    const before = healthToSave({ printer: 'paper', uploads: 3, trouble: 'service', paperLow: true, at: 1 });
    const now = { printer: 'ready' as const, uploads: 0, at: 2 };
    assert.deepEqual(toHealth({ ...before, ...healthToSave(now) }), now);
  });

  it('reports again only on a change', () => {
    const h = { printer: 'ready' as const, uploads: 0, at: 1 };
    assert.equal(sameHealth(h, { printer: 'ready', uploads: 0 }), true);
    assert.equal(sameHealth(h, { printer: 'offline', uploads: 0 }), false);
    assert.equal(sameHealth(h, { printer: 'ready', uploads: 1 }), false);
    assert.equal(sameHealth(undefined, h), false);
    assert.equal(sameHealth(h, { ...h, trouble: 'service' }), false);
    assert.equal(sameHealth({ ...h, trouble: 'service' }, h), false);
    assert.equal(sameHealth(h, { ...h, paperLow: true }), false);
    assert.equal(sameHealth({ ...h, paperLow: true }, h), false);
    assert.equal(sameHealth({ ...h, paperLow: true }, { ...h, paperLow: true }), true);
  });
});
