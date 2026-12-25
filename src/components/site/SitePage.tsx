import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { dashboardHref } from '@/lib/routes';
import { homeFacts, pageFacts } from '@/lib/site/meta';
import { GITHUB, otherLang, PAGES, pathOf, type Lang, type PageKey } from '@/lib/site/pages';
import { JsonLd, TONE, wide, type Tone } from './parts';

const COPY = {
  en: {
    skip: 'Skip to the text',
    menu: 'Menu',
    signIn: 'Sign in',
    other: 'Bahasa Indonesia',
    app: 'App',
    learn: 'Learn',
    about: 'QuickPic',
    dashboard: 'Dashboard',
    code: 'Source code',
    marks: 'Canon, DNP, Citizen, Windows and Mac are names of their owners. QuickPic is not affiliated with them.',
  },
  id: {
    skip: 'Langsung ke isi',
    menu: 'Menu',
    signIn: 'Masuk',
    other: 'English',
    app: 'Aplikasi',
    learn: 'Pelajari',
    about: 'QuickPic',
    dashboard: 'Dashboard',
    code: 'Kode sumber',
    marks: 'Canon, DNP, Citizen, Windows, dan Mac adalah nama milik pemiliknya. QuickPic tidak berafiliasi dengan mereka.',
  },
};

const NAV: PageKey[] = ['features', 'online', 'download', 'help'];

interface Here {
  page: PageKey;
  lang: Lang;
}

/** The same page in the other language, named in that language. */
function LanguageLink({ page, lang, className = '' }: Here & { className?: string }) {
  const other = otherLang(lang);
  return (
    <a href={pathOf(page, other)} hrefLang={other} lang={other} className={`h-11 px-4.5 inline-flex items-center rounded-full border-2 border-current text-[1rem] font-semibold whitespace-nowrap ${className}`}>
      {COPY[lang].other}
    </a>
  );
}

function PageLink({ to, page, lang, className = '' }: Here & { to: PageKey; className?: string }) {
  return (
    <Link href={pathOf(to, lang)} aria-current={to === page ? 'page' : undefined} className={`hover:underline aria-[current=page]:underline underline-offset-[0.3em] decoration-2 ${className}`}>
      {PAGES[to].name[lang]}
    </Link>
  );
}

function Header({ tone, ...here }: Here & { tone: Tone }) {
  const copy = COPY[here.lang];
  return (
    <header className={`relative z-20 ${TONE[tone]}`}>
      <div className={`${wide} h-19 flex items-center gap-7`}>
        <Link href={pathOf('home', here.lang)} className="poster text-[2.1rem] mr-auto lg:mr-6">
          QuickPic
        </Link>
        <nav aria-label={copy.menu} className="hidden lg:flex gap-7 mr-auto text-[1.1rem] font-medium">
          {NAV.map((to) => (
            <PageLink key={to} to={to} {...here} />
          ))}
        </nav>
        <a href={dashboardHref()} className="hidden lg:block text-[1.1rem] font-medium hover:underline underline-offset-[0.3em] decoration-2">
          {copy.signIn}
        </a>
        <div className="hidden lg:block">
          <LanguageLink {...here} />
        </div>
        <details className="group lg:hidden">
          <summary className="h-11 px-4 flex items-center gap-2 rounded-full border-2 border-current text-[1rem] font-semibold cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <Menu className="w-5 h-5 group-open:hidden" aria-hidden />
            <X className="w-5 h-5 not-group-open:hidden" aria-hidden /> {copy.menu}
          </summary>
          <nav aria-label={copy.menu} className={`absolute inset-x-0 top-full px-5 sm:px-10 pt-3 pb-9 grid justify-items-start gap-4 shadow-[0_2rem_2rem_rgb(0_0_0/0.18)] ${TONE[tone]}`}>
            {NAV.map((to) => (
              <PageLink key={to} to={to} {...here} className="poster text-[2.4rem]" />
            ))}
            <a href={dashboardHref()} className="poster text-[2.4rem]">
              {copy.signIn}
            </a>
            <LanguageLink {...here} className="mt-3" />
          </nav>
        </details>
      </div>
    </header>
  );
}

const COLUMNS: Array<['app' | 'learn' | 'about', PageKey[]]> = [
  ['app', ['features', 'online', 'download']],
  ['learn', ['help', 'choose', 'equipment']],
  ['about', ['about', 'contact', 'terms', 'privacy']],
];

function Footer(here: Here) {
  const copy = COPY[here.lang];
  const extra: Partial<Record<(typeof COLUMNS)[number][0], [string, string]>> = { app: [dashboardHref(), copy.dashboard], about: [GITHUB, copy.code] };
  return (
    <footer className={TONE.ink}>
      <div className={`${wide} pt-18 pb-10 grid gap-14`}>
        <div className="grid gap-x-8 gap-y-11 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="grid gap-6 content-start justify-items-start sm:col-span-3 lg:col-span-1">
            <Link href={pathOf('home', here.lang)} className="poster text-[clamp(3.5rem,7vw,5.5rem)]">
              QuickPic
            </Link>
            <LanguageLink {...here} />
          </div>
          {COLUMNS.map(([name, pages]) => (
            <nav key={name} aria-label={copy[name]} className="grid gap-3 content-start text-[1.1rem]">
              <p className="text-stage-muted">{copy[name]}</p>
              {pages.map((to) => (
                <PageLink key={to} to={to} {...here} />
              ))}
              {extra[name] && (
                <a href={extra[name][0]} className="hover:underline underline-offset-[0.3em] decoration-2">
                  {extra[name][1]}
                </a>
              )}
            </nav>
          ))}
        </div>
        <p className="text-[0.95rem] leading-relaxed text-stage-muted max-w-[60rem]">© 2026 QuickPic. {copy.marks}</p>
      </div>
    </footer>
  );
}

/** What every page of the website has around its own part. */
export function SitePage({ page, lang, tone = 'paper', article = false, children }: Here & { tone?: Tone; /** A guide: search engines are told it is one. */ article?: boolean; children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="absolute left-4 top-3 z-30 px-4 py-2.5 rounded-lg bg-ink text-white font-semibold not-focus:sr-only">
        {COPY[lang].skip}
      </a>
      <Header page={page} lang={lang} tone={tone} />
      <main id="main">{children}</main>
      <Footer page={page} lang={lang} />
      <JsonLd facts={page === 'home' ? homeFacts(lang) : pageFacts(page, lang, article)} />
    </>
  );
}
