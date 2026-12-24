// Sessions whose strips never came out. Staff print them again without charge.
// Kept apart from the saved sessions: a late upload rewrites those with their first state.
import type { PrintFailure } from '../hardware/daemon-client.ts';

const KEY = 'quickpic_failed_prints';
const KEEP = 100;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function failedPrints(s: Store | null = store()): string[] {
  try {
    const list = JSON.parse(s?.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Call after every print of a session: remembers a failure, forgets it once a print goes through. */
export function recordPrint(sessionId: string, ok: boolean, s: Store | null = store()) {
  const rest = failedPrints(s).filter((id) => id !== sessionId);
  try {
    s?.setItem(KEY, JSON.stringify(ok ? rest : [...rest, sessionId].slice(-KEEP)));
  } catch {
    // Storage full: the guest still sees the message on screen.
  }
}

const TEXT: Record<PrintFailure, string> = {
  missing: 'No printer',
  offline: 'Printer offline',
  paper: 'Out of paper',
  stopped: 'Printer stopped',
  image: 'Print failed',
  error: 'Print failed',
};

export const printFailureText = (reason: PrintFailure) => TEXT[reason] ?? 'Print failed';
