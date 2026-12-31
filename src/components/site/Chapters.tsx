import { title } from './parts';
import styles from './site.module.css';

export interface Chapter {
  /** Its own place in the address, for links from elsewhere. */
  id?: string;
  name: string;
  text: React.ReactNode;
  /** Below the text, such as a picture. */
  more?: React.ReactNode;
}

const anchor = ({ id }: Chapter, i: number) => id ?? `part-${i + 1}`;

/** A long text in numbered parts. On a wide screen the parts are also the empty windows of a strip, numbered like on the photobox. */
export function Chapters({ label, items, small = false }: { label: string; items: Chapter[]; /** Smaller headings, for many short parts. */ small?: boolean }) {
  return (
    <div className="grid gap-x-20 lg:grid-cols-[16rem_minmax(0,1fr)] items-start">
      <nav aria-label={label} className="hidden lg:block sticky top-8 max-h-[calc(100dvh-4rem)] overflow-y-auto">
        <ol className={`p-3 pb-9 bg-ink grid ${items.length > 9 ? 'gap-1.5' : 'gap-2'}`}>
          {items.map((item, i) => (
            <li key={item.name}>
              <a href={`#${anchor(item, i)}`} className={`${items.length > 9 ? 'h-11' : items.length > 7 ? 'h-13' : 'h-16'} px-4 grid grid-cols-[1.9rem_1fr] items-center bg-stage-3 text-white hover:bg-accent focus-visible:bg-accent`}>
                <span aria-hidden className="poster text-[1.6rem]">
                  {i + 1}
                </span>
                <span className="text-[1rem] leading-tight font-medium">{item.name}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <ol className={`grid grid-cols-[minmax(0,1fr)] ${small ? 'gap-12 sm:gap-14' : 'gap-16 sm:gap-24'}`}>
        {items.map((item, i) => (
          <li key={item.name} id={anchor(item, i)} className={`grid grid-cols-[minmax(0,1fr)] scroll-mt-8 ${small ? 'gap-3.5' : 'gap-5'}`}>
            <h2 className={`${small ? 'poster text-[clamp(1.9rem,3vw,2.6rem)]' : title.h2} grid grid-cols-[auto_1fr] gap-x-[0.35em]`}>
              <span className="text-accent">{i + 1}</span>
              {item.name}
            </h2>
            <div className={styles.text}>{item.text}</div>
            {item.more}
          </li>
        ))}
      </ol>
    </div>
  );
}
