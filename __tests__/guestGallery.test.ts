import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guestSlides, isExpired, linkedStrip, slideAt } from '../src/lib/guestGallery.ts';

test('slides: strip, poses, then the clips', () => {
  const slides = guestSlides({
    id: 's1',
    createdAt: 0,
    compositeUrl: 'https://x/strip.jpg',
    rawPhotos: ['https://x/a.jpg', 'https://x/strip.jpg', 'data:image/png;base64,AA'],
    livePhotos: [{ gifUrl: 'https://x/l.gif', videoUrl: 'https://x/l.mp4' }, { videoUrl: 'https://x/m.webm' }],
  });
  assert.deepEqual(slides.map((s) => s.name), ['strip.jpg', 'pose-1.jpg', 'pose-3.png', 'live-1.gif', 'live-2.webm']);
  assert.deepEqual(slides.map((s) => s.kind), ['image', 'image', 'image', 'image', 'video']);
});

test('a clip that is online plays as a video, whichever field has its address', () => {
  const clip = 'https://res.cloudinary.com/x/video/upload/v1/s/live-02.webm';
  const [, , last] = guestSlides({ id: 's1', createdAt: 0, rawPhotos: ['https://x/a.jpg', 'https://x/b.jpg'], livePhotos: [{ photoIndex: 1, gifUrl: clip, videoUrl: clip }] });
  assert.deepEqual(last, { url: clip, kind: 'video', name: 'live-1.webm', still: 'https://x/b.jpg' });
});

test('a guest\'s link shows only the strip of its own session, in our own storage', () => {
  const strip = 'https://res.cloudinary.com/ours/image/upload/v17/quickpic/o1/ev/session_ab/strip';
  assert.equal(linkedStrip(strip, 'session_ab', 'ours'), strip);
  assert.equal(linkedStrip(`${strip}.png`, 'session_ab', 'ours'), `${strip}.png`);
  for (const [bad, why] of [
    [strip.replace('ours', 'theirs'), 'another account'],
    [strip.replace('session_ab', 'session_cd'), 'another session'],
    [strip.replace('strip', 'shot-01'), 'another file'],
    [strip.replace('res.cloudinary.com', 'evil.example'), 'another site'],
    ['javascript:alert(1)//res.cloudinary.com/ours/x/session_ab/strip', 'a script'],
    ['', 'nothing'],
    [null, 'no address'],
  ] as const) assert.equal(linkedStrip(bad, 'session_ab', 'ours'), '', why);
  assert.equal(linkedStrip(strip, 'session_ab', ''), '');
});

test('expiry', () => {
  assert.equal(isExpired({ expiresAt: 100 }, 200), true);
  assert.equal(isExpired({ expiresAt: 300 }, 200), false);
  assert.equal(isExpired({}, 200), false);
});

test('slide index from scroll position', () => {
  assert.equal(slideAt(0, 400, 5), 0);
  assert.equal(slideAt(590, 400, 5), 1);
  assert.equal(slideAt(5000, 400, 5), 4);
  assert.equal(slideAt(10, 0, 5), 0);
});
