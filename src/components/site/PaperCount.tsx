'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Lang } from '@/lib/site/pages';
import { paperFor, SET } from '@/lib/site/paper';

const COPY = {
  en: {
    hours: 'Hours',
    sessions: 'Sessions an hour',
    sheets: 'Sheets per session',
    less: 'less',
    more: 'more',
    result: 'sheets of 4×6',
    strips: (n: string) => `Cut in half, that’s ${n} strips.`,
    lasts: (events: number) => `One set of ${SET} covers ${events} ${events === 1 ? 'event' : 'events'} like this.`,
    needs: (sets: number) => `That takes ${sets} sets of ${SET}.`,
  },
  id: {
    hours: 'Jam',
    sessions: 'Sesi per jam',
    sheets: 'Lembar per sesi',
    less: 'kurangi',
    more: 'tambah',
    result: 'lembar 4×6',
    strips: (n: string) => `Dipotong dua, jadi ${n} strip.`,
    lasts: (events: number) => `Satu set isi ${SET} cukup untuk ${events} acara seperti ini.`,
    needs: (sets: number) => `Itu butuh ${sets} set isi ${SET}.`,
  },
};

const LIMITS = { hours: { min: 1, max: 12, step: 1 }, sessions: { min: 5, max: 30, step: 5 }, sheets: { min: 1, max: 5, step: 1 } };
type Field = keyof typeof LIMITS;

/** Works out the paper for an event. The first numbers are QuickPic's own: a session of three minutes, and one sheet each. */
export function PaperCount({ lang }: { lang: Lang }) {
  const [event, setEvent] = useState({ hours: 4, sessions: 20, sheets: 1 });
  const copy = COPY[lang];
  const { sheets, strips, events, sets } = paperFor(event);
  const number = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const button = 'w-12 h-12 rounded-2xl bg-stage-line grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-default';

  return (
    <div className="grid gap-x-20 gap-y-12 lg:grid-cols-2 items-center">
      <div className="grid gap-3">
        {(Object.keys(LIMITS) as Field[]).map((field) => {
          const { min, max, step } = LIMITS[field];
          const change = (by: number) => setEvent((e) => ({ ...e, [field]: Math.min(max, Math.max(min, e[field] + by)) }));
          return (
            <div key={field} role="group" aria-label={copy[field]} className="min-h-20 pl-4 pr-2.5 gap-1.5 sm:pl-6 sm:pr-4 sm:gap-2 rounded-3xl bg-stage-3 flex items-center text-[1.2rem] font-medium">
              <span className="mr-auto">{copy[field]}</span>
              <button type="button" aria-label={`${copy[field]}, ${copy.less}`} className={button} disabled={event[field] <= min} onClick={() => change(-step)}>
                <Minus className="w-6 h-6" aria-hidden />
              </button>
              <span className="poster w-12 sm:w-14 text-center text-[2.1rem] tabular-nums">{event[field]}</span>
              <button type="button" aria-label={`${copy[field]}, ${copy.more}`} className={button} disabled={event[field] >= max} onClick={() => change(step)}>
                <Plus className="w-6 h-6" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      <div aria-live="polite">
        <p className="poster text-[clamp(6rem,17vw,13rem)] leading-[0.8] tabular-nums">{number(sheets)}</p>
        <p className="poster text-[clamp(1.9rem,3.4vw,2.8rem)] mt-5">{copy.result}</p>
        <p className="mt-5 text-[1.2rem] leading-[1.45]">
          {copy.strips(number(strips))}
          <br />
          {events > 0 ? copy.lasts(events) : copy.needs(sets)}
        </p>
      </div>
    </div>
  );
}
