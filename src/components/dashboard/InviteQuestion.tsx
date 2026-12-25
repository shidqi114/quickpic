'use client';

import { useCallback, useState } from 'react';
import { answerInvite, type Account } from '@/lib/account';
import { listBooths } from '@/lib/dashboard/boothRepo';
import type { Invite } from '@/lib/dashboard/members';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { useFeedback } from './Feedback';
import { Ready, ui } from './ui';

/** Asks someone who was invited whether they join that team. */
export function InviteQuestion({ user, invite, onAnswered, signOut }: { user: Account; invite: Invite; onAnswered: (user: Account) => void; signOut: () => void }) {
  const { t } = useDashT();
  const { act } = useFeedback();
  const [busy, setBusy] = useState(false);
  const { uid, ownerId } = user;
  // On somebody else's team an account no longer sees its own photoboxes.
  const ownBooths = useLoad(useCallback(async () => (ownerId ? 0 : (await listBooths(uid)).length), [uid, ownerId]));

  const answer = async (join: boolean) => {
    setBusy(true);
    await act(async () => onAnswered(await answerInvite(user, invite, join)));
    setBusy(false);
  };

  return (
    <main className="min-h-dvh grid place-items-center px-5">
      <title>QuickPic</title>
      <Ready of={ownBooths}>
        {(own) => (
          <div className="grid gap-5 max-w-sm justify-items-start">
            <h1 className="poster text-[48px]">{t('invite.title')}</h1>
            {invite.by && <p className="text-[18px] break-words min-w-0 max-w-full">{t('invite.by', { by: invite.by })}</p>}
            {own > 0 && <p className="text-[18px]">{t('invite.ownBooths')}</p>}
            <div className="flex flex-wrap gap-2">
              {own === 0 && (
                <button type="button" disabled={busy} onClick={() => void answer(true)} className={ui.primary}>
                  {t('invite.join')}
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => void answer(false)} className={ui.second}>
                {t('invite.decline')}
              </button>
            </div>
          </div>
        )}
      </Ready>
      <button type="button" onClick={signOut} className={ui.ghost}>
        {t('auth.signOut')}
      </button>
    </main>
  );
}
