import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dashboardHref, galleryHref, guestGalleryUrl, isDesktopApp, isUnlisted } from '../src/lib/routes.ts';

describe('routes', () => {
  it('builds app paths', () => {
    assert.equal(dashboardHref('/vouchers'), '/dashboard/vouchers');
    assert.equal(galleryHref('abc'), '/g/abc');
  });

  it('builds the guest QR url with and without an image', () => {
    assert.equal(guestGalleryUrl('s1', undefined, 'https://x.app/'), 'https://x.app/g/s1');
    assert.equal(
      guestGalleryUrl('s1', 'https://res.cloudinary.com/a b.jpg', 'https://x.app'),
      'https://x.app/g/s1?img=https%3A%2F%2Fres.cloudinary.com%2Fa%20b.jpg'
    );
  });

  it('knows the desktop app from a browser', () => {
    assert.ok(isDesktopApp('Mozilla/5.0 Chrome/138 Electron/37.2.0 Safari/537.36'));
    assert.ok(!isDesktopApp('Mozilla/5.0 (iPhone) Safari/604.1'));
    assert.ok(!isDesktopApp(null));
  });

  it('keeps the apps and guest photos out of search engines, and nothing else', () => {
    for (const path of ['/booth', '/dashboard', '/dashboard/income', '/g/session_1', '/e/owner/event', '/api/upload']) assert.ok(isUnlisted(path), path);
    for (const path of ['/', '/id', '/equipment', '/guides/photobooth-equipment', '/l/kopi-sore']) assert.ok(!isUnlisted(path), path);
  });
});
