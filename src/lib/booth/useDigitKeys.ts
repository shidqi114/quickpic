import { useEffect, useEffectEvent } from 'react';

/** Lets a number pad take a keyboard as well: digits, Backspace as "del", and a pasted number. */
export function useDigitKeys(press: (key: string) => void, paste?: (digits: string) => void) {
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
  });
  const clip = useEffectEvent((e: ClipboardEvent) => {
    const digits = e.clipboardData?.getData('text').replace(/\D/g, '');
    if (digits) paste?.(digits);
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => key(e);
    const onPaste = (e: ClipboardEvent) => clip(e);
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, []);
}
