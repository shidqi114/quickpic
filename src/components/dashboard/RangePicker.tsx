'use client';

import { rangeDays, RANGES, type Range } from '@/lib/dashboard/finance';
import { useDashT } from '@/lib/dashStrings';
import { Segments, ui } from './ui';

/** Today, yesterday, 7 days, 30 days, or two dates of your own. */
export function RangePicker({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  const { t } = useDashT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segments
        label={t('gallery.date')}
        value={value.range}
        options={RANGES.map((id) => ({ id, label: t(`fin.${id}`) }))}
        // Custom starts from the days on screen.
        onChange={(range) => onChange(range === 'custom' ? { range, ...rangeDays(value) } : { ...value, range })}
      />
      {value.range === 'custom' && (
        <div className="flex gap-2 min-w-0">
          <input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className={ui.tool} aria-label={t('bypass.from')} />
          <input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className={ui.tool} aria-label={t('bypass.to')} />
        </div>
      )}
    </div>
  );
}
