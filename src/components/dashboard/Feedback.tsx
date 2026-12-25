'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { problemOf, type Problem } from '@/lib/problem';
import { Dialog, ui } from './ui';

interface Question {
  text: string;
  /** What the confirming button says. */
  action: string;
}

interface Feedback {
  /** Asks before something that can't be undone. */
  ask: (q: Question) => Promise<boolean>;
  /** Shows a short note for a few seconds. */
  tell: (text: string, bad?: boolean) => void;
  /** Runs a save, says when it fails, and answers whether it worked. `done` is the note for a save that did. */
  act: (work: () => Promise<unknown>, done?: string) => Promise<boolean>;
}

const NOT_SAVED: Record<Problem, DashKey> = { offline: 'common.offline', denied: 'common.denied', gone: 'photobox.gone', failed: 'common.notSaved' };

const Context = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const value = useContext(Context);
  if (!value) throw new Error('useFeedback needs FeedbackProvider');
  return value;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { t } = useDashT();
  const [question, setQuestion] = useState<(Question & { answer: (ok: boolean) => void }) | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean; id: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const ask = useCallback((q: Question) => new Promise<boolean>((answer) => setQuestion({ ...q, answer })), []);
  const tell = useCallback((text: string, bad = false) => setNote((n) => ({ text, bad, id: (n?.id ?? 0) + 1 })), []);
  const act = useCallback(
    async (work: () => Promise<unknown>, done?: string) => {
      // What went wrong the last time no longer counts.
      setNote(null);
      try {
        await work();
      } catch (err) {
        console.warn('Saving failed:', err);
        tell(t(NOT_SAVED[problemOf(err)]), true);
        return false;
      }
      if (done) tell(done);
      return true;
    },
    [t, tell]
  );

  useEffect(() => {
    if (!note) return;
    // A popover sits above open dialogs.
    bar.current?.showPopover();
    const timer = setTimeout(() => setNote(null), note.bad ? 7_000 : 2_500);
    return () => clearTimeout(timer);
  }, [note]);

  const settle = (ok: boolean) => {
    question?.answer(ok);
    setQuestion(null);
  };

  return (
    <Context.Provider value={useMemo(() => ({ ask, tell, act }), [ask, tell, act])}>
      {children}
      {question && (
        <Dialog plain title={question.text} onClose={() => settle(false)}>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => settle(false)} className={ui.second}>
              {t('common.cancel')}
            </button>
            <button type="button" onClick={() => settle(true)} className={ui.danger}>
              {question.action}
            </button>
          </div>
        </Dialog>
      )}
      {note && (
        <div
          key={note.id}
          ref={bar}
          popover="manual"
          role={note.bad ? 'alert' : 'status'}
          className={`top-4 bottom-auto inset-x-0 mx-auto max-w-[calc(100%-32px)] rounded-xl px-5 py-3 text-[16px] font-medium text-white shadow-[0_10px_30px_rgb(0_0_0/0.25)] animate-pop-in ${note.bad ? 'bg-negative' : 'bg-ink'}`}
        >
          {note.text}
        </div>
      )}
    </Context.Provider>
  );
}
