import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fillSlotDefaults, takenShots, timeoutConsent } from '../src/lib/booth/timeout.ts';

describe('Session timeout defaults', () => {
  it('lists taken shots in order', () => {
    assert.deepEqual(takenShots(['a', null, 'c', '']), [0, 2]);
  });

  it('fills unset slots with shots in order and the Original filter', () => {
    const out = fillSlotDefaults(['s1', 's2', 's3'], ['a', 'b', null]);
    assert.deepEqual(
      ['s1', 's2', 's3'].map((id) => out[id].photoIndex),
      [0, 1, 0]
    );
    assert.equal(out.s1.filter, 'none');
  });

  it('keeps picks the guest made and repairs ones pointing at empty shots', () => {
    const stickers = [{ id: 'k1', content: 'BFF', x: 50, y: 50, scale: 1, rotation: 0 }];
    const out = fillSlotDefaults(['s1', 's2'], ['a', null, 'c'], {
      s1: { slotId: 's1', photoIndex: 2, filter: 'bw', stickers },
      s2: { slotId: 's2', photoIndex: 1, filter: 'warm' },
    });
    assert.equal(out.s1.photoIndex, 2);
    assert.equal(out.s1.filter, 'bw');
    assert.equal(out.s1.stickers, stickers);
    assert.equal(out.s2.photoIndex, 2);
    assert.equal(out.s2.filter, 'warm');
  });

  it('still maps every slot when no shot was taken', () => {
    const out = fillSlotDefaults(['s1', 's2'], [null, null]);
    assert.equal(out.s2.photoIndex, 0);
  });

  it('treats no answer as no consent', () => {
    assert.deepEqual(timeoutConsent(5), { granted: false, timestamp: 5 });
  });
});
