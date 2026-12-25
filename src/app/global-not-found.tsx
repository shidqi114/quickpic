import type { Metadata } from 'next';
import { LinkButton, title, wide } from '@/components/site/parts';
import { SiteHtml } from '@/components/site/SiteHtml';
import { LANGS, pathOf } from '@/lib/site/pages';

export const metadata: Metadata = { title: '404 - QuickPic' };

const COPY = {
  en: { headline: 'This page isn’t here', home: 'Go to the home page' },
  id: { headline: 'Halaman ini tidak ada', home: 'Buka halaman utama' },
};

/** For an address that doesn't exist. It can't know the reader's language, so it speaks both. */
export default function NotFound() {
  return (
    <SiteHtml lang="en">
      <main className="min-h-dvh grid bg-accent text-white overflow-clip">
        <div className={`${wide} py-16 grid gap-x-16 gap-y-14 items-center md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
          <div className="grid gap-14">
            {LANGS.map((lang) => (
              <div key={lang} lang={lang} className="grid gap-6 justify-items-start">
                {lang === 'en' ? <h1 className={title.h1}>{COPY.en.headline}</h1> : <h2 className={title.h2}>{COPY.id.headline}</h2>}
                <LinkButton href={pathOf('home', lang)} look={lang === 'en' ? 'white' : 'blue'}>
                  {COPY[lang].home}
                </LinkButton>
              </div>
            ))}
          </div>
          <div aria-hidden className="@container w-[62%] max-w-[17rem] mx-auto rotate-3">
            <div className="grid gap-[4cqw] p-[5.5cqw] pb-[5cqw] bg-ink shadow-[0_1rem_2.5rem_rgb(0_0_0/0.35)]">
              {['4', '0', '4'].map((digit, i) => (
                <span key={i} className="aspect-[4/3] grid place-items-center bg-stage-3 poster text-[58cqw]">
                  {digit}
                </span>
              ))}
              <span className="poster py-[2cqw] text-center text-[10cqw]">QuickPic</span>
            </div>
          </div>
        </div>
      </main>
    </SiteHtml>
  );
}
