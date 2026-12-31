/**
 * The first start after installing QuickPic: what has to work before the photobox goes on by itself.
 * Pure module: unit tests import it directly.
 */
import type { PrinterInfo, PrinterState } from '../hardware/daemon-client.ts';
import { isProblem, type Check, type CheckId } from './checks.ts';

/** What guests can't do without. The rest can wait for Troubleshoot. */
const NEEDED: CheckId[] = ['internet', 'cloud', 'service', 'camera', 'printer'];

export const needed = (checks: Check[]): Check[] => NEEDED.flatMap((id) => checks.filter((c) => c.id === id && c.status !== 'skip'));

/** Only guests' prints are missing, so the photobox can start without them. */
export const onlyPrints = (checks: Check[]): boolean => needed(checks).filter(isProblem).every((c) => c.id === 'printer');

/** There is a photo printer. One that is switched off or out of paper counts too. */
export const isThere = (state: PrinterState): boolean => state !== 'missing' && state !== 'driver';

/** Programs that pose as a printer: they save a file or send a fax. */
const NO_PRINTER = /\b(pdf|xps|onenote|fax)\b/i;

/** The printers somebody may have meant, when none of them is a photo printer that QuickPic knows. */
export const realPrinters = (printers: PrinterInfo[]): PrinterInfo[] => printers.filter((p) => !NO_PRINTER.test(p.label));
