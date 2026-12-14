import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { frameCategories, framesIn, previewPhotos } from '../src/lib/booth/frames.ts';

const f = (id: string, category: string, n: number) => ({ id, category, slots: Array.from({ length: n }, (_, i) => ({ id: 's' + i })) });
const frames = [f('a', 'strip', 3), f('b', '4r', 6), f('c', 'strip', 4)];

describe('Frame picker', () => {
  it('lists categories in first-seen order', () => {
    assert.deepEqual(frameCategories(frames), ['strip', '4r']);
  });
  it('filters by category, or shows all', () => {
    assert.deepEqual(framesIn(frames, 'strip').map((x) => x.id), ['a', 'c']);
    assert.equal(framesIn(frames, null).length, 3);
  });
  it('fills a 6-slot frame from 2 shots or 20', () => {
    assert.deepEqual(previewPhotos(6, ['x', null, 'y']), ['x', 'y', 'x', 'y', 'x', 'y']);
    const many = Array.from({ length: 20 }, (_, i) => 'p' + i);
    assert.deepEqual(previewPhotos(6, many), many.slice(0, 6));
  });
});
