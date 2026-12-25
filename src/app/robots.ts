import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/site/meta';

/** The apps and guest photos are kept out by a header in proxy.ts, which search engines can only read if they may open the page. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: absolute('/sitemap.xml') };
}
