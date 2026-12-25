'use client';

import { useEffect } from 'react';
import { Delete, X } from 'lucide-react';

const key = 'push [--edge:color-mix(in_srgb,var(--color-stage-2),black_12%)] rounded-2xl bg-stage-3 text-stage-ink font-semibold flex items-center justify-center';

/** Number keys for a touch screen. `left` is the key beside the 0, if there is one. */
export function KeyPad({ left = '', onPress }: { left?: string; onPress: (key: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-x-4 gap-y-3">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', left, '0', 'del'].map((k, i) =>
        k === '' ? (
          <span key={i} />
        ) : (
          <button key={i} type="button" onClick={() => onPress(k)} aria-label={k === 'del' ? 'Delete' : k} className={`${key} w-28 h-[4.25rem] text-[2rem]`}>
            {k === 'del' ? <Delete className="w-8 h-8" /> : k}
          </button>
        )
      )}
    </div>
  );
}

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** Letters for a booth, which has no keyboard. `caps` writes every letter, or the first of each word, large. */
export function LetterKeys({ value, onChange, signs = '', caps }: { value: string; onChange: (value: string) => void; signs?: string; caps?: 'all' | 'words' }) {
  const large = caps === 'all' || (caps === 'words' && /(^|\s)$/.test(value));
  const type = (k: string) => onChange(value + k);
  const letter = `${key} flex-1 min-w-0 h-16 text-[1.75rem]`;
  return (
    <div className="w-full max-w-[46rem] grid gap-2.5">
      {ROWS.map((row, i) => (
        <div key={row} className={`flex gap-2.5 ${i === 2 ? 'px-[4.5%]' : ''}`}>
          {[...row].map((k) => {
            const shown = large ? k.toUpperCase() : k;
            return (
              <button key={k} type="button" onClick={() => type(shown)} className={letter}>
                {shown}
              </button>
            );
          })}
          {i === 3 && (
            <button type="button" aria-label="Delete" onClick={() => onChange(value.slice(0, -1))} className={`${letter} flex-[2]`}>
              <Delete className="w-8 h-8" />
            </button>
          )}
        </div>
      ))}
      <div className="flex gap-2.5">
        {[...signs].map((k) => (
          <button key={k} type="button" onClick={() => type(k)} className={letter}>
            {k}
          </button>
        ))}
        {caps === 'words' && <button type="button" aria-label="Space" onClick={() => type(' ')} className={`${letter} flex-[6]`} />}
      </div>
    </div>
  );
}

/** One thing to type, above whatever is on the screen. */
export function PadScreen({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const leave = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-[100] p-8 bg-stage text-stage-ink flex flex-col items-center justify-center gap-8">
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-8 right-8 w-14 h-14 rounded-2xl bg-stage-3 flex items-center justify-center cursor-pointer">
        <X className="w-8 h-8" />
      </button>
      <h2 className="poster text-[3.25rem] text-center">{title}</h2>
      {children}
    </div>
  );
}
