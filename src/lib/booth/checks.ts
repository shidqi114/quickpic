/**
 * What Troubleshoot's checks, fixes and answers are called. The dashboard uses these too, and everybody can
 * load its code: how a booth finds its problems stays in troubleshoot.ts, which only paired booths get.
 * Pure module: unit tests import it directly.
 */
export const CHECK_STATUSES = ['ok', 'warn', 'fail', 'skip'] as const;
/** 'fail': guests notice. 'warn': they will, or something waits. 'skip': this booth doesn't use it. */
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export const CHECK_IDS = ['internet', 'cloud', 'service', 'camera', 'printer', 'paper', 'prints', 'uploads', 'sales', 'settings', 'storage', 'clock', 'speed', 'update'] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** Fixes the booth runs by itself: they lose nothing and need no hands. */
export const AUTO_FIXES = ['restartService', 'restartCamera', 'resumePrinter', 'sync', 'upload', 'send'] as const;
export type AutoFix = (typeof AUTO_FIXES)[number];
export const STAFF_FIXES = ['newPaper', 'openSessions', 'reload', 'install'] as const;
/** What takes a person standing at the booth. */
export type StaffFix = (typeof STAFF_FIXES)[number];

export interface Check {
  id: CheckId;
  status: CheckStatus;
  /** What exactly, such as the state of the printer. */
  tag?: string;
  /** The number that goes with it: sheets left, photos waiting. */
  n?: number;
  fix?: AutoFix | StaffFix;
}

export interface Report {
  checks: Check[];
  /** Problems that are gone now. */
  fixed: CheckId[];
  /** Everything that was tried. A problem that is still there takes a person. */
  tried: AutoFix[];
}

export const isProblem = (c: Check) => c.status === 'fail' || c.status === 'warn';

/** What the booth can do by itself about these problems, each fix once. */
export function autoFixes(checks: Check[]): AutoFix[] {
  const wanted = checks.filter(isProblem).map((c) => c.fix);
  return AUTO_FIXES.filter((f) => wanted.includes(f));
}
