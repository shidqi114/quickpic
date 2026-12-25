import type { Lang } from '@/lib/site/pages';

const LOCALE: Record<Lang, string> = { en: 'en-GB', id: 'id-ID' };

/** A calendar day (YYYY-MM-DD) as people write it. */
export const day = (date: string, lang: Lang) => new Date(`${date}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
