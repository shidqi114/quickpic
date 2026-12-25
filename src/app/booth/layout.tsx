import type { Viewport } from 'next';

/** The booth is a touch screen: no zoom. */
export const viewport: Viewport = { maximumScale: 1, userScalable: false };

export default function BoothLayout({ children }: { children: React.ReactNode }) {
  return children;
}
