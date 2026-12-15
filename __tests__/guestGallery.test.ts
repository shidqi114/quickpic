import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guestSlides, isExpired, slideAt } from '../src/lib/guestGallery.ts';

test('slides: strip, poses, then GIF or video per boomerang', () => {
  const slides = guestSlides({
    id: 's1',
    createdAt: 0,
    compositeUrl: 'https://x/strip.jpg',
    rawPhotos: ['https://x/a.jpg', 'https://x/strip.jpg', 'data:image/png;base64,AA'],
    livePhotos: [{ gifUrl: 'https://x/l.gif', videoUrl: 'https://x/l.mp4' }, { videoUrl: 'https://x/m.webm' }],
  });
  assert.deepEqual(slides.map((s) => s.name), ['strip.jpg', 'pose-1.jpg', 'pose-3.png', 'live-1.gif', 'live-2.webm']);
  assert.equal(slides[4].kind, 'video');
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
