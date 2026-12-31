'use client';

import { useEffect } from 'react';
import { authHeader } from '@/lib/authHeader';
import { isFirebaseConfigured } from '@/lib/firebase';
import { repeat } from './repeat';
import type { LocalPairing } from './repo';

const PASS_URL = '/api/booth/pass';
const DAY_MS = 86_400_000;
const WAIT_MS = 15_000;
const TRIED = 'quickpic_door';
/** Between two tries to load the booth. */
export const NEXT_TRY_MS = 60_000;

/** What the server says about this computer: paired or not, or nothing yet. */
export type PassAnswer = 'paired' | 'unpaired' | 'unknown';

/** Asks for the pass with which the server hands this computer the booth. It is kept as a cookie that scripts can't read. */
export async function askPass(): Promise<PassAnswer> {
  try {
    const res = await fetch(PASS_URL, { method: 'POST', headers: await authHeader(), signal: AbortSignal.timeout(WAIT_MS) });
    if (res.ok) return 'paired';
    return res.status === 403 ? 'unpaired' : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** With a pass, this same address shows the booth. False if it has just been tried: then the browser didn't keep the pass. */
export function enterBooth(): boolean {
  if (Date.now() - Number(sessionStorage.getItem(TRIED) ?? 0) < NEXT_TRY_MS) return false;
  sessionStorage.setItem(TRIED, String(Date.now()));
  window.location.reload();
  return true;
}

/** Keeps the pass of a paired photobox fresh, and gives it back once the photobox isn't paired any more. */
export function usePass(pairing: LocalPairing | null | undefined) {
  useEffect(() => sessionStorage.removeItem(TRIED), []);
  useEffect(() => {
    if (!isFirebaseConfigured || pairing === undefined) return;
    if (pairing) return repeat(DAY_MS, askPass);
    void fetch(PASS_URL, { method: 'DELETE' }).catch(() => {});
  }, [pairing]);
}
