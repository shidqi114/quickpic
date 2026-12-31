// What a booth reports about itself so the Owner sees trouble from the dashboard.
// Pure module: unit tests import it directly.
import { countIn, isMap, timeIn } from '../clean.ts';
import type { PrinterState } from '../hardware/daemon-client.ts';
import type { Check } from './checks.ts';

const TROUBLES = ['service', 'cameraStuck', 'cameraGone'] as const;
/** The program behind the camera and printer doesn't answer, or guests get the webcam in place of the Canon. */
export type HardwareTrouble = (typeof TROUBLES)[number];

export interface BoothHealth {
  /** 'off': printing is turned off for this booth. */
  printer: PrinterState | 'off';
  /** Sessions still waiting to upload. */
  uploads: number;
  trouble?: HardwareTrouble;
  at: number;
}

const PRINTERS: BoothHealth['printer'][] = ['ready', 'offline', 'paper', 'stopped', 'missing', 'driver', 'off'];

/** The report on a booth's record, if there is one. */
export function toHealth(raw: unknown): BoothHealth | undefined {
  if (!isMap(raw)) return undefined;
  const trouble = TROUBLES.find((x) => x === raw.trouble);
  return { printer: PRINTERS.find((p) => p === raw.printer) ?? 'off', uploads: countIn(raw.uploads), ...(trouble ? { trouble } : {}), at: timeIn(raw.at) };
}

export const sameHealth = (a: BoothHealth | undefined, b: Omit<BoothHealth, 'at'>) => a?.printer === b.printer && a.uploads === b.uploads && a.trouble === b.trouble;

/** What the dashboard hears about the hardware beyond the printer. */
export function troubleIn(checks: Check[]): HardwareTrouble | undefined {
  const failed = (id: Check['id'], tag: string) => checks.some((c) => c.id === id && c.status === 'fail' && c.tag === tag);
  if (failed('service', 'down')) return 'service';
  return failed('camera', 'stuck') ? 'cameraStuck' : failed('camera', 'gone') ? 'cameraGone' : undefined;
}

export type BoothProblem = { key: `photobox.printer.${Exclude<PrinterState, 'ready'>}` | `photobox.trouble.${HardwareTrouble}` } | { key: 'photobox.uploads'; n: number };

/** Only what needs someone's attention; a healthy booth has none. */
export function boothProblems(h: BoothHealth | undefined): BoothProblem[] {
  const out: BoothProblem[] = [];
  if (!h) return out;
  if (h.trouble) out.push({ key: `photobox.trouble.${h.trouble}` });
  // Without its service nobody knows how the printer is.
  if (h.printer !== 'ready' && h.printer !== 'off' && h.trouble !== 'service') out.push({ key: `photobox.printer.${h.printer}` });
  if (h.uploads > 0) out.push({ key: 'photobox.uploads', n: h.uploads });
  return out;
}
