'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import type { Loaded } from '@/lib/dashboard/useLoad';

const button = 'cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none';
/** Sinks when pressed, like the photobox's buttons. */
const sink = `${button} h-11 px-5 rounded-xl text-[16px] font-semibold shadow-[0_3px_0_var(--edge)] transition-[translate,box-shadow] duration-75 active:translate-y-0.5 active:shadow-[0_1px_0_var(--edge)]`;

/** Class names shared by the dashboard's pages. */
export const ui = {
  // The scroll margin keeps a field that needs attention clear of the save bar.
  input: 'h-11 px-3.5 rounded-xl border border-paper-control bg-paper text-ink text-[16px] font-normal min-w-0 scroll-my-28 outline-accent',
  tool: 'h-11 px-3 rounded-xl border border-paper-control bg-paper text-ink text-[15px] min-w-0 outline-accent',
  primary: `${sink} bg-accent text-white [--edge:var(--color-accent-press)] hover:brightness-110`,
  /** Stands beside a primary button. */
  second: `${sink} border border-paper-control bg-paper text-ink [--edge:var(--color-paper-control)] hover:bg-paper-surface`,
  danger: `${sink} bg-negative text-white [--edge:#8c1a1e] hover:brightness-110`,
  /** Stands in a toolbar or a row. */
  ghost: `${button} h-10 px-4 rounded-xl bg-paper-surface text-ink text-[15px] font-medium hover:bg-paper-line`,
  icon: 'w-10 h-10 shrink-0 rounded-xl grid place-items-center cursor-pointer hover:bg-paper-surface disabled:opacity-40 disabled:pointer-events-none',
  label: 'grid gap-1.5 content-start text-[14px] font-medium text-muted min-w-0',
  /** Form fields side by side, as many as fit. */
  fields: 'grid gap-x-4 gap-y-5 grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))]',
  heading: 'poster text-[26px]',
  note: 'text-[16px] text-muted',
  card: 'rounded-2xl border border-paper-line',
  th: 'px-4 py-3 text-left text-[13px] font-medium text-muted whitespace-nowrap',
  td: 'px-4 py-3 text-left',
  row: 'border-t border-paper-line',
};

export function Loading() {
  return <Loader2 className="w-5 h-5 animate-spin text-muted" />;
}

export function LoadError({ of }: { of: Pick<Loaded<unknown>, 'error' | 'reload' | 'busy'> }) {
  const { t } = useDashT();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4">
      <p className="text-[16px]">{t(of.error === 'denied' ? 'common.loadDenied' : 'common.loadFailed')}</p>
      <button type="button" onClick={of.reload} disabled={of.busy} className={ui.ghost}>
        {of.busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {t('common.retry')}
      </button>
    </div>
  );
}

/** Reads a page's data again. */
export function Refresh({ of }: { of: Pick<Loaded<unknown>, 'reload' | 'busy'> }) {
  const { t } = useDashT();
  return (
    <button type="button" onClick={of.reload} disabled={of.busy} aria-label={t('common.refresh')} title={t('common.refresh')} className={`${ui.icon} w-11 h-11`}>
      <RefreshCw className={`w-4 h-4 ${of.busy ? 'animate-spin' : ''}`} />
    </button>
  );
}

/** Waits for the data, says when it can't be read, and dims what is on screen while newer data loads. */
export function Ready<T>({ of, children }: { of: Loaded<T>; children: (data: T) => React.ReactNode }) {
  return (
    <>
      {of.error && <LoadError of={of} />}
      {of.data === undefined ? !of.error && <Loading /> : <div className={`transition-opacity ${of.busy && !of.error ? 'opacity-60' : ''}`}>{children(of.data)}</div>}
    </>
  );
}

const SHAPES = {
  small: 'm-auto w-[calc(100%-32px)] max-w-md max-h-[calc(100dvh-32px)] rounded-3xl',
  wide: 'm-auto w-[calc(100%-32px)] max-w-3xl max-h-[calc(100dvh-32px)] rounded-3xl',
  /** The full height of the right edge. */
  side: 'ml-auto w-full max-w-[640px] h-dvh max-h-dvh',
};

/** A window above the page. Escape, the backdrop and the cross close it. */
export function Dialog({ title, onClose, children, shape = 'small', plain = false }: { title: string; onClose: () => void; children: React.ReactNode; shape?: keyof typeof SHAPES; plain?: boolean }) {
  const { t } = useDashT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  /** The backdrop counts as the window itself, and so does its scrollbar. Only the backdrop lies outside its edges. */
  const beside = (e: React.MouseEvent) => {
    const box = ref.current!.getBoundingClientRect();
    return e.target === ref.current && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  };
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  });
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (beside(e)) onClose();
      }}
      className={`${SHAPES[shape]} overflow-y-auto overscroll-contain bg-paper text-ink backdrop:bg-ink/40`}
    >
      <div className="grid gap-5 p-6 content-start min-w-0">
        <div className="flex items-start justify-between gap-4">
          <h2 id={id} className={plain ? 'text-[18px] leading-snug' : ui.heading}>
            {title}
          </h2>
          {!plain && (
            <button type="button" onClick={onClose} aria-label={t('common.close')} className={`${ui.icon} -mt-1.5 -mr-1.5`}>
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A row of buttons where one is on. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: Array<{ id: T; label: React.ReactNode }>; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="w-fit max-w-full p-1 rounded-xl bg-paper-surface flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`h-9 px-3.5 rounded-lg text-[15px] font-medium cursor-pointer ${o.id === value ? 'bg-ink text-paper' : 'text-ink hover:bg-paper-line'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** How many a segment holds, after its name. */
export function Count({ children }: { children: React.ReactNode }) {
  return <span className="ml-1.5 font-normal tabular-nums opacity-60">{children}</span>;
}

/** A titled part of a page, with buttons of its own. */
export function Part({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-10 grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className={`mr-auto ${ui.heading}`}>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** A titled part of a long form, with its fields side by side. On a wide window `aside` stays in view next to them. */
export function Section({ title, action, aside, children }: { title: string; action?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`${ui.card} p-5 md:p-7 flex items-start gap-8`}>
      <div className="flex-1 min-w-0 grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={ui.heading}>{title}</h2>
          {action}
        </div>
        <div className={ui.fields}>{children}</div>
      </div>
      {aside && <div className="hidden xl:block shrink-0 sticky top-7">{aside}</div>}
    </section>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="min-h-11 inline-flex items-center gap-3 text-[16px] cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5 shrink-0 accent-accent" />
      {label}
    </label>
  );
}

/** The first part of a long list, and a button for the rest. */
export function useMore<T>(list: T[], step = 100): { shown: T[]; more: React.ReactNode } {
  const { t } = useDashT();
  const [count, setCount] = useState(step);
  return {
    shown: list.slice(0, count),
    more: count < list.length && (
      <button type="button" onClick={() => setCount(count + step)} className={`${ui.ghost} mt-4`}>
        {t('common.more')}
      </button>
    ),
  };
}
