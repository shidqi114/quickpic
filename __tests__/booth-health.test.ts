import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { boothProblems, sameHealth } from '../src/lib/booth/health.ts';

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

  it('reports again only on a change', () => {
    const h = { printer: 'ready' as const, uploads: 0, at: 1 };
    assert.equal(sameHealth(h, { printer: 'ready', uploads: 0 }), true);
    assert.equal(sameHealth(h, { printer: 'offline', uploads: 0 }), false);
    assert.equal(sameHealth(h, { printer: 'ready', uploads: 1 }), false);
    assert.equal(sameHealth(undefined, h), false);
  });
});
