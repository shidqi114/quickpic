import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryName, frameCategories, framesIn, framesToPick, previewPhotos, windowPhotos } from '../src/lib/booth/frames.ts';

const f = (id: string, category: string, n: number) => ({ id, category, slots: Array.from({ length: n }, (_, i) => ({ id: 's' + i })) });
const frames = [f('a', 'strip', 3), f('b', '4r', 6), f('c', 'strip', 4)];

describe('Frame picker', () => {
  it('lists categories in first-seen order', () => {
    assert.deepEqual(frameCategories(frames), ['strip', '4r']);
  });
  it('names the print sizes, and leaves the Owner’s categories as typed', () => {
    assert.deepEqual(['strip', '4r', 'a4', 'square', 'Wedding'].map((c) => categoryName(c, 'id')), ['Strip', '4R', 'A4', 'Persegi', 'Wedding']);
  });
  it('filters by category, or shows all', () => {
    assert.deepEqual(framesIn(frames, 'strip').map((x) => x.id), ['a', 'c']);
    assert.equal(framesIn(frames, null).length, 3);
  });
  it('offers the voucher frame, else the bought category, and never nothing', () => {
    const pick = (category?: string, voucherFrame?: string) => framesToPick(frames, category, voucherFrame).map((x) => x.id);
    assert.deepEqual(pick(), ['a', 'b', 'c']);
    assert.deepEqual(pick('strip'), ['a', 'c']);
    assert.deepEqual(pick('strip', 'b'), ['b']);
    assert.deepEqual(pick('strip', 'deleted'), ['a', 'c']);
    assert.deepEqual(pick('renamed'), ['a', 'b', 'c']);
  });
  it('fills a 6-slot frame from 2 shots or 20', () => {
    assert.deepEqual(previewPhotos(6, ['x', null, 'y']), ['x', 'y', 'x', 'y', 'x', 'y']);
    const many = Array.from({ length: 20 }, (_, i) => 'p' + i);
    assert.deepEqual(previewPhotos(6, many), many.slice(0, 6));
  });
});

describe('Slot picker', () => {
  it('a cleared window or one pointing at a missing shot stays empty; one shot may fill several', () => {
    const picks = { s1: { photoIndex: -1 }, s2: { photoIndex: 2 }, s3: { photoIndex: 1 }, s4: { photoIndex: 1 } };
    assert.deepEqual(windowPhotos(['s1', 's2', 's3', 's4', 's5'], picks, ['a', 'b', null]), [null, null, 'b', 'b', null]);
  });
});

test('a frame is live inside its schedule and when not switched off', async () => {
  const { frameIsLive, byOrder, moveFrame, liveCounts } = await import('../src/lib/booth/customFrames.ts');
  assert.equal(frameIsLive({}, '2026-12-15'), true);
  assert.equal(frameIsLive({ active: false }, '2026-12-15'), false);
  assert.equal(frameIsLive({ activeFrom: '2026-12-16' }, '2026-12-15'), false);
  assert.equal(frameIsLive({ activeFrom: '2026-12-15', activeUntil: '2026-12-15' }, '2026-12-15'), true);
  assert.equal(frameIsLive({ activeUntil: '2026-12-14' }, '2026-12-15'), false);
  assert.deepEqual(liveCounts([{}, { active: false }, { activeUntil: '2020-01-01' }], '2026-12-15'), { live: 1, total: 3 });
  const list = [{ id: 'a' }, { id: 'b', order: 0 }, { id: 'c', order: 1 }];
  assert.deepEqual(byOrder(list).map((f) => f.id), ['b', 'c', 'a']);
  assert.deepEqual(moveFrame(list, 'a', 0).map((f) => [f.id, f.order]), [['a', 0], ['b', 1], ['c', 2]]);
});
