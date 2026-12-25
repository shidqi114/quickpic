'use client';

import React, { useEffect, useEffectEvent, useState } from 'react';
import { FIRST_DAY, rangeDays, RANGES, type Range } from '@/lib/dashboard/finance';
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
          <DayInput value={value.from} max={value.to || undefined} onPick={(from) => onChange({ ...value, from })} aria-label={t('bypass.from')} />
          <DayInput value={value.to} min={value.from || undefined} onPick={(to) => onChange({ ...value, to })} aria-label={t('bypass.to')} />
        </div>
      )}
    </div>
  );
}

/**
 * One day, picked or typed. A year goes through days like 0002-12-25 while it is typed, and a day is
 * empty while a part of it is missing. The list only follows a whole day, or one that stays empty.
 */
function DayInput({ value, onPick, ...rest }: Omit<React.ComponentProps<'input'>, 'value'> & { value: string; onPick: (day: string) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  const clear = useEffectEvent(() => {
    setTyping(null);
    onPick('');
  });
  useEffect(() => {
    if (typing !== '') return;
    const timer = setTimeout(() => clear(), 1_500);
    return () => clearTimeout(timer);
  }, [typing]);
  return (
    <input
      type="date"
      {...rest}
      value={typing ?? value}
      onChange={(e) => {
        const day = e.target.value;
        const whole = day >= FIRST_DAY;
        setTyping(whole ? null : day);
        if (whole) onPick(day);
      }}
      onBlur={() => typing && setTyping(null)}
      className={ui.tool}
    />
  );
}
