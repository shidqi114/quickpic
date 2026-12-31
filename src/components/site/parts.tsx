import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import { PAGES, pathOf, type Lang, type PageKey } from '@/lib/site/pages';

/** The four grounds a part of a page can stand on. */
export const TONE = {
  paper: 'bg-paper text-ink',
  grey: 'bg-paper-surface text-ink',
  ink: 'bg-stage text-white',
  accent: 'bg-accent text-white',
};
export type Tone = keyof typeof TONE;

export const wide = 'w-full max-w-[84rem] mx-auto px-5 sm:px-10';

export const title = {
  h1: 'poster text-[clamp(3.25rem,7.2vw,6.75rem)]',
  h2: 'poster text-[clamp(2.6rem,5.6vw,4.75rem)]',
  h3: 'poster text-[clamp(1.65rem,2.4vw,2.1rem)]',
};
export const lead = 'text-[clamp(1.2rem,1.65vw,1.5rem)] leading-[1.4] text-pretty';

export function Band({ tone = 'paper', className = '', id, children }: { tone?: Tone; className?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`${TONE[tone]} py-18 sm:py-28 scroll-mt-4 ${className}`}>
      <div className={wide}>{children}</div>
    </section>
  );
}

const LOOK = {
  main: 'bg-accent text-white [--edge:var(--color-accent-press)] hover:bg-accent-press',
  white: 'bg-white text-ink [--edge:color-mix(in_srgb,white,var(--color-accent)_38%)] hover:bg-[#e8edfc]',
  plain: 'bg-paper-line text-ink [--edge:color-mix(in_srgb,var(--color-paper-line),black_18%)] hover:bg-[#dcdcdc]',
  /** On the accent, for the second button. */
  blue: 'bg-[color-mix(in_srgb,white_14%,var(--color-accent))] text-white [--edge:color-mix(in_srgb,black_24%,var(--color-accent))] hover:bg-[color-mix(in_srgb,white_20%,var(--color-accent))]',
  /** On black. */
  stage: 'bg-stage-3 text-white [--edge:color-mix(in_srgb,var(--color-stage-2),black_12%)] hover:bg-stage-line',
};

/** A booth button. It sinks when pressed. */
export const buttonLook = (look: keyof typeof LOOK) => `push h-15 px-[min(1.75rem,5vw)] inline-flex items-center justify-center gap-3 text-[clamp(1.05rem,5vw,1.2rem)] leading-tight text-balance font-semibold min-[22rem]:whitespace-nowrap ${LOOK[look]}`;

export function LinkButton({ href, look = 'main', className = '', children }: { href: string; look?: keyof typeof LOOK; className?: string; children: React.ReactNode }) {
  const props = { className: `${buttonLook(look)} ${className}`, children };
  return href.startsWith('/') ? <Link href={href} {...props} /> : <a href={href} {...props} />;
}

/** The booth's round start button. What it is in, a link or a button, has the class `group`. */
export function StartDisc({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative block shrink-0 w-36 h-36 transition-transform group-active:scale-95">
      <span className="absolute inset-0 rounded-full bg-white animate-beacon motion-reduce:hidden" />
      <span className="absolute inset-0 rounded-full border-[0.33rem] border-white" />
      <span className="absolute inset-[0.72rem] rounded-full bg-white text-ink poster text-[2.45rem] grid place-items-center transition-transform group-hover:scale-105">{children}</span>
    </span>
  );
}

/** One of the drawn guests' photos. */
export function Photo({ name, alt = '', eager = false, className = '', style }: { name: string; alt?: string; eager?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    // Drawings are sharp at any size, so there is nothing for next/image to do.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/site/photos/${name}.svg`} alt={alt} width={1200} height={900} loading={eager ? 'eager' : 'lazy'} className={`block w-full h-auto ${className}`} style={style} />
  );
}

