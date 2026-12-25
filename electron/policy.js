// Which pages the kiosk window may show and trust. Pure: tests require it directly.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/** Normalizes a typed address; only https, or http on this computer. Returns null otherwise. */
function parseAppUrl(raw) {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  if (!text || text.length > 300) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) return url.toString();
  } catch {
    /* not a URL */
  }
  return null;
}

/** The pages we trust: the saved site, and the dev server only while developing. */
function trustedOrigins(appUrl, packaged) {
  const out = new Set();
  try {
    if (appUrl) out.add(new URL(appUrl).origin);
  } catch {
    /* ignore */
  }
  if (!packaged) out.add('http://localhost:3000');
  return out;
}

function isTrustedUrl(url, origins) {
  try {
    return origins.has(new URL(url).origin);
  } catch {
    return false;
  }
}

/**
 * How long to wait before something that failed is started again: 2 seconds at first, up to a minute
 * when it keeps failing. Five quiet minutes start the count over.
 */
function pauses(clock = Date.now) {
  const steps = [2_000, 5_000, 15_000, 60_000];
  let tries = 0;
  let last = -Infinity;
  return () => {
    tries = clock() - last > 5 * 60_000 ? 0 : Math.min(tries + 1, steps.length - 1);
    last = clock();
    return steps[tries];
  };
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);

module.exports = { parseAppUrl, trustedOrigins, isTrustedUrl, pauses, escapeHtml };
