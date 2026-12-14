/**
 * One place for the three apps' paths and base URLs.
 *
 * Today all three run on one deployment, so the bases are empty and links stay
 * relative. To move an app to its own subdomain, set its NEXT_PUBLIC_*_URL.
 */

const trim = (url: string | undefined) => (url || '').trim().replace(/\/+$/, '');

export const BOOTH_PATH = '/booth';
export const DASHBOARD_PATH = '/dashboard';
export const GALLERY_PATH = '/g';

const BOOTH_BASE = trim(process.env.NEXT_PUBLIC_BOOTH_URL);
const DASHBOARD_BASE = trim(process.env.NEXT_PUBLIC_DASHBOARD_URL);

/** Public origin for guest QR links; never localhost, since phones open it. */
export const PUBLIC_GALLERY_ORIGIN = trim(
  process.env.NEXT_PUBLIC_PUBLIC_GALLERY_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://quickpic-olive.vercel.app'
);

export function boothHref(path = ''): string {
  return `${BOOTH_BASE}${BOOTH_PATH}${path}`;
}

export function dashboardHref(path = ''): string {
  return `${DASHBOARD_BASE}${DASHBOARD_PATH}${path}`;
}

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
