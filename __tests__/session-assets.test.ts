import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAssets,
  boundedExpiryTag,
  emptied,
  expiryTag,
  gifDue,
  hasPhotos,
  pastExpiryTags,
  plannedAssets,
  remainingAssets,
  shotsTaken,
  uploadComplete,
  withoutAsset,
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

  it('leaves only what a session counts for once its photos are deleted', () => {
    const full = { ...base, ownerId: 'o', boothId: 'b', createdAt: 1, expiresAt: 2, prints: 3, eventId: 'e', boothName: 'Lobby', consent: { granted: true, customerHandle: '@guest' }, guestDownloadUrl: 'https://x' };
    const left = emptied(full, 9);
    assert.deepEqual(left, { id: 's1', ownerId: 'o', boothId: 'b', createdAt: 1, expiresAt: 2, prints: 3, deletedAt: 9 });
    assert.equal(hasPhotos(full), true);
    assert.equal(hasPhotos(left), false);
  });

  it('counts photos by their highest number', () => {
    assert.equal(shotsTaken(base), 3);
    assert.equal(shotsTaken({ rawPhotos: ['a'], livePhotos: [{ photoIndex: 4 }] }), 5);
    assert.equal(shotsTaken({ rawPhotos: ['a'], assets: [{ kind: 'strip', url: 'u', publicId: 'p' }, { kind: 'shot', index: 6, url: 'u', publicId: 'p' }] }), 7);
    assert.equal(shotsTaken({}), 0);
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

  it('goes on without a file that can never go online', () => {
    assert.deepEqual(plannedAssets(withoutAsset(base, { kind: 'strip' })).map((p) => p.kind), ['shot', 'shot', 'live']);
    assert.deepEqual(plannedAssets(withoutAsset(base, { kind: 'shot', index: 0 })).map((p) => `${p.kind}${p.index ?? ''}`), ['strip', 'shot1', 'live1']);
    assert.deepEqual(plannedAssets(withoutAsset(base, { kind: 'live', index: 1 })).map((p) => p.kind), ['strip', 'shot', 'shot']);
  });

  it('gives every file a last day', () => {
    const now = Date.UTC(2026, 0, 1);
    const last = 'qp_exp_20260401';
    assert.equal(boundedExpiryTag(['qp_exp_20260108'], now), 'qp_exp_20260108');
    for (const tags of [[], ['strip'], ['qp_exp_99991231'], ['qp_exp_2026'], ['qp_exp_20260108x']]) assert.equal(boundedExpiryTag(tags, now), last, tags.join());
  });

  it('tags by expiry day and lists only past days for cleanup', () => {
    const created = Date.UTC(2026, 0, 1, 12);
    assert.equal(expiryTag(created, 7), 'qp_exp_20260108');
    const past = pastExpiryTags(Date.UTC(2026, 0, 8, 3), 3);
    assert.deepEqual(past, ['qp_exp_20260107', 'qp_exp_20260106', 'qp_exp_20260105']);
  });
});
