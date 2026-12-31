import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fillOrder } from '../src/lib/booth/frames.ts';
import { labelOf, LABELS } from '../src/lib/booth/stickers.ts';
import { HELD, labelThenNow, POSE_SECONDS, showsBoth, THEN_NOW } from '../src/lib/booth/thenNow.ts';
import { DEFAULT_BOOTH_CONFIG, toConfig } from '../src/lib/booth/settings.ts';
import { FRAME_TEMPLATES } from '../src/lib/constants.ts';
import type { SlotAdjustment, StickerItem } from '../src/types/photobooth.ts';

const win = (slotId: string, photoIndex: number, stickers?: StickerItem[]): SlotAdjustment => ({ slotId, photoIndex, filter: 'none', ...(stickers ? { stickers } : {}) });
const windows = (...photos: number[]) => Object.fromEntries(photos.map((p, i) => [`s${i + 1}`, win(`s${i + 1}`, p)]));
const words = (w: Record<string, SlotAdjustment>) => Object.values(w).map((s) => (s.stickers ?? []).map((x) => x.content).join());

describe('Then & now', () => {
  it('is off until an Owner or staff switch it on', () => {
    assert.equal(DEFAULT_BOOTH_CONFIG.thenNow, false);
    assert.equal(toConfig({ thenNow: { v: true, at: 1 } }).thenNow, true);
    assert.equal(toConfig({ thenNow: { v: 'yes', at: 1 } }).thenNow, false);
  });

  it('needs a frame with two windows, which every kind of print has', () => {
    const kinds = (list: typeof FRAME_TEMPLATES) => [...new Set(list.map((f) => f.category))];
    assert.deepEqual(kinds(FRAME_TEMPLATES.filter(showsBoth)), kinds(FRAME_TEMPLATES));
    assert.equal(FRAME_TEMPLATES.filter(showsBoth).some((f) => f.slots.length < 2), false);
  });

  it('labels the old photo and the first new one', () => {
    assert.deepEqual(words(labelThenNow(['s1', 's2', 's3'], windows(0, 1, 2), 'en')), ['THEN', 'NOW', '']);
    assert.deepEqual(words(labelThenNow(['s1', 's2', 's3'], windows(3, 0, 1), 'id')), ['KINI', 'DULU', '']);
  });

  it('labels only what is there', () => {
    assert.deepEqual(words(labelThenNow(['s1', 's2'], windows(1, 2), 'en')), ['NOW', '']);
    assert.deepEqual(words(labelThenNow(['s1', 's2'], windows(0, 0), 'en')), ['THEN', '']);
  });

  it('moves the labels along when the photos change places, and keeps the other stickers', () => {
    const star: StickerItem = { id: 'x', content: '🌟', x: 20, y: 20, scale: 1, rotation: 0 };
    const first = labelThenNow(['s1', 's2'], { s1: win('s1', 0, [star]), s2: win('s2', 1) }, 'en');
    const swapped = labelThenNow(['s1', 's2'], { s1: { ...first.s1, photoIndex: 1 }, s2: { ...first.s2, photoIndex: 0 } }, 'en');
    assert.deepEqual(words(swapped), ['🌟,NOW', 'THEN']);
  });

  it('has labels that print, but are not offered to other guests', () => {
    for (const word of Object.values(THEN_NOW).flat()) {
      assert.ok(labelOf(word), word);
      assert.equal(word in LABELS, false);
    }
  });

  it('leaves the old photo enough pixels, and the guest time to put it away', () => {
    // A webcam's 1080 lines, for a window of 1.56 inch on a strip with three.
    assert.ok((1080 * HELD) / 1.56 > 300);
    assert.ok(POSE_SECONDS >= 8);
  });
});

describe('Filling the windows', () => {
  it('goes in order, by chance, or with the sharpest', () => {
    assert.deepEqual(fillOrder('order', [0, 1, 2, 3], 3), [0, 1, 2, 3]);
    const falling = [0.9, 0.7, 0.5, 0.3].values();
    assert.deepEqual(fillOrder('shuffle', [0, 1, 2, 3], 3, { random: () => falling.next().value! }), [3, 2, 1, 0]);
    // The three sharpest, in the order they were taken.
    assert.deepEqual(fillOrder('sharpest', [0, 1, 2, 3], 3, { sharpest: [3, 0, 2, 1] }), [0, 2, 3]);
  });

  it('keeps an old photo in the first window', () => {
    const falling = [0.9, 0.5, 0.1].values();
    assert.deepEqual(fillOrder('shuffle', [0, 1, 2, 3], 3, { pinned: 1, random: () => falling.next().value! }), [0, 3, 2, 1]);
    assert.deepEqual(fillOrder('sharpest', [0, 1, 2, 3], 3, { pinned: 1, sharpest: [3, 2, 1] }), [0, 2, 3]);
  });

  it('never picks a photo that is not there', () => {
    assert.deepEqual(fillOrder('sharpest', [0, 2], 2, { sharpest: [1, 2, 0] }), [0, 2]);
    assert.deepEqual(fillOrder('order', [], 3), []);
  });
});
