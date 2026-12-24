import { DashLink } from './DashContext';

export interface StatItem {
  label: string;
  value: string | number;
  sub?: string;
  href?: string;
}

const COLUMNS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 xl:grid-cols-4' };

/** Headline numbers: a row each on phones, side by side from there on. A number shrinks with its tile. */
export function Stats({ items }: { items: StatItem[] }) {
  return (
    <ul className={`mt-6 grid gap-2 sm:gap-4 ${COLUMNS[items.length]}`}>
      {items.map(({ label, value, sub, href }) => {
        const look = '@container h-full rounded border border-paper-line px-5 py-4 flex items-baseline justify-between gap-4 sm:grid sm:content-between sm:gap-2';
        const body = (
          <>
            <span className="text-[15px] text-muted">{label}</span>
            <span className="text-[22px] sm:text-[clamp(18px,12cqi,36px)] leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap">
              {value}
              {sub && <span className="ml-1 text-[16px] font-normal tracking-normal text-muted"> {sub}</span>}
            </span>
          </>
        );
        return (
          <li key={label} className="min-w-0">
            {href ? (
              <DashLink href={href} className={`${look} hover:bg-paper-surface`}>
                {body}
              </DashLink>
            ) : (
              <div className={look}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
