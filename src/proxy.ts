import { NextResponse, type NextRequest } from 'next/server';

const DEV = process.env.NODE_ENV !== 'production';

/**
 * Pages run only our own scripts, load no plugins, and cannot be framed elsewhere.
 * Inline scripts stay allowed because Next writes them into every page.
 * connect-src leaves https open: Firebase, Cloudinary and the guest CDN all live on changing hosts.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' blob: data: https: wss: http://localhost:8000 http://127.0.0.1:8000${DEV ? ' ws://localhost:*' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

/** Security headers on every page and route; no caching for /api and /dashboard. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();

  // Defense-in-depth HTTP security headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  response.headers.set('Content-Security-Policy', CSP);
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  // Allow camera for photobooth liveview, disallow microphone and geolocation
  response.headers.set(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(), display-capture=(self)'
  );

  // Prevent caching of sensitive API or Admin endpoints
  if (pathname.startsWith('/api') || pathname.startsWith('/dashboard')) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (images, audio, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|wav)$).*)',
  ],
};
