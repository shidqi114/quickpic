import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const load = createRequire(import.meta.url);
const { parseAppUrl, trustedOrigins, isTrustedUrl, pauses, escapeHtml } = load('../electron/policy.js');
const { renderSetupPage } = load('../electron/setup-page.js');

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

it('the setup page carries its font, keeps addresses harmless and tries again after a problem', () => {
  const first = renderSetupPage({ url: 'https://a.example/"><script>' });
  assert.match(first, /src: url\(data:font\/woff2;base64,/);
  assert.match(first, /value="https:\/\/a\.example\/&quot;&gt;&lt;script&gt;"/);
  assert.doesNotMatch(first, /setInterval/);
  const offline = renderSetupPage({ url: 'https://a.example', problem: 'Can’t reach <b>a.example</b>' });
  assert.match(offline, /Can’t reach &lt;b&gt;a\.example/);
  assert.match(offline, /retryLoad/);
  // Without a staff PIN yet, this is the only way out of the locked screen.
  for (const page of [first, offline]) assert.match(page, /<button id="exit" type="button">Hold to exit<\/button>/);
});
