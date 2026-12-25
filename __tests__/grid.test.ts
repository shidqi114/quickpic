import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestGrid } from '../src/lib/booth/grid.ts';

const GAP = 10;
const boxes = [
  { name: 'beside the camera', width: 480, height: 760 },
  { name: 'under the camera, upright', width: 1000, height: 780 },
  { name: 'whole screen', width: 1400, height: 900 },
  { name: 'small screen', width: 260, height: 420 },
];

test('every photo fits the box, from one to fifty', () => {
  for (const { name, width, height } of boxes) {
    for (let count = 1; count <= 50; count++) {
      const { columns, tile } = bestGrid(count, width, height, 4 / 3, GAP);
      const rows = Math.ceil(count / columns);
      assert.ok(tile > 0, `${name}: ${count}`);
      assert.ok(columns * tile + (columns - 1) * GAP <= width + 0.01, `${name}: ${count} too wide`);
      assert.ok((rows * tile * 3) / 4 + (rows - 1) * GAP <= height + 0.01, `${name}: ${count} too tall`);
    }
  }
});

test('uses the shape of the box', () => {
  assert.equal(bestGrid(4, 1000, 200, 4 / 3, GAP).columns, 4);
  assert.equal(bestGrid(4, 200, 1000, 4 / 3, GAP).columns, 1);
  assert.equal(bestGrid(12, 480, 760, 4 / 3, GAP).columns, 2);
});

test('no room yet is no picture, not a crash', () => {
  assert.deepEqual(bestGrid(3, 0, 0, 1, GAP), { columns: 1, tile: 0 });
});
