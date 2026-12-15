import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionAssets, groupByDay, filterSessions, extOf, dayKey } from '../src/lib/dashboard/gallery.ts';
import { zipStore, crc32 } from '../src/lib/zip.ts';

const session = {
  id: 's1',
  createdAt: new Date(2026, 11, 14, 15, 0).getTime(),
  boothId: 'b1',
  compositeUrl: 'https://res.cloudinary.com/x/strip.png?v=1',
  rawPhotos: ['data:image/jpeg;base64,AAA', 'data:image/jpeg;base64,BBB', 'data:image/jpeg;base64,AAA'],
  livePhotos: [{ gifUrl: 'data:image/gif;base64,CCC', videoUrl: 'https://x/clip.webm' }],
};

test('every asset of a session is listed once', () => {
  assert.deepEqual(sessionAssets(session).map((a) => a.name), ['strip.png', 'pose-1.jpg', 'pose-2.jpg', 'live-1.gif', 'live-1-video.webm']);
});

test('extension falls back when the url has none', () => {
  assert.equal(extOf('https://x/abc', 'jpg'), 'jpg');
  assert.equal(extOf('https://x/a.JPEG', 'png'), 'jpg');
});

test('sessions group by day, newest first, and filter by booth', () => {
  const other = { ...session, id: 's2', boothId: 'b2', createdAt: session.createdAt - 86_400_000 };
  const groups = groupByDay([other, session]);
  assert.deepEqual(groups.map((g) => g.day), [dayKey(session.createdAt), dayKey(other.createdAt)]);
  assert.deepEqual(filterSessions([session, other], { boothId: 'b2' }).map((s) => s.id), ['s2']);
  assert.deepEqual(filterSessions([session, other], { day: dayKey(session.createdAt) }).map((s) => s.id), ['s1']);
});

test('zip holds every file with matching sizes and checksums', () => {
  const enc = new TextEncoder();
  const files = [
    { name: 'strip.png', data: enc.encode('strip-bytes') },
    { name: 'pose-1.jpg', data: enc.encode('pose') },
  ];
  const zip = zipStore(files);
  const v = new DataView(zip.buffer);
  const end = zip.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  assert.equal(v.getUint16(end + 10, true), 2);
  let at = v.getUint32(end + 16, true);
  const names: string[] = [];
  for (let i = 0; i < 2; i++) {
    assert.equal(v.getUint32(at, true), 0x02014b50);
    const len = v.getUint16(at + 28, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + len));
    const file = files.find((f) => f.name === name)!;
    assert.equal(v.getUint32(at + 16, true), crc32(file.data));
    assert.equal(v.getUint32(at + 24, true), file.data.length);
    names.push(name);
    at += 46 + len;
  }
  assert.deepEqual(names, ['strip.png', 'pose-1.jpg']);
  assert.equal(crc32(enc.encode('123456789')), 0xcbf43926);
});

import { dayCounts, monthGrid, filterSessions as filterS2, eventShareHref } from '../src/lib/dashboard/gallery.ts';
import { summarizeBypass, inRange } from '../src/lib/dashboard/bypassSummary.ts';

test('month grid starts on Monday and pads to whole weeks', () => {
  const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  assert.equal(g[0][0], null);
  assert.equal(g[0][1], '2026-12-01');
  assert.equal(g.flat().filter(Boolean).length, 31);
  assert.ok(g.every((w) => w.length === 7));
});

test('day counts only count the month asked for', () => {
  const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
  const c = dayCounts([{ id: 'a', createdAt: at(2026, 11, 3) }, { id: 'b', createdAt: at(2026, 11, 3) }, { id: 'c', createdAt: at(2026, 10, 30) }], 2026, 11);
  assert.deepEqual(c, { '2026-12-03': 2 });
});

test('consent filter keeps only sessions that agreed', () => {
  const list = [{ id: 'a', createdAt: 1, consent: { granted: true } }, { id: 'b', createdAt: 2, consent: { granted: false } }, { id: 'c', createdAt: 3 }];
  assert.deepEqual(filterS2(list, { consentOnly: true }).map((s) => s.id), ['a']);
  assert.equal(filterS2(list, {}).length, 3);
  assert.equal(eventShareHref('https://x.test', 'o 1', 'gala-2026'), 'https://x.test/e/o%201/gala-2026');
});

test('bypass totals by staff member, biggest first', () => {
  const t = summarizeBypass([{ at: 1, amount: 35000, by: 'rina' }, { at: 2, amount: 35000, by: 'dewa' }, { at: 3, amount: 70000, by: 'rina' }, { at: 4, amount: 10000 }]);
  assert.equal(t.count, 4);
  assert.equal(t.amount, 150000);
  assert.deepEqual(t.byStaff.map((s) => [s.by, s.count, s.amount]), [['rina', 2, 105000], ['dewa', 1, 35000], ['', 1, 10000]]);
});

test('date range is inclusive and open at either end', () => {
  const at = (d: number) => new Date(2026, 11, d, 12).getTime();
  const rows = [{ at: at(1) }, { at: at(5) }, { at: at(9) }];
  assert.equal(inRange(rows, '2026-12-05', '2026-12-09').length, 2);
  assert.equal(inRange(rows, '', '2026-12-05').length, 2);
  assert.equal(inRange(rows, '', '').length, 3);
});
