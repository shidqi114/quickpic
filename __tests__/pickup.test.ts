import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CODE_LENGTH, makePickup, pickupCode, pickupNews, pickupState, spacedCode, toPickup } from '../src/lib/booth/pickup.ts';
import { failedPrints, recordPickup, recordPrint, toldPickups } from '../src/lib/booth/sessionNotes.ts';

const DAY = 24 * 3_600_000;
const NOW = 1_800_000_000_000;
const A = { ownerId: 'o1', boothId: 'a' };
const mall = { mode: 'regular', retentionDays: 90 } as const;
const wedding = { mode: 'event', retentionDays: 90 } as const;
const session = (n: number) => `session_${String(n).padStart(32, '0')}`;

describe('The code of a failed print', () => {
  it('has eight digits, always the same for a session', () => {
    for (const id of ['session_6f1d2c', 'S', '', session(7)]) {
      assert.match(pickupCode(id), /^\d{8}$/);
      assert.equal(pickupCode(id), pickupCode(id));
    }
    assert.equal(CODE_LENGTH, 8);
  });

  it('differs between sessions, also when only one letter of the id does', () => {
    const codes = new Set(Array.from({ length: 20_000 }, () => pickupCode(`session_${crypto.randomUUID().replace(/-/g, '')}`)));
    // By chance two of 20,000 share one: a hundred million codes, two hundred million pairs.
    assert.ok(codes.size > 19_980, String(codes.size));
    assert.notEqual(pickupCode(session(1)), pickupCode(session(2)));
  });

  it('is written in two halves', () => assert.equal(spacedCode('12345678'), '1234 5678'));
});

describe('Where and how long a code works', () => {
  const at = (p: ReturnType<typeof makePickup>, boothId: string, mode: 'regular' | 'event', now = NOW) => pickupState(p, { boothId, mode }, now);

  it('works on all paid booths of the Owner for 30 days', () => {
    const p = makePickup(A, mall, { id: session(1), prints: 2, open: true }, NOW);
    assert.deepEqual([p.code, p.prints, p.until], [pickupCode(session(1)), 2, NOW + 30 * DAY]);
    assert.equal(at(p, 'a', 'regular'), 'ready');
    assert.equal(at(p, 'b', 'regular'), 'ready');
    assert.equal(at(p, 'b', 'regular', NOW + 31 * DAY), 'old');
    // Not at somebody's wedding.
    assert.equal(at(p, 'b', 'event'), 'elsewhere');
  });

  it('stays with the booth of a private event, for a day', () => {
    const p = makePickup(A, wedding, { id: session(1), prints: 1, open: true }, NOW);
    assert.equal(at(p, 'a', 'event'), 'ready');
    assert.equal(at(p, 'b', 'event'), 'elsewhere');
    assert.equal(at(p, 'b', 'regular'), 'elsewhere');
    assert.equal(p.until, NOW + DAY);
  });

  it('ends when the photo is deleted', () => {
    assert.equal(makePickup(A, { mode: 'regular', retentionDays: 7 }, { id: session(1), prints: 1, open: true }, NOW).until, NOW + 7 * DAY);
  });

  it('works once', () => {
    const p = makePickup(A, mall, { id: session(1), prints: 1, open: false }, NOW);
    assert.equal(at(p, 'a', 'regular'), 'used');
  });

  it('reads a record that anyone may have written', () => {
    assert.deepEqual(toPickup({ id: 'x', code: 5, prints: -1, anywhere: 'yes', open: 1, until: 'never' }), {
      id: 'x', ownerId: '', boothId: '', code: '', prints: 0, anywhere: false, open: false, at: 0, until: 0,
    });
  });
});

describe('What a booth tells the others', () => {
  const memory = () => {
    const v = new Map<string, string>();
    return { getItem: (k: string) => v.get(k) ?? null, setItem: (k: string, x: string) => void v.set(k, x) };
  };
  /** Tells the news, as the booth does. */
  const tell = (s: ReturnType<typeof memory>, printable = (_: string) => true) => {
    const news = pickupNews(failedPrints(s), toldPickups(s), printable);
    for (const n of news) recordPickup(n.id, n.open ? n.prints : null, s);
    return news;
  };

  it('a failed print once, and again when it came out after all', () => {
    const s = memory();
    recordPrint('x', false, 2, s);
    assert.deepEqual(tell(s), [{ id: 'x', prints: 2, open: true }]);
    assert.deepEqual(tell(s), []);
    recordPrint('x', true, 2, s);
    assert.deepEqual(tell(s), [{ id: 'x', prints: 2, open: false }]);
    assert.deepEqual(tell(s), []);
  });

  it('nothing about old notes of sessions that are gone', () => {
    const s = memory();
    recordPrint('old', false, 1, s);
    assert.deepEqual(tell(s, () => false), []);
    // Written by an app that didn't note how many.
    recordPrint('older', false, 0, s);
    assert.deepEqual(tell(s), [{ id: 'old', prints: 1, open: true }]);
  });

  it('a print that it took from another booth and that failed here too, also after a power cut', () => {
    const s = memory();
    recordPickup('y', 0, s);
    recordPrint('y', false, 1, s);
    // The session itself was never on this computer.
    assert.deepEqual(tell(s, () => false), [{ id: 'y', prints: 1, open: true }]);
  });

  it('that it printed one it took', () => {
    const s = memory();
    recordPickup('y', 0, s);
    recordPrint('y', false, 1, s);
    recordPrint('y', true, 1, s);
    recordPickup('y', 1, s);
    assert.deepEqual(tell(s), [{ id: 'y', prints: 1, open: false }]);
  });
});
