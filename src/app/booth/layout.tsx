import type { Viewport } from 'next';

/** The booth is a touch screen: no zoom and no text selection. */
export const viewport: Viewport = { maximumScale: 1, userScalable: false };

export default function BoothLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-stage text-stage-ink font-sans select-none touch-manipulation [scrollbar-color:#3f3f46_transparent]">{children}</div>;
}
