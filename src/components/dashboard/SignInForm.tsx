'use client';

import React, { useState } from 'react';
import { createAccount, signInWithEmail, type UserProfile } from '@/lib/firebase';
import { useDashT } from '@/lib/dashStrings';

export function SignInForm({ onSignedIn }: { onSignedIn: (u: UserProfile) => void }) {
  const { t } = useDashT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [signUp, setSignUp] = useState(false);

  const submit = async () => {
    setBusy(true);
    setFailed(false);
    try {
      onSignedIn(await (signUp ? createAccount : signInWithEmail)(email.trim(), password));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-paper text-ink font-display grid place-items-center px-5">
      <form
        className="w-full max-w-sm grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-[18px] font-semibold tracking-[-0.01em]">QuickPic</p>
        <h1 className="text-[32px] leading-none font-semibold tracking-[-0.02em]">{t(signUp ? 'auth.signUpTitle' : 'auth.title')}</h1>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('auth.email')}
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]"
          />
        </label>
        <label className="grid gap-1 text-[14px] text-muted">
          {t('auth.password')}
          <input
            type="password"
            autoComplete={signUp ? 'new-password' : 'current-password'}
            minLength={signUp ? 6 : undefined}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-12 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]"
          />
        </label>
        {failed && <p className="text-[15px] text-negative">{t(signUp ? 'auth.signUpFailed' : 'auth.failed')}</p>}
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50"
        >
          {t(signUp ? 'auth.signUp' : 'auth.submit')}
        </button>
        <button
          type="button"
          onClick={() => {
            setSignUp(!signUp);
            setFailed(false);
          }}
          className="h-10 text-[15px] text-muted hover:text-ink cursor-pointer"
        >
          {t(signUp ? 'auth.haveAccount' : 'auth.newAccount')}
        </button>
      </form>
    </main>
  );
}
