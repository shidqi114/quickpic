import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const load = createRequire(import.meta.url);
const { parseAppUrl, trustedOrigins, isTrustedUrl, pauses, escapeHtml } = load('../electron/policy.js');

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
  it('waits longer each time something keeps failing, and starts over after five quiet minutes', () => {
    let now = 0;
    const pause = pauses(() => now);
    const after = (ms: number) => ((now += ms), pause() / 1000);
    assert.deepEqual([0, 1000, 1000, 1000, 1000].map(after), [2, 5, 15, 60, 60]);
    assert.equal(after(4 * 60_000), 60);
    assert.equal(after(6 * 60_000), 2);
  });
  it('escapes setup page text', () => {
    assert.equal(escapeHtml('"><script>alert(1)</script>'), '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
