import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN_FILTERS, NEUTRAL_PARAMS, allFilters, clampParams, filterCss, filterGrain, filterName, filtersFor, paramsCss, toOwnerFilter } from '../src/lib/booth/filters.ts';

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

describe('owner filters', () => {
  it('builds css from slider values and leaves neutral ones out', () => {
    assert.equal(paramsCss(NEUTRAL_PARAMS), 'none');
    assert.equal(
      paramsCss({ ...NEUTRAL_PARAMS, brightness: 110, hue: -20, grayscale: 40 }),
      'brightness(110%) hue-rotate(-20deg) grayscale(40%)'
    );
  });

  it('clamps stored values into range', () => {
    const p = clampParams({ brightness: 999, saturate: -5, hue: 'x', grain: 33.6 });
    assert.equal(p.brightness, 150);
    assert.equal(p.saturate, 0);
    assert.equal(p.hue, 0);
    assert.equal(p.grain, 34);
  });

  it('reads a stored doc and rejects one without an owner', () => {
    const f = toOwnerFilter({ id: 'flt-1', ownerId: 'o1', name: ' Warm ', params: { sepia: 20, grain: 10 } });
    assert.equal(f?.name, 'Warm');
    assert.equal(f?.css, 'sepia(20%)');
    assert.equal(filterGrain('flt-1', [f!]), 10);
    assert.equal(filterCss('flt-1', [f!]), 'sepia(20%)');
    assert.equal(toOwnerFilter({ id: 'flt-2', params: {} }), null);
  });

  it('limits guest filters to the ticked ones, keeping Original', () => {
    const all = [{ id: 'none' }, { id: 'bw' }, { id: 'flt-1' }];
    assert.deepEqual(filtersFor(all, ['flt-1']).map((f) => f.id), ['none', 'flt-1']);
    assert.equal(filtersFor(all, []).length, 3);
    assert.equal(filtersFor(all, ['gone']).length, 3);
  });
});
