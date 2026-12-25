import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterPixels } from '../src/lib/booth/filterPixels.ts';

const after = (css: string, ...pixel: number[]) => {
  const data = new Uint8ClampedArray([...pixel, 255]);
  filterPixels(data, css);
  assert.equal(data[3], 255, 'opacity is left alone');
  return [...data.slice(0, 3)];
};

describe('colour filters for browsers whose canvas has none', () => {
  it('follows the standard for one step', () => {
    assert.deepEqual(after('grayscale(100%)', 255, 0, 0), [54, 54, 54]);
    assert.deepEqual(after('sepia(100%)', 255, 255, 255), [255, 255, 239]);
    assert.deepEqual(after('brightness(50%)', 200, 100, 50), [100, 50, 25]);
    assert.deepEqual(after('contrast(0%)', 255, 0, 90), [128, 128, 128]);
    assert.deepEqual(after('saturate(0)', 0, 255, 0), [182, 182, 182]);
    assert.deepEqual(after('hue-rotate(0deg)', 12, 34, 56), [12, 34, 56]);
  });

  it('leaves a pixel alone at no effect, and never leaves the range', () => {
    for (const css of ['', 'none', 'sepia(0%)', 'grayscale(0)', 'brightness(1)', 'contrast(100%)', 'saturate(100%)', 'blur(2px)']) assert.deepEqual(after(css, 12, 200, 77), [12, 200, 77], css);
    assert.deepEqual(after('brightness(400%)', 200, 100, 10), [255, 255, 40]);
  });

  it('takes the steps in order', () => {
    assert.deepEqual(after('brightness(50%) grayscale(100%)', 200, 200, 200), [100, 100, 100]);
    assert.notDeepEqual(after('contrast(200%) brightness(50%)', 200, 200, 200), after('brightness(50%) contrast(200%)', 200, 200, 200));
  });
});
