'use client';

import React, { useState } from 'react';
import { rupiah } from '@/lib/booth/pricing';
import { axisTicks, type Trend } from '@/lib/dashboard/finance';
import { useDashT } from '@/lib/dashStrings';

/** A day or month of the trend as people write it. */
export function trendLabel(key: string, locale: string, long = false): string {
  const month = key.length === 7;
  const date = new Date(`${month ? `${key}-01` : key}T12:00:00`);
  if (month) return date.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
  return date.toLocaleDateString(locale, long ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
}

/** Keeps a label that belongs at `at` percent inside the chart: left-aligned at 0, right-aligned at 100. */
const inside = (at: number): React.CSSProperties => ({ left: `${at}%`, transform: `translateX(-${at}%)` });

/** Income per day or month as bars. Point at a bar, or use the arrow keys, for its numbers. */
export function TrendChart({ trend: { points }, label }: { trend: Trend; label: string }) {
  const { t, locale } = useDashT();
  const [active, setActive] = useState<number | null>(null);
  const highest = Math.max(0, ...points.map((p) => p.income));
  const best = highest > 0 ? points.findIndex((p) => p.income === highest) : -1;
  const ticks = axisTicks(highest);
  const top = ticks[ticks.length - 1] || 1;
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const middle = (i: number) => ((i + 0.5) / points.length) * 100;
  const every = Math.ceil(points.length / 6);
  const shown = active === null ? null : points[active];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const from = active ?? points.length - 1;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: points.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(points.length - 1, Math.max(0, to)));
  };

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3 pt-14 text-[13px] text-muted">
      <div className="relative h-[260px] min-w-9 text-right tabular-nums" aria-hidden>
        {ticks.map((n) => (
          <span key={n} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(n / top) * 100}%` }}>
            {compact.format(n)}
          </span>
        ))}
        {/* Gives the column the width of its widest number. */}
        <span className="invisible">{ticks.map((n) => compact.format(n)).reduce((a, b) => (b.length > a.length ? b : a), '')}</span>
      </div>
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        className="relative h-[260px] outline-offset-4"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setActive(Math.min(points.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * points.length))));
        }}
        onPointerLeave={() => setActive(null)}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(points.length - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {ticks.map((n) => (
          <div key={n} className={`absolute inset-x-0 border-t ${n === 0 ? 'border-paper-control' : 'border-paper-line'}`} style={{ bottom: `${(n / top) * 100}%` }} />
        ))}
        <div className="absolute inset-0 flex items-end">
          {points.map((p, i) => (
            <div key={p.key} className={`flex-1 min-w-0 h-full px-px flex items-end justify-center ${i === active ? 'bg-paper-surface' : ''}`}>
              {p.income > 0 && (
                <div className={`w-full max-w-6 rounded-t ${i === active ? 'bg-accent-press' : 'bg-accent'}`} style={{ height: `${(p.income / top) * 100}%`, minHeight: 2 }} />
              )}
            </div>
          ))}
        </div>
        {best >= 0 && active === null && (
          <span className="absolute pb-1 text-ink whitespace-nowrap pointer-events-none" style={{ bottom: `${(highest / top) * 100}%`, ...inside(middle(best)) }}>
            {rupiah(highest)}
          </span>
        )}
        {shown && (
          <div
            role="status"
            className="absolute mb-2 rounded-xl border border-paper-control bg-paper px-3.5 py-2.5 whitespace-nowrap pointer-events-none"
            style={{ bottom: `${(shown.income / top) * 100}%`, ...inside(middle(active!)) }}
          >
            <p className="text-[16px] font-semibold text-ink">{rupiah(shown.income)}</p>
            <p>
              {trendLabel(shown.key, locale, true)} · {t('fin.transactions')} {shown.transactions}
            </p>
          </div>
        )}
      </div>
      <div className="col-start-2 relative h-7" aria-hidden>
        {points.map(
          (p, i) =>
            i % every === 0 && (
              <span key={p.key} className="absolute top-2 whitespace-nowrap" style={points.length === 1 ? { left: '50%', transform: 'translateX(-50%)' } : inside(middle(i))}>
                {trendLabel(p.key, locale)}
              </span>
            )
        )}
      </div>
    </div>
  );
}
