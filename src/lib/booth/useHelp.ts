'use client';

import { useEffect, useRef, useState } from 'react';
import { timeNow } from '@/lib/clock';
import { within } from '@/lib/problem';
import { fixAll, look, restartBooth, type BoothNow } from './fixes';
import { helpDue, NOTHING_FOUND, type Checkup, type HelpRequest, type Wants } from './help';
import { reportCheckup, type BoothDoc } from './repo';
import type { Report } from './troubleshoot';

/** Without internet the cloud never confirms anything. */
const TELL_MS = 5_000;
/** Longer than all fixes together. The start screen must never stay covered. */
const WORK_MS = 90_000;

/**
 * Does what the dashboard's Troubleshoot asks for, once nobody uses the photobox. Tells what it is doing
 * while a guest had better not start.
 */
export function useHelp(booth: BoothDoc | null, now: BoothNow, free: boolean): Exclude<Wants, 'check'> | null {
  const [doing, setDoing] = useState<Exclude<Wants, 'check'> | null>(null);
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });
  /** Since the app started: the request it has taken on, and the one it has asked to wait. */
  const taken = useRef('');
  const waiting = useRef('');

  useEffect(() => {
    const help = booth?.help;
    if (!help || taken.current === help.id) return;
    const wants = helpDue(help, booth.checkup, timeNow());
    if (!wants) return;
    const tell = (state: Checkup['state'], report: Report = NOTHING_FOUND) =>
      within(TELL_MS, reportCheckup(latest.current.pairing, { ...report, helpId: help.id, state, at: timeNow() })).catch((err) => console.warn('Troubleshoot not answered:', err));

    if (!free) {
      if (waiting.current !== help.id) void tell('busy');
      waiting.current = help.id;
      return;
    }
    taken.current = help.id;
    void within(WORK_MS, work(help, wants, tell, () => latest.current, setDoing))
      .catch((err) => console.warn('Troubleshoot failed:', err))
      .finally(() => setDoing(null));
  }, [booth, free]);

  return doing;
}

async function work(
  help: HelpRequest,
  wants: Wants,
  tell: (state: Checkup['state'], report?: Report) => Promise<unknown>,
  booth: () => BoothNow,
  show: (doing: Exclude<Wants, 'check'>) => void
) {
  console.warn('[Troubleshoot] From the dashboard:', wants);
  if (wants !== 'check') {
    show(wants);
    await tell('working');
  }
  // It answers after the restart.
  if (wants === 'restart' && (await restartBooth())) return new Promise(() => {});
  await tell('done', wants === 'fix' ? await fixAll(booth) : { ...NOTHING_FOUND, checks: await look(booth()) });
}
