import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { trustedImageUrl } from '../src/lib/safeUrl.ts';

describe('trusted image addresses', () => {
  it('accepts the CDN and storage over https', () => {
    assert.ok(trustedImageUrl('https://res.cloudinary.com/x/image/upload/a.jpg'));
    assert.ok(trustedImageUrl('https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media'));
    assert.ok(trustedImageUrl('https://quickpic.firebasestorage.app/x.jpg'));
  });
  it('refuses everything else', () => {
    for (const bad of ['http://res.cloudinary.com/a.jpg', 'https://evil.example/a.jpg', 'https://res.cloudinary.com.evil.example/a.jpg', 'https://user@res.cloudinary.com/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'data:image/svg+xml;base64,AAAA', '', 'not a url'])
      assert.equal(trustedImageUrl(bad), '', bad);
  });
  it('allows small inline images only when asked', () => {
    assert.equal(trustedImageUrl('data:image/png;base64,AAAA', true), 'data:image/png;base64,AAAA');
    assert.equal(trustedImageUrl('data:image/svg+xml;base64,AAAA', true), '');
  });
});
