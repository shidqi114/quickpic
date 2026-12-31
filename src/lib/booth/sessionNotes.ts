// What this computer remembers about a finished session: the prints it still owes, and a price typed later.
// Kept apart from the saved sessions: a late upload rewrites those with their first state.
import type { PrintFailure } from '../hardware/daemon-client.ts';

const FAILED = 'quickpic_failed_prints';
const PRICES = 'quickpic_late_prices';
const PAPER = 'quickpic_sheets_used';
const JOBS = 'quickpic_print_jobs';
const PICKUPS = 'quickpic_pickups';
const KEEP = 100;
/** Far more than a printer's queue ever holds. */
const KEEP_JOBS = 30;

interface Job {
  jobId: string;
  sessionId: string;
  prints: number;
}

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

/** Failed prints that the cloud knows of, with how many, so that guests can collect them. 0 while this booth prints one. */
export const toldPickups = (s: Store | null = store()) => read(PICKUPS, s);

export const recordPickup = (sessionId: string, prints: number | null, s: Store | null = store()) => write(PICKUPS, sessionId, prints, s);

/** Remembers whose print a job of the printer is: a queue that has to be emptied must not lose it silently. */
export function recordJob(jobId: string, sessionId: string, prints: number, s: Store | null = store()) {
  try {
    const jobs = JSON.parse(s?.getItem(JOBS) || '[]') as Job[];
    s?.setItem(JOBS, JSON.stringify([{ jobId, sessionId, prints }, ...jobs.filter((j) => j.jobId !== jobId)].slice(0, KEEP_JOBS)));
  } catch {
    // Storage full, or not ours: staff can still find the session by its photo.
  }
}

/** The printer's queue was emptied: the booth owes these prints again. Answers how many sessions that are. */
export function dropJobs(jobIds: string[], s: Store | null = store()): number {
  try {
    const lost = (JSON.parse(s?.getItem(JOBS) || '[]') as Job[]).filter((j) => jobIds.includes(j.jobId));
    lost.forEach((j) => recordPrint(j.sessionId, false, j.prints, s));
    return lost.length;
  } catch {
    return 0;
  }
}

/** Prices typed after free sessions. Each session gets one at most. */
export const latePrices = (s: Store | null = store()) => read(PRICES, s);

export const recordLatePrice = (sessionId: string, amount: number, s: Store | null = store()) => write(PRICES, sessionId, amount, s);

/** 4x6 sheets printed since staff last changed the paper. Two strips share one sheet. */
export const sheetsUsed = (boothId: string, s: Store | null = store()): number => read(PAPER, s)[boothId] ?? 0;

export const addSheets = (boothId: string, sheets: number, s: Store | null = store()) => write(PAPER, boothId, sheetsUsed(boothId, s) + sheets, s);

/** Staff put in new paper. */
export const paperChanged = (boothId: string, s: Store | null = store()) => write(PAPER, boothId, 0, s);

const TEXT: Record<PrintFailure, string> = {
  missing: 'No printer',
  offline: 'Printer offline',
  paper: 'Out of paper',
  stopped: 'Printer stopped',
  image: 'Print failed',
  error: 'Print failed',
};

export const printFailureText = (reason: PrintFailure) => TEXT[reason] ?? 'Print failed';
