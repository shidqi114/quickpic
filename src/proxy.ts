import { NextResponse, type NextRequest } from 'next/server';
import { BOOTH_PATH, isDesktopApp, isUnlisted } from '@/lib/routes';
import { pageRules } from '@/lib/server/pageRules';

const CSP = pageRules(process.env.NODE_ENV !== 'production');

/** Security headers on every page and route; no caching for /api and /dashboard. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const toBooth = pathname === '/' && isDesktopApp(request.headers.get('user-agent'));
  const response = toBooth ? NextResponse.redirect(new URL(BOOTH_PATH, request.url)) : NextResponse.next();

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

  // A robots.txt block would keep search engines from reading this, and still let them list the address.
  if (isUnlisted(pathname)) response.headers.set('X-Robots-Tag', 'noindex');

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
