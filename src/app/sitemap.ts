import type { MetadataRoute } from 'next';
import { absolute, languagesOf } from '@/lib/site/meta';
import { LANGS, PAGE_KEYS, PAGES, pathOf } from '@/lib/site/pages';

/** Every page of the website, in each language, with a link to the other one. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGE_KEYS.flatMap((key) =>
    LANGS.map((lang) => ({ url: absolute(pathOf(key, lang)), lastModified: PAGES[key].updated, alternates: { languages: languagesOf(key) } }))
  );
}
