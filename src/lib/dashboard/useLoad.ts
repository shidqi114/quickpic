import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { problemOf, type Problem } from '@/lib/problem';

export interface Loaded<T> {
  /** Undefined until the first read is done. Kept while a new read runs. */
  data: T | undefined;
  error: Problem | null;
  busy: boolean;
  reload: () => void;
  /** Shows a change that is already saved, without another read. */
  change: (next: (data: T) => T) => void;
}

type Source<T> = (onData: (data: T) => void, onError: (err: unknown) => void) => () => void;

/** The last data of the pages that keep it, for as long as this tab is open. */
const kept = new Map<string, unknown>();

/**
 * Follows a source of data. `source` has to be memoised: a new one starts over and keeps the old data on screen.
 * With a name in `keep`, a page that is opened again starts with what it had last. The name has to say whose data it is.
 */
export function useWatch<T>(source: Source<T>, keep?: string): Loaded<T> {
  const [attempt, setAttempt] = useState(0);
  const run = useMemo(() => ({ source, attempt }), [source, attempt]);
  const [state, setState] = useState<{ data?: T; error: Problem | null; run?: object }>(() => ({ data: keep ? (kept.get(keep) as T | undefined) : undefined, error: null }));

  useEffect(
    () =>
      run.source(
        (data) => {
          if (keep) kept.set(keep, data);
          setState({ data, error: null, run });
        },
        (err) => {
          console.warn('Loading failed:', err);
          setState((s) => ({ ...s, error: problemOf(err), run }));
        }
      ),
    [run, keep]
  );

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const change = useCallback((next: (data: T) => T) => setState((s) => (s.data === undefined ? s : { ...s, data: next(s.data) })), []);
  return { data: state.data, error: state.error, busy: state.run !== run, reload, change };
}

/** Reads something once, and again on `reload`. `read` has to be memoised. */
export function useLoad<T>(read: () => Promise<T>, keep?: string): Loaded<T> {
  return useWatch(
    useCallback<Source<T>>(
      (onData, onError) => {
        let live = true;
        read().then(
          (data) => live && onData(data),
          (err) => live && onError(err)
        );
        return () => {
          live = false;
        };
      },
      [read]
    ),
    keep
  );
}

/** Runs something every `ms` while the page is in view, and as soon as it comes back into view. */
export function useEvery(ms: number, run: () => void) {
  const tick = useEffectEvent(run);
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < ms) return;
      last = Date.now();
      tick();
    };
    const timer = setInterval(check, Math.min(ms, 5_000));
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [ms]);
}
