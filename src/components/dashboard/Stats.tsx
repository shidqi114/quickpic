import { DashLink } from './DashContext';

export interface StatItem {
  label: string;
  value: string | number;
  sub?: string;
  href?: string;
}

const COLUMNS: Record<number, string> = { 2: 'sm:grid-cols-2 max-w-3xl', 3: 'sm:grid-cols-3', 4: 'grid-cols-2 xl:grid-cols-4' };

/** Headline numbers, side by side. A number shrinks with its tile. */
export function Stats({ items }: { items: StatItem[] }) {
  return (
    <ul className={`grid gap-3 sm:gap-4 ${COLUMNS[items.length]}`}>
      {items.map(({ label, value, sub, href }) => {
        const look = '@container h-full rounded-2xl bg-paper-surface px-4 sm:px-5 pt-4 pb-5 grid content-between gap-4';
        const body = (
          <>
            <span className="text-[15px] font-medium text-muted">{label}</span>
            <span className="poster text-[clamp(20px,15cqi,46px)] whitespace-nowrap tabular-nums">
              {value}
              {sub && <span className="ml-1.5 text-[0.45em] text-muted">{sub}</span>}
            </span>
          </>
        );
        return (
          <li key={label} className="min-w-0">
            {href ? (
              <DashLink href={href} className={`${look} hover:bg-paper-line`}>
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
