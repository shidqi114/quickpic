import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN_FILTERS, allFilters, filterCss, filterName } from '../src/lib/booth/filters.ts';

describe('Filters', () => {
  it('lists the ten built-ins in order', () => {
    assert.deepEqual(
      BUILT_IN_FILTERS.map((f) => f.name),
      ['Original', 'Natural', 'Portrait', 'Clean', 'B&W', 'Vintage', 'Noir', 'Vibrant', 'Sunset', 'Dream'],
    );
  });

  it('appends owner filters but never lets them replace a built-in', () => {
    const list = allFilters([
      { id: 'bw', name: 'Fake', css: 'invert(1)' },
      { id: 'brand', name: 'Brand', css: 'hue-rotate(30deg)' },
    ]);
    assert.equal(list.length, 11);
    assert.equal(list.at(-1)?.id, 'brand');
    assert.equal(filterCss('bw'), 'grayscale(100%) contrast(112%)');
  });

  it('resolves CSS for owner filters and falls back to none', () => {
    const custom = [{ id: 'brand', name: 'Brand', css: 'hue-rotate(30deg)' }];
    assert.equal(filterCss('brand', custom), 'hue-rotate(30deg)');
    assert.equal(filterCss('gone'), 'none');
    assert.equal(filterCss(undefined), 'none');
  });

  it('uses the Indonesian name when there is one', () => {
    const bw = BUILT_IN_FILTERS.find((f) => f.id === 'bw')!;
    const noir = BUILT_IN_FILTERS.find((f) => f.id === 'noir')!;
    assert.equal(filterName(bw, 'id'), 'Hitam Putih');
    assert.equal(filterName(noir, 'id'), 'Noir');
  });
});
