import { PAGES, type Lang } from '@/lib/site/pages';
import { Chapters, type Chapter } from './Chapters';
import { lead, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';
import { day } from './words';

const COPY = {
  en: { changed: (date: string) => `Last changed on ${date}`, contents: 'Contents' },
  id: { changed: (date: string) => `Terakhir diubah ${date}`, contents: 'Isi' },
};

/** The terms and the privacy policy: a short version on top, then numbered parts. */
export function LegalText({ page, lang, short, parts }: { page: 'terms' | 'privacy'; lang: Lang; short: string; parts: Chapter[] }) {
  const { name, updated } = PAGES[page];
  return (
    <SitePage page={page} lang={lang}>
      <section className={TONE.paper}>
        <div className={`${wide} pt-8 sm:pt-14 pb-20 sm:pb-32`}>
          <div className="grid gap-6 max-w-[60rem]">
            <h1 className={title.h1}>{name[lang]}</h1>
            <p className={`${lead} max-w-[46rem]`}>{short}</p>
            <p className="text-[1.1rem] text-muted">{COPY[lang].changed(day(updated, lang))}</p>
          </div>
          <div className="mt-14 sm:mt-20">
            <Chapters small label={COPY[lang].contents} items={parts} />
          </div>
        </div>
      </section>
    </SitePage>
  );
}
