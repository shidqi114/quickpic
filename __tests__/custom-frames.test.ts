import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { groupNames, mergeFrames, newSlot, regroup, snapSlot, toOwnerFrame } from '../src/lib/booth/customFrames.ts';
import { frameCategories, framesIn } from '../src/lib/booth/frames.ts';

const slot = { id: 's1', x: 20, y: 20, width: 40, height: 20, aspectRatio: 4 / 3 };

describe('Owner frames', () => {
  it('reads a stored frame and drops broken ones', () => {
    const ok = toOwnerFrame({ id: 'f1', ownerId: 'u1', name: 'Gold', group: 'Wedding', overlayPngUrl: 'data:x', slots: [slot] });
    assert.equal(ok?.slotCount, 1);
    assert.equal(ok?.group, 'Wedding');
    assert.equal(ok?.includeText, false);
    assert.equal(toOwnerFrame({ id: 'f2', ownerId: 'u1', overlayPngUrl: 'x', slots: [] }), null);
    assert.equal(toOwnerFrame({ id: 'f3', slots: [slot], overlayPngUrl: 'x' }), null);
  });

  it('puts owner frames first, newest first, without duplicates', () => {
    const presets = [{ id: 'p1' }, { id: 'p2' }];
    const mine = [{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 2 }];
    assert.deepEqual(mergeFrames(presets, mine).map((f) => f.id), ['b', 'a', 'p1', 'p2']);
  });

  it('shows owner categories as picker tabs', () => {
    const frames = [{ id: 'a', category: 'strip', group: 'Wedding', slots: [] }, { id: 'b', category: 'strip', slots: [] }];
    assert.deepEqual(frameCategories(frames), ['Wedding', 'strip']);
    assert.deepEqual(framesIn(frames, 'Wedding').map((f) => f.id), ['a']);
  });

  it('lists, renames and deletes categories', () => {
    const frames = [{ group: 'B' }, { group: 'A' }, {}];
    assert.deepEqual(groupNames(frames, ['Empty', 'A']), ['Empty', 'A', 'B']);
    assert.deepEqual(regroup([{ id: 1, group: 'A' }, { id: 2, group: 'B' }], 'A', 'C'), [{ id: 1, group: 'C' }]);
    assert.deepEqual(regroup([{ group: 'A' }], 'A'), [{ group: undefined }]);
  });
});

describe('Frame builder snapping', () => {
  it('snaps to the vertical centre', () => {
    const r = snapSlot(slot, { x: 31 });
    assert.equal(r.slot.x, 30);
    assert.equal(r.guides.verticalCenter, true);
  });
  it('snaps to the left margin and the top margin', () => {
    const r = snapSlot(slot, { x: 9.5, y: 6 });
    assert.equal(r.slot.x, 8);
    assert.equal(r.slot.y, 5);
    assert.ok(r.guides.leftEdge && r.guides.topEdge);
  });
  it('keeps the slot inside the frame and does not snap on resize', () => {
    const r = snapSlot(slot, { x: 90 });
    assert.equal(r.slot.x, 60);
    const s = snapSlot(slot, { width: 59 });
    assert.equal(s.slot.width, 59);
    assert.deepEqual(s.guides, {});
  });
  it('adds a slot under the last one', () => {
    assert.equal(newSlot([slot], 1).y, 42);
  });
});
