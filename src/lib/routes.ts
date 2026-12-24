/**
 * One place for the three apps' paths and base URLs.
 *
 * Today all three run on one deployment, so links stay relative. To move the
 * dashboard to its own subdomain, set NEXT_PUBLIC_DASHBOARD_URL.
 */

const trim = (url: string | undefined) => (url || '').trim().replace(/\/+$/, '');

export const BOOTH_PATH = '/booth';
export const DASHBOARD_PATH = '/dashboard';
export const GALLERY_PATH = '/g';

const DASHBOARD_BASE = trim(process.env.NEXT_PUBLIC_DASHBOARD_URL);

/** Public origin for guest QR links; never localhost, since phones open it. */
export const PUBLIC_GALLERY_ORIGIN = trim(
  process.env.NEXT_PUBLIC_PUBLIC_GALLERY_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://quickpic-olive.vercel.app'
);

export function dashboardHref(path = ''): string {
  return `${DASHBOARD_BASE}${DASHBOARD_PATH}${path}`;
}

/** The Users page inside the dashboard, opened on one Role. */
export const usersPath = (role: string | null) => (role ? `/users?role=${encodeURIComponent(role)}` : '/users');

/** Relative link to a session's gallery, for use inside the apps. */
export function galleryHref(sessionId: string): string {
  return `${GALLERY_PATH}/${encodeURIComponent(sessionId)}`;
}

/** Absolute gallery URL for the guest QR code. */
export function guestGalleryUrl(sessionId: string, imageUrl?: string, origin = PUBLIC_GALLERY_ORIGIN): string {
  const base = `${trim(origin)}${galleryHref(sessionId)}`;
  return imageUrl ? `${base}?img=${encodeURIComponent(imageUrl)}` : base;
}

/** Where `/` sends a visitor: the kiosk app opens the booth, a browser the dashboard. */
export function rootTarget(userAgent: string | null | undefined): string {
  return /Electron/i.test(userAgent || '') ? BOOTH_PATH : DASHBOARD_PATH;
}
