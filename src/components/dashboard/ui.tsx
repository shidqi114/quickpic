'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import type { Loaded } from '@/lib/dashboard/useLoad';

/** Class names shared by the dashboard's pages. */
export const ui = {
  // The scroll margin keeps a field that needs attention clear of a page's save bar.
  input: 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px] min-w-0 scroll-my-24',
  tool: 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px] min-w-0',
  primary:
    'h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-default',
  /** Stands beside a primary button. */
  second:
    'h-11 px-5 rounded border border-paper-control text-[16px] cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap hover:bg-paper-surface disabled:opacity-50 disabled:cursor-default',
  /** Stands in a toolbar or a row. */
  ghost:
    'h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap hover:bg-paper-surface disabled:opacity-50 disabled:cursor-default',
  danger:
    'h-11 px-5 rounded bg-negative hover:opacity-90 text-white text-[16px] font-medium cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap',
  icon: 'w-10 h-10 shrink-0 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface disabled:opacity-50 disabled:cursor-default',
  label: 'grid gap-1 content-start text-[14px] text-muted min-w-0',
  /** Form fields side by side, as many as fit. */
  fields: 'grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))]',
  heading: 'text-[20px] font-semibold tracking-[-0.01em]',
  note: 'text-[16px] text-muted',
  th: 'px-3 py-3 text-left text-[14px] font-normal text-muted whitespace-nowrap',
  td: 'px-3 py-3 text-left',
  row: 'border-t border-paper-line',
};

export function Loading() {
  return <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />;
}

export function LoadError({ of }: { of: Pick<Loaded<unknown>, 'error' | 'reload' | 'busy'> }) {
  const { t } = useDashT();
  return (
    <div role="alert" className="mt-6 flex flex-wrap items-center gap-4">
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
  small: 'm-auto w-[calc(100%-32px)] max-w-md max-h-[calc(100dvh-32px)] rounded',
  wide: 'm-auto w-[calc(100%-32px)] max-w-3xl max-h-[calc(100dvh-32px)] rounded',
  /** The full height of the right edge. */
  side: 'ml-auto w-full max-w-[640px] h-dvh max-h-dvh',
};

/** A window above the page. Escape, the backdrop and the cross close it. */
export function Dialog({ title, onClose, children, shape = 'small', plain = false }: { title: string; onClose: () => void; children: React.ReactNode; shape?: keyof typeof SHAPES; plain?: boolean }) {
  const { t } = useDashT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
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
        if (e.target === ref.current) onClose();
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
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: Array<{ id: T; label: string }>; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`h-10 px-4 rounded text-[15px] cursor-pointer ${o.id === value ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A titled part of a long form, with its fields side by side. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 py-6 border-b border-paper-line last:border-b-0">
      <h2 className={ui.heading}>{title}</h2>
      <div className={ui.fields}>{children}</div>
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
