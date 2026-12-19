import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { parseAppUrl, trustedOrigins, isTrustedUrl, escapeHtml } = createRequire(import.meta.url)('../electron/policy.js');

describe('kiosk window policy', () => {
  it('accepts https sites and this computer, nothing else', () => {
    assert.equal(parseAppUrl('quickpic-olive.vercel.app'), 'https://quickpic-olive.vercel.app/');
    assert.equal(parseAppUrl('http://localhost:3000'), 'http://localhost:3000/');
    for (const bad of ['http://evil.example', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://user:pw@evil.example', 'ftp://x', '', '   ', 42])
      assert.equal(parseAppUrl(bad as string), null, String(bad));
  });
  it('trusts the saved site, and the dev server only unpackaged', () => {
    const site = trustedOrigins('https://quickpic-olive.vercel.app/booth', true);
    assert.ok(isTrustedUrl('https://quickpic-olive.vercel.app/dashboard', site));
    assert.ok(!isTrustedUrl('http://localhost:3000/booth', site));
    assert.ok(isTrustedUrl('http://localhost:3000/booth', trustedOrigins('https://x.example', false)));
    assert.ok(!isTrustedUrl('https://quickpic-olive.vercel.app.evil.example/', site));
    assert.ok(!isTrustedUrl('data:text/html,hi', site));
    assert.ok(!isTrustedUrl('not a url', site));
  });
  it('escapes setup page text', () => {
    assert.equal(escapeHtml('"><script>alert(1)</script>'), '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
