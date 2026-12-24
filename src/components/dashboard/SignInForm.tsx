'use client';

import { useState } from 'react';
import { createAccount, sendPasswordReset, signInWithEmail } from '@/lib/account';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { authProblem } from '@/lib/problem';
import type { UserProfile } from '@/types/photobooth';
import { ui } from './ui';

export function SignInForm({ onSignedIn }: { onSignedIn: (u: UserProfile) => void }) {
  const { t } = useDashT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signUp, setSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ key: DashKey; bad: boolean } | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } catch (err) {
      const key = authProblem(err);
      const verify = key === 'auth.verify';
      setNote({ key, bad: !verify });
      // The account exists now, so the next step is signing in.
      if (verify) setSignUp(false);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => run(async () => onSignedIn(await (signUp ? createAccount : signInWithEmail)(email.trim(), password)));

  const reset = () => {
    if (!email.trim()) return setNote({ key: 'auth.needEmail', bad: true });
    void run(async () => {
      await sendPasswordReset(email.trim());
      setNote({ key: 'auth.resetSent', bad: false });
    });
  };

  return (
    <main className="min-h-screen grid place-items-center px-5">
      <form
        className="w-full max-w-sm grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-[18px] font-semibold tracking-[-0.01em]">QuickPic</p>
        <h1 className="text-[32px] leading-none font-semibold tracking-[-0.02em]">{t(signUp ? 'auth.signUpTitle' : 'auth.title')}</h1>
        <label className={ui.label}>
          {t('auth.email')}
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${ui.input} h-12`} />
        </label>
        <label className={ui.label}>
          {t('auth.password')}
          <input
            type="password"
            autoComplete={signUp ? 'new-password' : 'current-password'}
            minLength={signUp ? 6 : undefined}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${ui.input} h-12`}
          />
        </label>
        {note && (
          <p role={note.bad ? 'alert' : 'status'} className={`text-[16px] ${note.bad ? 'text-negative' : ''}`}>
            {t(note.key)}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${ui.primary} h-12`}>
          {t(signUp ? 'auth.signUp' : 'auth.submit')}
        </button>
        <div className="flex flex-wrap justify-between gap-x-4">
          <button
            type="button"
            onClick={() => {
              setSignUp(!signUp);
              setNote(null);
            }}
            className="h-10 text-[15px] text-muted hover:text-ink cursor-pointer"
          >
            {t(signUp ? 'auth.haveAccount' : 'auth.newAccount')}
          </button>
          {!signUp && (
            <button type="button" onClick={reset} disabled={busy} className="h-10 text-[15px] text-muted hover:text-ink cursor-pointer">
              {t('auth.forgot')}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
