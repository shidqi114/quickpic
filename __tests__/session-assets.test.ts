import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAssets,
  expiryTag,
  gifDue,
  pastExpiryTags,
  plannedAssets,
  remainingAssets,
  uploadComplete,
} from '../src/lib/booth/sessionAssets.ts';

const base = {
  id: 's1',
  compositeUrl: 'data:strip',
  rawPhotos: ['data:a', 'data:b', ''],
  livePhotos: [{ photoIndex: 1, gifUrl: 'blob:clip' }],
};

describe('Session assets', () => {
  it('plans the strip, every shot and every clip', () => {
    assert.deepEqual(
      plannedAssets(base).map((p) => `${p.kind}${p.index ?? ''}`),
      ['strip', 'shot0', 'shot1', 'live1'],
    );
  });

  it('asks for a GIF only after every shot is up', () => {
    const shotsUp = [
      { kind: 'shot' as const, index: 0, url: 'u0', publicId: 'p0' },
      { kind: 'shot' as const, index: 1, url: 'u1', publicId: 'p1' },
    ];
    assert.equal(gifDue({ ...base, assets: shotsUp.slice(0, 1) }), false);
    assert.equal(gifDue({ ...base, assets: shotsUp }), true);
    const all = [
      ...shotsUp,
      { kind: 'strip' as const, url: 'us', publicId: 'ps' },
      { kind: 'live' as const, index: 1, url: 'ul', publicId: 'pl' },
      { kind: 'gif' as const, url: 'ug', publicId: 'pg' },
    ];
    assert.equal(uploadComplete({ ...base, assets: all }), true);
    assert.equal(uploadComplete({ ...base, assets: all.slice(0, 4) }), false);
  });

  it('keeps local sources for whatever has not uploaded', () => {
    const done = [{ kind: 'shot' as const, index: 1, url: 'https://b', publicId: 'p' }];
    const s = applyAssets(base, done);
    assert.deepEqual(s.rawPhotos, ['data:a', 'https://b', '']);
    assert.equal(s.compositeUrl, 'data:strip');
    assert.equal(remainingAssets(plannedAssets(s), s.assets).length, 3);
  });

  it('tags by expiry day and lists only past days for cleanup', () => {
    const created = Date.UTC(2026, 0, 1, 12);
    assert.equal(expiryTag(created, 7), 'qp_exp_20260108');
    const past = pastExpiryTags(Date.UTC(2026, 0, 8, 3), 3);
    assert.deepEqual(past, ['qp_exp_20260107', 'qp_exp_20260106', 'qp_exp_20260105']);
  });
});
