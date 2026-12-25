// What search engines and link previews are told about each page.
// Pure module: unit tests import it directly.
import type { Metadata } from 'next';
import { SITE_ORIGIN } from '../routes.ts';
import { GITHUB, LANGS, otherLang, PAGES, pathOf, type Lang, type PageKey } from './pages.ts';

const NAME = 'QuickPic';
const LOCALE: Record<Lang, string> = { en: 'en_US', id: 'id_ID' };
const SHARE_ALT: Record<Lang, string> = {
  en: 'QuickPic: run a photobooth from your laptop. Beside it, a strip of four drawn photos.',
  id: 'QuickPic: jalankan photobooth dari laptop Anda. Di sampingnya, strip berisi empat foto gambar.',
};

/** For every page of the website. */
export const siteMeta: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  applicationName: NAME,
  // Set once Google Search Console gives a code.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};

export const absolute = (path: string) => new URL(path, SITE_ORIGIN).toString();

/** The same page in each language. Search engines send people who read neither to English. */
export const languagesOf = (key: PageKey) =>
  Object.fromEntries([...LANGS.map((lang) => [lang, absolute(pathOf(key, lang))]), ['x-default', absolute(pathOf(key, 'en'))]]) as Record<Lang | 'x-default', string>;

export function pageMeta(key: PageKey, lang: Lang): Metadata {
  const { title, description } = PAGES[key];
  return {
    title: title[lang],
    description: description[lang],
    alternates: { canonical: absolute(pathOf(key, lang)), languages: languagesOf(key) },
    openGraph: {
      type: 'website',
      siteName: NAME,
      title: title[lang],
      description: description[lang],
      url: absolute(pathOf(key, lang)),
      locale: LOCALE[lang],
      alternateLocale: LOCALE[otherLang(lang)],
      images: [{ url: `/site/share-${lang}.png`, width: 1200, height: 630, alt: SHARE_ALT[lang] }],
    },
    twitter: { card: 'summary_large_image' },
  };
}

const MAKER = { '@type': 'Organization', '@id': `${SITE_ORIGIN}/#maker`, name: NAME, url: `${SITE_ORIGIN}/`, logo: `${SITE_ORIGIN}/site/logo.png`, sameAs: [GITHUB] };

/** What the home page says to search engines about the site, who makes it, and the app. */
export const homeFacts = (lang: Lang) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE_ORIGIN}/#site`, name: NAME, alternateName: ['QuickPic Photobooth'], url: `${SITE_ORIGIN}/`, inLanguage: LANGS, publisher: { '@id': MAKER['@id'] } },
    MAKER,
    {
      '@type': 'SoftwareApplication',
      name: NAME,
      description: PAGES.home.description[lang],
      url: absolute(pathOf('home', lang)),
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Windows 10, Windows 11, macOS 13',
      downloadUrl: absolute(pathOf('download', lang)),
      screenshot: `${SITE_ORIGIN}/site/screens/${lang}/start-1600.webp`,
      inLanguage: LANGS,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'IDR' },
      publisher: { '@id': MAKER['@id'] },
    },
  ],
});

/** Where a page stands on the site, and for a guide, that it is an article. */
export const pageFacts = (key: PageKey, lang: Lang, article: boolean) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [(['home', NAME] as const), ([key, PAGES[key].name[lang]] as const)].map(([k, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(pathOf(k, lang)) })),
    },
    ...(article
      ? [
          {
            '@type': 'Article',
            headline: PAGES[key].name[lang],
            description: PAGES[key].description[lang],
            inLanguage: lang,
            datePublished: PAGES[key].updated,
            dateModified: PAGES[key].updated,
            image: `${SITE_ORIGIN}/site/share-${lang}.png`,
            mainEntityOfPage: absolute(pathOf(key, lang)),
            author: MAKER,
            publisher: MAKER,
          },
        ]
      : []),
  ],
});
