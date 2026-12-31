import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blurOf, sharpestFirst } from '../src/lib/booth/bestShot.ts';

const W = 160;
const H = 120;

/** A picture of `n` boxes in different greys, the same for the same `seed`. */
function scene(n: number, seed = 1): Float32Array {
  let r = seed;
  const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const out = new Float32Array(W * H).fill(120);
  for (let k = 0; k < n; k++) {
    const [x, y, w, h, grey] = [next() * W, next() * H, 8 + next() * 40, 8 + next() * 40, next() * 255];
    for (let j = Math.floor(y); j < Math.min(H, y + h); j++) for (let i = Math.floor(x); i < Math.min(W, x + w); i++) out[j * W + i] = grey;
  }
  return out;
}

/** Each point becomes the average of its neighbours, as when somebody moves (`dx` or `dy`) or the lens is out of focus (both). */
function blurred(from: Float32Array, dx: number, dy: number): Float32Array {
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let sum = 0;
      let n = 0;
      for (let j = Math.max(0, y - dy); j <= Math.min(H - 1, y + dy); j++)
        for (let i = Math.max(0, x - dx); i <= Math.min(W - 1, x + dx); i++) {
          sum += from[j * W + i];
          n++;
        }
      out[y * W + x] = sum / n;
    }
  return out;
}

const blur = (picture: Float32Array) => blurOf(picture, W, H);

test('the more a picture is out of focus, the more blur it has', () => {
  const sharp = scene(20);
  const steps = [sharp, blurred(sharp, 1, 1), blurred(sharp, 2, 2), blurred(sharp, 4, 4)].map(blur);
  assert.deepEqual([...steps].sort((a, b) => a - b), steps);
  assert.ok(steps[3] - steps[0] > 0.3, `${steps}`);
});

test('movement counts in any direction', () => {
  const sharp = scene(20);
  assert.ok(blur(blurred(sharp, 4, 0)) > blur(sharp) + 0.2);
  assert.ok(blur(blurred(sharp, 0, 4)) > blur(sharp) + 0.2);
});

test('a busy pose does not win from a sharp one', () => {
  const plain = scene(3, 7);
  const busyButMoved = blurred(scene(90, 3), 2, 1);
  assert.ok(blur(plain) < blur(busyButMoved));
});

test('an empty picture is no sharp one', () => {
  assert.equal(blur(new Float32Array(W * H).fill(40)), 1);
});

test('photos go from sharp to blurred, without the places that are empty', () => {
  assert.deepEqual(sharpestFirst([0.5, null, 0.2, 0.9, 0.2]), [2, 4, 0, 3]);
  assert.deepEqual(sharpestFirst([null, null]), []);
});