/** A printed strip. Its parts follow its width. */
export function Strip({ photos, line, look = 'ink', className = '', children }: { photos: string[]; line?: string; look?: 'ink' | 'paper'; className?: string; children?: (photo: string, i: number) => React.ReactNode }) {
  return (
    <div className={`@container ${className}`}>
      <div className={`grid gap-[4cqw] p-[5.5cqw] pb-[5cqw] shadow-[0_1rem_2.5rem_rgb(0_0_0/0.35)] ${look === 'ink' ? 'bg-ink text-white' : 'bg-white text-ink'}`}>
        {photos.map((photo, i) => (
          <div key={photo} className="aspect-[4/3] overflow-hidden bg-white/15">
            {children ? children(photo, i) : <Photo name={photo} />}
          </div>
        ))}
        <p className="poster min-h-[13cqw] grid place-content-center text-center text-[10cqw]">{line}</p>
      </div>
    </div>
  );
}

const SIZES = { booth: { widths: [800, 1600], ratio: 9 / 16 }, dash: { widths: [800, 1600], ratio: 10 / 16 }, phone: { widths: [390, 780], ratio: 800 / 390 }, strip: { widths: [400, 800], ratio: 3 } };
const kindOf = (name: string) => (['dash', 'phone', 'strip'] as const).find((kind) => name.startsWith(`${kind}-`)) ?? 'booth';

/** A picture of the app itself, in the page's language. It fills the box it is in. */
export function Shot({ name, lang, alt, sizes, eager = false, className = '' }: { name: string; lang: Lang; alt: string; sizes: string; eager?: boolean; className?: string }) {
  const { widths, ratio } = SIZES[kindOf(name)];
  const file = (w: number) => `/site/screens/${lang}/${name}-${w}.webp`;
  const [, full] = widths;
  return (
    // The files are already made in the two sizes that are needed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={file(full)}
      srcSet={widths.map((w) => `${file(w)} ${w}w`).join(', ')}
      sizes={sizes}
      width={full}
      height={Math.round(full * ratio)}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      className={`block w-full h-auto ${className}`}
    />
  );
}

/** Two columns: what it is about, and what is true of it. */
export function Facts({ rows, onInk = false }: { rows: Array<[string, React.ReactNode]>; onInk?: boolean }) {
  return (
    <dl className={`border-t-2 ${onInk ? 'border-white' : 'border-ink'}`}>
      {rows.map(([name, fact]) => (
        <div key={name} className={`py-5 sm:py-6 grid gap-x-10 gap-y-1.5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-baseline border-b ${onInk ? 'border-stage-line' : 'border-paper-line'}`}>
          <dt className={title.h3}>{name}</dt>
          <dd className="text-[1.2rem] leading-[1.45] text-pretty">{fact}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Questions that open when pressed. `level` follows the headings around them. */
export function Questions({ items, level: Heading = 'h3' }: { items: Array<[string, React.ReactNode]>; level?: 'h3' | 'h4' }) {
  return (
    <div className="border-t-2 border-ink">
      {items.map(([question, answer]) => (
        <details key={question} className="group border-b border-paper-line">
          <summary className="py-5 flex items-baseline justify-between gap-6 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <Heading className={title.h3}>{question}</Heading>
            <Plus aria-hidden className="shrink-0 self-center w-7 h-7 stroke-[2.5] transition-transform group-open:rotate-45" />
          </summary>
          <div className="pb-7 max-w-[42rem] text-[1.15rem] leading-[1.5] [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-[0.18em]">{answer}</div>
        </details>
      ))}
    </div>
  );
}

/** Links to other pages, large, with what each is about. */
export function ReadNext({ pages, lang }: { pages: PageKey[]; lang: Lang }) {
  return (
    <ul className="mt-10 border-t-2 border-ink">
      {pages.map((key) => (
        <li key={key} className="border-b border-paper-line">
          <Link href={pathOf(key, lang)} className="group py-6 grid grid-cols-[1fr_auto] gap-x-8 gap-y-2 items-center">
            <span className={`${title.h3} group-hover:text-accent`}>{PAGES[key].name[lang]}</span>
            <ArrowRight aria-hidden className="w-7 h-7 stroke-[2.5] transition-transform group-hover:translate-x-1.5 group-hover:text-accent" />
            <span className="max-w-[42rem] text-[1.15rem] leading-[1.45] text-pretty">{PAGES[key].description[lang]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Facts for search engines. `<` is escaped, so the text can't close the script. */
export function JsonLd({ facts }: { facts: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, '\\u003c') }} />;
}
