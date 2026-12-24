// What a booth reports about itself so the Owner sees trouble from the dashboard.
// Pure module: unit tests import it directly.
import type { PrinterState } from '../hardware/daemon-client.ts';

export interface BoothHealth {
  /** 'off': printing is turned off for this booth. */
  printer: PrinterState | 'off';
  /** Sessions still waiting to upload. */
  uploads: number;
  at: number;
}

export const sameHealth = (a: BoothHealth | undefined, b: Pick<BoothHealth, 'printer' | 'uploads'>) =>
  a?.printer === b.printer && a.uploads === b.uploads;

export type BoothProblem = { key: `photobox.printer.${Exclude<PrinterState, 'ready'>}` } | { key: 'photobox.uploads'; n: number };

/** Only what needs someone's attention; a healthy booth has none. */
export function boothProblems(h: BoothHealth | undefined): BoothProblem[] {
  const out: BoothProblem[] = [];
  if (!h) return out;
  if (h.printer !== 'ready' && h.printer !== 'off') out.push({ key: `photobox.printer.${h.printer}` });
  if (h.uploads > 0) out.push({ key: 'photobox.uploads', n: h.uploads });
  return out;
}
