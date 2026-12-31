// Pairs this computer through the browser in which its Owner uses the dashboard, so nobody types a code.
// A web page can't reach the app by itself. So the app listens for a while, on this computer only, and opens
// the browser at itself; that goes on to the dashboard, which comes back with a pairing code.
// Needs no Electron: tests require it directly.
const http = require('http');
const crypto = require('crypto');

const PAIR_PAGE = '/dashboard/photobox/pair';
const PHOTOBOXES = '/dashboard/photobox';

/**
 * Starts listening. `url` is for the browser. `code` comes once the dashboard has brought it, or is null after `close()`.
 * @param {string} site The website's origin.
 * @returns {Promise<{ url: string, code: Promise<string | null>, close: () => void }>}
 */
function listenForCode(site) {
  // Only the page that we opened knows it, so no other website can hand this photobox a code of its own.
  const state = crypto.randomBytes(16).toString('hex');
  let done;
  const code = new Promise((resolve) => (done = resolve));

  const server = http.createServer((req, res) => {
    const { port } = server.address();
    const host = `127.0.0.1:${port}`;
    const answer = (status, headers = {}, body = '') => {
      res.writeHead(status, { 'Cache-Control': 'no-store', Connection: 'close', ...headers });
      res.end(body);
    };
    // Another website could give this computer's address a name of its own.
    if (req.method !== 'GET' || req.headers.host !== host || !URL.canParse(req.url, `http://${host}`)) return answer(404);
    const { pathname, searchParams } = new URL(req.url, `http://${host}`);

    if (pathname === '/') {
      // A page and no redirect: the dashboard sees that it was opened from this computer, and asks nothing.
      const next = JSON.stringify(`${site}${PAIR_PAGE}#port=${port}&state=${state}`);
      return answer(200, { 'Content-Type': 'text/html; charset=utf-8' }, `<!DOCTYPE html><title>QuickPic</title><script>location.replace(${next})</script>`);
    }
    const found = searchParams.get('code') ?? '';
    if (pathname !== '/code' || searchParams.get('state') !== state || !/^\d{10}$/.test(found)) return answer(404);
    answer(302, { Location: `${site}${PHOTOBOXES}` });
    done(found);
    server.close();
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/`,
        code,
        close: () => {
          done(null);
          server.close();
        },
      });
    });
  });
}

module.exports = { listenForCode };
