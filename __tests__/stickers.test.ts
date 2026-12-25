import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_TEMPLATES } from '../src/lib/constants.ts';
import { frameAspect } from '../src/lib/booth/printSize.ts';
import { EMOJI, LABELS, newSticker, SCALE_RANGE, turned } from '../src/lib/booth/stickers.ts';

const placed = { id: 'a', content: '🔥', x: 50, y: 50, scale: 1, rotation: 350 };

test('dragging a corner sizes and turns a sticker around its middle', () => {
  const twice = turned(placed, [10, 0], [20, 0]);
  assert.deepEqual(twice, { scale: 2, rotation: 350 });
  const quarter = turned(placed, [10, 0], [0, 10]);
  assert.equal(Math.round(quarter.rotation), 80);
  assert.equal(quarter.scale, 1);
});

test('a sticker never shrinks away or covers everything', () => {
  assert.equal(turned(placed, [100, 0], [1, 0]).scale, SCALE_RANGE[0]);
  assert.equal(turned(placed, [1, 0], [900, 0]).scale, SCALE_RANGE[1]);
  assert.ok(Number.isFinite(turned(placed, [0, 0], [5, 5]).scale));
});

test('stickers added one after another land apart, away from the middle', () => {
  const stickers: ReturnType<typeof newSticker>[] = [];
  for (const content of ['BFF', '👑', '🔥', 'VIP ACCESS', '💖']) stickers.push(newSticker(content, stickers));
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const [i, s] of stickers.entries()) {
    assert.ok(apart(s, { x: 50, y: 50 }) > 20, s.content);
    for (const other of stickers.slice(0, i)) assert.ok(apart(s, other) > 20, `${s.content} on ${other.content}`);
  }
  assert.equal(new Set(stickers.map((s) => s.id)).size, stickers.length);
});

test('with every spot taken a sticker still does not cover another completely', () => {
  const stickers: ReturnType<typeof newSticker>[] = [];
  for (let i = 0; i < 12; i++) stickers.push(newSticker('🔥', stickers));
  assert.equal(new Set(stickers.map((s) => `${s.x} ${s.y}`)).size, stickers.length);
});

test('every emoji can be drawn on Windows 10, and none is taken for a label', () => {
  assert.deepEqual(EMOJI.filter((e) => /[\u{1FA70}-\u{1FAFF}]|\u200d/u.test(e)), []);
  assert.deepEqual(EMOJI.filter((e) => e in LABELS), []);
  assert.equal(new Set(EMOJI).size, EMOJI.length);
});

test('the preview has the shape of the print', () => {
  assert.equal(frameAspect({ category: 'strip' }), 1 / 3);
  assert.equal(frameAspect({ category: 'a4' }), 2480 / 3508);
  assert.equal(frameAspect({ category: '4r', aspectRatio: 0.7 }), 0.7);
  for (const f of FRAME_TEMPLATES) assert.ok(frameAspect(f) > 0);
});
