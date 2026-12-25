import { preload } from 'react-dom';
import type { Lang } from '@/lib/site/pages';
import '../../app/globals.css';
import styles from './site.module.css';

/** The outermost shell of the website in one language. The app has its own, in app/(app)/layout.tsx. */
export function SiteHtml({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  preload('/fonts/bricolage-grotesque.woff2', { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <html lang={lang} className="antialiased">
      <body className={`bg-paper text-ink ${styles.site}`}>{children}</body>
    </html>
  );
}
