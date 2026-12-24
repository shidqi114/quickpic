import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeBypass } from '../src/lib/dashboard/bypassSummary.ts';
import { dayCounts, eventShareHref, extOf, filterSessions, groupByDay, monthGrid, sessionAssets, smallPicture } from '../src/lib/dashboard/gallery.ts';
import { dayKey } from '../src/lib/day.ts';
import { crc32, zipStore } from '../src/lib/zip.ts';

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

test('month grid starts on Monday and pads to whole weeks', () => {
  const g = monthGrid('2026-12'); // starts on a Tuesday
  assert.equal(g[0][0], null);
  assert.equal(g[0][1], '2026-12-01');
  assert.equal(g.flat().filter(Boolean).length, 31);
  assert.ok(g.every((w) => w.length === 7));
  assert.equal(monthGrid('2027-02').flat().filter(Boolean).length, 28);
});

test('sessions are counted per day', () => {
  const at = (m: number, d: number) => new Date(2026, m, d, 12).getTime();
  const c = dayCounts([{ id: 'a', createdAt: at(11, 3) }, { id: 'b', createdAt: at(11, 3) }, { id: 'c', createdAt: at(10, 30) }]);
  assert.deepEqual([...c], [['2026-12-03', 2], ['2026-11-30', 1]]);
});

test('small pictures come from Cloudinary only', () => {
  assert.equal(smallPicture('https://res.cloudinary.com/x/image/upload/v1/strip.jpg', 400), 'https://res.cloudinary.com/x/image/upload/c_limit,w_400,q_auto,f_auto/v1/strip.jpg');
  for (const url of ['data:image/jpeg;base64,AAA', 'https://x.test/image/upload/a.jpg', 'https://res.cloudinary.com/x/video/upload/a.mp4']) assert.equal(smallPicture(url, 400), url);
});

test('consent filter keeps only sessions that agreed', () => {
  const list = [{ id: 'a', createdAt: 1, consent: { granted: true } }, { id: 'b', createdAt: 2, consent: { granted: false } }, { id: 'c', createdAt: 3 }];
  assert.deepEqual(filterSessions(list, { consentOnly: true }).map((s) => s.id), ['a']);
  assert.equal(filterSessions(list, {}).length, 3);
  assert.equal(eventShareHref('https://x.test', 'o 1', 'gala-2026'), 'https://x.test/e/o%201/gala-2026');
});

test('bypass totals per user, biggest first', () => {
  const t = summarizeBypass([{ amount: 35000, by: 'rina' }, { amount: 35000, by: 'dewa' }, { amount: 70000, by: 'rina' }, { amount: 10000 }]);
  assert.equal(t.count, 4);
  assert.equal(t.amount, 150000);
  assert.deepEqual(t.byUser.map((u) => [u.by, u.count, u.amount]), [['rina', 2, 105000], ['dewa', 1, 35000], ['', 1, 10000]]);
});
