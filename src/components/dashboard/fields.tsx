'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Search, X } from 'lucide-react';
import { isColor } from '@/lib/color';
import { shrinkImage, uploadPicture, uploadProblem } from '@/lib/dashboard/imageUpload';
import { useDashT } from '@/lib/dashStrings';
import { useFeedback } from './Feedback';
import { Check, Segments, ui } from './ui';

type InputProps = Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'ref'>;

/** A labelled text field. `problem` says what is wrong with the text, and keeps the form from being sent. */
export function Field({ label, value, onChange, problem, className = '', ...rest }: InputProps & { label: string; value: string; onChange: (value: string) => void; problem?: string | false }) {
  return (
    <label className={`${ui.label} ${className}`}>
      {label}
      <input
        {...rest}
        ref={(el) => el?.setCustomValidity(problem || '')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!problem}
        className={`${ui.input} w-full ${problem ? 'border-negative!' : ''}`}
      />
      {problem && <span className="text-negative">{problem}</span>}
    </label>
  );
}

/** Searches the list below it. As wide as the page on phones. `size` matches the controls it stands beside. */
export function SearchField({ value, onChange, size = 'input', className = '' }: { value: string; onChange: (value: string) => void; size?: 'input' | 'tool'; className?: string }) {
  const { t } = useDashT();
  return (
    <label className={`relative w-full sm:w-56 ${className}`}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('photobox.search')} aria-label={t('photobox.search')} className={`${ui[size]} w-full pl-9`} />
    </label>
  );
}

/** A labelled whole number. While the field is empty the value is NaN, and the form asks for a number. */
export function NumberField({ label, value, onChange, ...rest }: InputProps & { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className={ui.label}>
      {label}
      <input
        type="number"
        inputMode="numeric"
        required
        {...rest}
        value={Number.isNaN(value) ? '' : value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className={`${ui.input} w-full tabular-nums`}
      />
    </label>
  );
}

export function SelectField<T extends string>({ label, value, onChange, children, className = '' }: { label: string; value: T; onChange: (value: T) => void; children: React.ReactNode; className?: string }) {
  return (
    <label className={`${ui.label} ${className}`}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className={`${ui.input} w-full`}>
        {children}
      </select>
    </label>
  );
}

/** A labelled choice between a few buttons, as wide as two fields. */
export function SegmentField<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (value: T) => void }) {
  return (
    <div className={`${ui.label} col-span-full lg:col-span-2`}>
      {label}
      <div className="text-ink">
        <Segments label={label} value={value} options={options.map(([id, text]) => ({ id, label: text }))} onChange={onChange} />
      </div>
    </div>
  );
}

/** A colour, picked or typed. An empty one means the standard colour. */
export function ColorField({ label, value, standard, onChange }: { label: string; value: string; standard: string; onChange: (value: string) => void }) {
  const { t } = useDashT();
  const bad = value !== '' && !isColor(value);
  return (
    <div className={ui.label}>
      {label}
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={label}
          value={isColor(value) ? value : standard}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-14 shrink-0 rounded-xl border border-paper-control bg-paper p-1.5 cursor-pointer"
        />
        <input
          aria-label={label}
          aria-invalid={bad}
          ref={(el) => el?.setCustomValidity(bad ? t('photobox.badColor') : '')}
          value={value}
          placeholder={standard}
          onChange={(e) => onChange(e.target.value.trim())}
          className={`${ui.input} w-full tabular-nums ${bad ? 'border-negative!' : ''}`}
        />
      </div>
      {bad && <span className="text-negative">{t('photobox.badColor')}</span>}
    </div>
  );
}

/** A picture that is stored as soon as it is picked. Empty means none. */
export function ImageField({ label, value, kind, onChange }: { label: string; value: string; kind: 'logo' | 'background'; onChange: (url: string) => void }) {
  const { t } = useDashT();
  const { tell } = useFeedback();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  /** The form may have changed while the picture was on its way. */
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  const pick = async (f: File) => {
    setBusy(true);
    try {
      latest.current(await uploadPicture(await (kind === 'logo' ? shrinkImage(f, 512, 'image/png') : shrinkImage(f, 1920, 'image/jpeg')), 'brand'));
    } catch (err) {
      tell(t(uploadProblem(err)), true);
    }
    setBusy(false);
  };

  return (
    <div className={ui.label}>
      {label}
      <div className="flex items-center gap-2">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className={`h-11 shrink-0 rounded-xl border border-paper-line bg-paper-surface ${kind === 'logo' ? 'w-11 object-contain' : 'w-16 object-cover'}`} />
        )}
        <button type="button" disabled={busy} onClick={() => file.current?.click()} aria-label={`${t('event.upload')} ${label}`} className={`${ui.ghost} h-11`}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} {t('event.upload')}
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')} aria-label={`${t('event.remove')} ${label}`} title={t('event.remove')} className={`${ui.icon} text-ink`}>
            <X className="w-4 h-4" />
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
      </div>
    </div>
  );
}

/** Everything in a list, or only what is ticked. Nothing ticked is the same as everything. */
export function PickSome({ label, items, value, onChange }: { label: string; items: Array<{ id: string; name: string }>; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useDashT();
  const some = value.length > 0;
  return (
    <div className={`${ui.label} col-span-full lg:col-span-2`}>
      {label}
      <div className="text-ink grid gap-1">
        <Segments
          label={label}
          value={some ? 'some' : 'all'}
          options={[
            { id: 'all', label: t('photobox.every') },
            { id: 'some', label: t('photobox.only') },
          ]}
          onChange={(v) => v !== (some ? 'some' : 'all') && onChange(v === 'all' ? [] : items.slice(0, 1).map((i) => i.id))}
        />
        {some && (
          <div className="flex flex-wrap gap-x-6">
            {items.map((i) => (
              <Check key={i.id} label={i.name} checked={value.includes(i.id)} onChange={(on) => onChange(on ? [...value, i.id] : value.filter((id) => id !== i.id))} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
