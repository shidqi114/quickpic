'use client';

import { useState } from 'react';
import { createAccount, sendPasswordReset, signInWithEmail } from '@/lib/account';
import { FramePreview } from '@/components/ui/FramePreview';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { authProblem } from '@/lib/problem';
import { PAGES, type PageKey } from '@/lib/site/pages';
import type { UserProfile } from '@/types/photobooth';
import { ui } from './ui';

export function SignInForm({ onSignedIn }: { onSignedIn: (u: UserProfile) => void }) {
  const { t, lang } = useDashT();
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

  const sitePage = (key: PageKey) => (
    <a href={PAGES[key].path[lang]} target="_blank" className="text-ink underline underline-offset-4">
      {PAGES[key].name[lang]}
    </a>
  );

  return (
    <main className="min-h-dvh grid max-lg:grid-rows-[auto_1fr] lg:grid-cols-2">
      <Prints />
      <form
        className="w-full max-w-sm mx-auto px-5 py-10 lg:self-center grid content-start gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1 className="poster text-[48px] pb-2">{t(signUp ? 'auth.signUpTitle' : 'auth.title')}</h1>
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
        {signUp && (
          <p className="text-[15px] text-muted">
            {t('auth.agree')} {sitePage('terms')} {t('auth.and')} {sitePage('privacy')}.
          </p>
        )}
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

/** The blue side of the page: the name, and prints waiting for photos. */
function Prints() {
  const print = (id: string, place: string) => {
    const template = FRAME_TEMPLATES.find((f) => f.id === id)!;
    return (
      <div className={`absolute shadow-[0_18px_44px_rgb(0_0_0/0.35)] ${place}`}>
        <FramePreview template={template} width="100%" />
      </div>
    );
  };
  return (
    <div className="relative overflow-hidden bg-accent text-white h-44 lg:h-auto px-5 py-6 lg:p-12">
      <p className="poster text-[52px] lg:text-[clamp(90px,11vw,190px)]">QuickPic</p>
      <div aria-hidden>
        {print('tpl-strip-3-classic', 'w-16 right-24 top-9 -rotate-6 lg:w-[14vw] lg:right-auto lg:left-[8%] lg:top-[38%]')}
        {print('tpl-4r-grid-2x2', 'max-lg:hidden w-[20vw] left-[37%] top-[46%] rotate-3')}
        {print('tpl-strip-4-neon', 'w-16 right-5 top-5 rotate-6 lg:w-[12vw] lg:right-[6%] lg:top-[32%]')}
      </div>
    </div>
  );
}
