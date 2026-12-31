import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mayLoadBooth, PASS_MS, passTime, readPass, SHORT_PASS_MS, writePass } from '../src/lib/server/boothPass.ts';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const good = writePass(NOW + DAY, 'secret');

describe('the pass that opens the booth', () => {
  it('counts until its time is over', () => {
    assert.ok(mayLoadBooth(good, 'secret', NOW));
    assert.ok(!mayLoadBooth(good, 'secret', NOW + DAY));
    assert.equal(readPass(good, 'secret'), NOW + DAY);
  });

  it("can't be made up or stretched", () => {
    const [until, mark] = good.split('.');
    for (const pass of [undefined, '', 'x', '1', until, `${until}.`, `.${mark}`, `${Number(until) + DAY}.${mark}`, `0${until}.${mark}`, `${good}x`, `${good}.x`, `${until}.${'A'.repeat(43)}`, writePass(NOW + DAY, 'other'), writePass(NOW + DAY, '')]) {
      assert.ok(!mayLoadBooth(pass, 'secret', NOW), String(pass));
    }
  });

  it('is not needed where nothing can be signed, as in the demo', () => {
    assert.ok(mayLoadBooth(undefined, undefined, NOW));
    assert.ok(mayLoadBooth(undefined, '', NOW));
  });

  it('is not signed with the secret itself, which belongs to Cloudinary', async () => {
    const { createHmac } = await import('node:crypto');
    const [until, mark] = good.split('.');
    assert.notEqual(mark, createHmac('sha256', 'secret').update(until).digest('base64url'));
  });
});

describe('who gets a pass', () => {
  const today = NOW - 60_000;
  const longAgo = NOW - 40 * DAY;

  it('a paired photobox, and nobody else', () => {
    assert.equal(passTime(true, false, today, NOW), PASS_MS);
    assert.equal(passTime(false, false, today, NOW), 0);
  });

  it('not one that was unpaired, whatever it had before', () => assert.equal(passTime(false, true, longAgo, NOW), 0));

  it('without an answer from the cloud: a computer that was a photobox before, for a day', () => {
    assert.equal(passTime(undefined, true, today, NOW), SHORT_PASS_MS);
    assert.equal(passTime(undefined, false, longAgo, NOW), SHORT_PASS_MS);
    assert.equal(passTime(undefined, false, today, NOW), 0);
  });
});
