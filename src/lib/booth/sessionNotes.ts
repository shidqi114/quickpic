// What this computer remembers about a finished session: the prints it still owes, and a price typed later.
// Kept apart from the saved sessions: a late upload rewrites those with their first state.
import type { PrintFailure } from '../hardware/daemon-client.ts';

const FAILED = 'quickpic_failed_prints';
const PRICES = 'quickpic_late_prices';
/** Prints made since staff last changed the paper, per booth, so the booth can warn before a roll runs out. */
const PAPER = 'quickpic_prints_since_reload';
const KEEP = 100;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** A number per session. */
type Notes = Record<string, number>;
const store = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

function read(key: string, s: Store | null): Notes {
  try {
    const saved = JSON.parse(s?.getItem(key) || '{}');
    // Failed prints used to be a list of sessions, without the number of prints.
    const entries: Array<[unknown, unknown]> = Array.isArray(saved) ? saved.map((id) => [id, 0]) : Object.entries(saved ?? {});
    return Object.fromEntries(entries.filter((e): e is [string, number] => typeof e[0] === 'string' && typeof e[1] === 'number'));
  } catch {
    return {};
  }
}

function write(key: string, sessionId: string, value: number | null, s: Store | null) {
  const notes = read(key, s);
  delete notes[sessionId];
  if (value !== null) notes[sessionId] = value;
  try {
    s?.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(notes).slice(-KEEP))));
  } catch {
    // Storage full: staff still see the message on screen.
  }
}

/** Sessions whose prints never came out, with how many. Staff print them again without charge. */
export const failedPrints = (s: Store | null = store()) => read(FAILED, s);

/** Call after every print of a session: remembers a failure, and forgets it once a print goes through. */
export const recordPrint = (sessionId: string, ok: boolean, prints: number, s: Store | null = store()) => write(FAILED, sessionId, ok ? null : prints, s);

/** Prices typed after free sessions. Each session gets one at most. */
export const latePrices = (s: Store | null = store()) => read(PRICES, s);

export const recordLatePrice = (sessionId: string, amount: number, s: Store | null = store()) => write(PRICES, sessionId, amount, s);

/** How many prints this booth has made since staff last changed the paper. */
export const printsSinceReload = (boothId: string, s: Store | null = store()): number => read(PAPER, s)[boothId] ?? 0;

/** Adds to the prints-since-reload count after prints actually leave for the printer. */
export const addPrintsMade = (boothId: string, prints: number, s: Store | null = store()) => {
  if (prints > 0) write(PAPER, boothId, printsSinceReload(boothId, s) + prints, s);
};

/** Staff changed the paper: start the count again. */
export const resetPrintsSinceReload = (boothId: string, s: Store | null = store()) => write(PAPER, boothId, 0, s);

const TEXT: Record<PrintFailure, string> = {
  missing: 'No printer',
  offline: 'Printer offline',
  paper: 'Out of paper',
  stopped: 'Printer stopped',
  image: 'Print failed',
  error: 'Print failed',
};

export const printFailureText = (reason: PrintFailure) => TEXT[reason] ?? 'Print failed';
