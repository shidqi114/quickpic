import { NextResponse, type NextRequest } from 'next/server';
import { HOME_COOKIE } from '@/lib/booth/genuine';
import { BOOTH_PATH, isDesktopApp, isUnlisted } from '@/lib/routes';
import { mayLoadBooth, PASS_COOKIE } from '@/lib/server/boothPass';
import { boothSecret, keptCookie } from '@/lib/server/boothSecret';
import { pageRules } from '@/lib/server/pageRules';

const CSP = pageRules(process.env.NODE_ENV !== 'production');

if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && !boothSecret()) {
  console.warn('CLOUDINARY_API_SECRET is not set: everybody can load the code of the booth, and photos stay on it.');
}

/** What is at this address for this visitor. */
function open(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const at = (path: string) => new URL(path, request.url);
  if (pathname === '/' && isDesktopApp(request.headers.get('user-agent'))) return NextResponse.redirect(at(BOOTH_PATH));
  // The booth itself is one level down, and nobody has any business there.
  if (pathname.startsWith(`${BOOTH_PATH}/`)) return NextResponse.rewrite(at('/404'));
  if (pathname !== BOOTH_PATH || !mayLoadBooth(request.cookies.get(PASS_COOKIE)?.value, boothSecret(), Date.now())) return NextResponse.next();
  const booth = NextResponse.rewrite(at(`${BOOTH_PATH}/${process.env.BOOTH_ADDRESS}`));
  booth.cookies.set(HOME_COOKIE, '1', keptCookie(request));
  return booth;
}

/** Hands the booth to paired computers only. Security headers on every page and route; no caching for the apps and most of /api. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = open(request);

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

  // Prevent caching of sensitive API or Admin endpoints, and of /booth, which isn't the same for everybody.
  // An event's photos are.
  if ((pathname.startsWith('/api') && !pathname.startsWith('/api/event/')) || pathname.startsWith('/dashboard') || pathname.startsWith(BOOTH_PATH)) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except Next's own files, icons and the files in public/.
     * Pages have names in their address, so an ending such as .png does not make one a picture.
     */
    '/((?!_next/static/|_next/image|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png|sample-photo\\.svg|sample-strip\\.svg)$|fonts/|site/).*)',
  ],
};
