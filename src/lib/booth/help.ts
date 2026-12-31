/**
 * Troubleshoot from the dashboard: somebody asks there, and the photobox looks at itself and answers.
 * Both stand on the photobox's own record, which it follows anyway.
 * Pure module: unit tests import it directly.
 */
import { countIn, isMap, listIn, mapIn, textIn, timeIn } from '../clean.ts';
import { AUTO_FIXES, CHECK_IDS, CHECK_STATUSES, STAFF_FIXES, type Check, type Report } from './troubleshoot.ts';

const WANTS = ['check', 'fix', 'restart'] as const;
/** 'check': only look. 'fix': also do what needs no hands. 'restart': start the app and its hardware service again. */
export type Wants = (typeof WANTS)[number];

export interface HelpRequest {
  id: string;
  wants: Wants;
  at: number;
}

const STATES = ['busy', 'working', 'done'] as const;

export interface Checkup extends Report {
  /** The request that it answers. */
  helpId: string;
  /** 'busy': somebody uses the photobox, so it answers later. 'working': it is fixing itself or starting again. */
  state: (typeof STATES)[number];
  at: number;
}

/** Nobody waits for an answer any longer. */
export const HELP_MS = 15 * 60_000;

export const NOTHING_FOUND: Report = { checks: [], fixed: [], tried: [] };

const oneOf = <T extends string>(all: readonly T[], v: unknown) => all.find((x) => x === v);

export function toHelp(raw: unknown): HelpRequest | undefined {
  if (!isMap(raw)) return undefined;
  const wants = oneOf(WANTS, raw.wants);
  const id = textIn(raw.id);
  return wants && id ? { id, wants, at: timeIn(raw.at) } : undefined;
}

function toCheck(raw: unknown): Check | null {
  const c = mapIn(raw);
  const id = oneOf(CHECK_IDS, c.id);
  const status = oneOf(CHECK_STATUSES, c.status);
  if (!id || !status) return null;
  const tag = textIn(c.tag);
  const fix = oneOf([...AUTO_FIXES, ...STAFF_FIXES], c.fix);
  return { id, status, ...(tag ? { tag } : {}), ...(typeof c.n === 'number' ? { n: countIn(c.n) } : {}), ...(fix ? { fix } : {}) };
}

const known = <T extends string>(all: readonly T[], raw: unknown) => listIn(raw, (v) => oneOf(all, v)).filter((v) => v !== undefined);

export function toCheckup(raw: unknown): Checkup | undefined {
  if (!isMap(raw)) return undefined;
  const state = oneOf(STATES, raw.state);
  if (!state) return undefined;
  return {
    helpId: textIn(raw.helpId),
    state,
    at: timeIn(raw.at),
    checks: listIn(raw.checks, toCheck).filter((c) => c !== null),
    fixed: known(CHECK_IDS, raw.fixed),
    tried: known(AUTO_FIXES, raw.tried),
  };
}

/** What a photobox still has to do about a request. */
export function helpDue(help: HelpRequest | undefined, checkup: Checkup | undefined, now: number): Wants | null {
  if (!help || now - help.at > HELP_MS) return null;
  if (checkup?.helpId !== help.id || checkup.state === 'busy') return help.wants;
  if (checkup.state === 'done') return null;
  // It was interrupted, or it is back after the restart that was asked for.
  return help.wants === 'restart' ? 'check' : help.wants;
}
