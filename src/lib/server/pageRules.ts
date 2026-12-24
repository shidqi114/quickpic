// What a page may load (its Content-Security-Policy).
// Pure module: unit tests import it directly.

/** The hardware daemon on the booth's own computer. The Canon's live view is a picture from it. */
const DAEMON = 'http://localhost:8000 http://127.0.0.1:8000';

/**
 * Pages run only our own scripts, load no plugins, and cannot be framed elsewhere.
 * Inline scripts stay allowed because Next writes them into every page.
 * connect-src leaves https open: Firebase, Cloudinary and the guest CDN all live on changing hosts.
 */
export const pageRules = (dev: boolean) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https: ${DAEMON}`,
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' blob: data: https: wss: ${DAEMON}${dev ? ' ws://localhost:*' : ''}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
