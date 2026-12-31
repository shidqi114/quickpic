'use client';

import { useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Wants } from '@/lib/booth/help';
import { autoFixes, isProblem, type Check } from '@/lib/booth/troubleshoot';
import { checkSays, checkSteps, checkTitle, isAutoFix, problemMessage } from '@/lib/booth/troubleshootText';
import { timeNow } from '@/lib/clock';
import { askHelp, watchPhotobox, type BoothRow } from '@/lib/dashboard/boothRepo';
import { isOnline } from '@/lib/dashboard/stats';
import { useEvery, useLoad, useWatch } from '@/lib/dashboard/useLoad';
import { useDashT, type DashKey } from '@/lib/dashStrings';
import { TARGETS } from '@/lib/perf';
import { Dialog, LoadError, ui } from './ui';

const DOING: Record<Wants, DashKey> = { check: 'help.checking', fix: 'help.fixing', restart: 'help.restarting' };
/** What is wrong with a photobox that gives no answer. */
const AWAY: Check[] = [{ id: 'internet', status: 'fail', tag: 'away' }];
/** How long to wait for the photobox's next word. */
const PATIENCE = { asked: TARGETS.remote.ms, working: 100_000, busy: Infinity, done: Infinity };

/** Has a photobox check and fix itself, and says what whoever stands there can do about the rest. */
export function TroubleshootDialog({ booth, onClose }: { booth: BoothRow; onClose: () => void }) {
  const { t, lang } = useDashT();
  const [now, setNow] = useState(timeNow);
  useEvery(1_000, () => setNow(timeNow()));
  const latest = useWatch<BoothRow>(useCallback((onData, onError) => watchPhotobox(booth, onData, onError), [booth])).data ?? booth;
  /** A new one each time, so that the same can be asked again. */
  const [order, setOrder] = useState<{ wants: Wants }>({ wants: 'check' });
  const asked = useLoad(useCallback(() => askHelp(booth, order.wants), [booth, order]));

  const checkup = !asked.busy && latest.checkup?.helpId === asked.data?.id ? latest.checkup : undefined;
  const state = checkup?.state ?? 'asked';
  const away = !asked.busy && asked.data !== undefined && state !== 'done' && (now - (checkup?.at ?? asked.data.at) > PATIENCE[state] || !isOnline(latest.lastSeenAt, now));
  const checks = away ? AWAY : state === 'done' && checkup ? checkup.checks : null;
  const problems = checks?.filter(isProblem) ?? [];
  const fine = checks?.filter((c) => c.status === 'ok') ?? [];
  const canFix = autoFixes(problems).some((f) => !checkup?.tried.includes(f));

  const button = (label: DashKey, wants: Wants, look = ui.second) => (
    <button type="button" onClick={() => setOrder({ wants })} className={look}>
      {t(label)}
    </button>
  );
  const works = (label: DashKey, list: Check[], tone: string) =>
    list.length > 0 && (
      <p className={`text-[15px] ${tone}`}>
        {t(label)}: {list.map((c) => checkTitle(c.id, lang)).join(', ')}
      </p>
    );

  return (
    <Dialog shape="wide" title={t('help.title', { name: booth.name })} onClose={onClose}>
      {asked.error ? (
        <LoadError of={asked} />
      ) : !checks ? (
        <p role="status" className="min-h-24 flex items-center gap-3 text-[16px]">
          <Loader2 className="w-5 h-5 shrink-0 animate-spin text-muted" />
          {t(state === 'busy' ? 'help.busy' : DOING[order.wants])}
        </p>
      ) : (
        <>
          {problems.length === 0 ? (
            <p role="status" className="text-[16px] font-medium text-positive">
              {t('help.fine')}
            </p>
          ) : (
            <ul role="status" className={`${ui.card} divide-y divide-paper-line`}>
              {problems.map((c) => (
                <li key={c.id} className="px-4 py-4 grid gap-1.5 text-[16px]">
                  <h3 className="font-semibold">{checkTitle(c.id, lang)}</h3>
                  <p className={c.status === 'fail' ? 'text-negative' : ''}>{checkSays(c, lang)}</p>
                  {/* The photobox tries what it can before somebody has to go there. */}
                  {(!isAutoFix(c.fix) || checkup?.tried.includes(c.fix)) && (
                    <ol className="pl-5 list-decimal grid gap-1 text-[15px]">
                      {checkSteps(c, lang).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ul>
          )}
          {works('help.fixed', fine.filter((c) => checkup?.fixed.includes(c.id)), 'text-positive')}
          {works('help.works', fine.filter((c) => !checkup?.fixed.includes(c.id)), 'text-muted')}
          {/* What helps most is the blue one: the photobox's own fix, else somebody who goes there. */}
          <div className="grid sm:flex sm:justify-end gap-2">
            {!away && button('help.restart', 'restart')}
            {!canFix && button('help.again', 'check', problems.length ? ui.second : ui.primary)}
            {problems.length > 0 && (
              <a href={`https://wa.me/?text=${encodeURIComponent(problemMessage(booth.name, problems, lang))}`} target="_blank" rel="noopener noreferrer" className={canFix ? ui.second : ui.primary}>
                {t('help.send')}
              </a>
            )}
            {canFix && button('help.fix', 'fix', ui.primary)}
          </div>
        </>
      )}
    </Dialog>
  );
}
