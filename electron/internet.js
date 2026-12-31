// Why the website can't be reached. What a person can do about it is another thing each time.
// Needs no Electron: tests require it directly.
const http = require('http');

/** Asks the website's address without encryption: that gets an answer where a secure one is refused. Null without one. */
function askPlainly(host, port = 80, patience = 5_000) {
  return new Promise((resolve) => {
    const req = http.get({ host, port, path: '/', timeout: patience, headers: { Connection: 'close' } }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, location: res.headers.location ?? '' });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

/** Our website sends everybody on to its secure address. Any other answer comes from somebody in between. */
function isOurs({ status, location }, host) {
  if (status < 300 || status >= 400 || !URL.canParse(location)) return false;
  const { protocol, hostname } = new URL(location);
  return protocol === 'https:' && hostname === host;
}

/**
 * 'offline': nothing answers. 'signin': a Wi-Fi that wants a sign-in first, as in hotels and malls. 'clock': this
 * computer's date is wrong, and then no secure page opens. 'site': there is internet, but QuickPic doesn't answer.
 * @param {string} url The website.
 * @param {string} error What the browser said, such as "net::ERR_CERT_DATE_INVALID".
 */
async function whyNot(url, error = '', ask = askPlainly) {
  if (error.includes('ERR_CERT_DATE_INVALID')) return 'clock';
  const { hostname } = new URL(url);
  const answer = await ask(hostname);
  if (!answer) return 'offline';
  return isOurs(answer, hostname) ? 'site' : 'signin';
}

module.exports = { whyNot, askPlainly };
