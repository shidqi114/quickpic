/**
 * Talks to the hardware daemon on this computer (http://127.0.0.1:8000):
 * takes DSLR photos and prints strips. Nothing here throws, so the booth keeps
 * running without a camera or printer, but a failure is always reported as one.
 */

export interface CaptureResult {
  success: boolean;
  imagePath?: string;
  base64?: string;
  error?: string;
}

/**
 * What the computer says about the printer. 'missing': none found, or no daemon. 'driver': a photo printer is
 * plugged in, but Windows can't use it without its maker's driver.
 */
export type PrinterState = 'ready' | 'offline' | 'paper' | 'stopped' | 'missing' | 'driver';

export interface PrinterInfo {
  name: string;
  label: string;
  state: PrinterState;
}

export interface PrinterStatus {
  /** Null when there is no printer to use. */
  name: string | null;
  label: string | null;
  state: PrinterState;
  printers: PrinterInfo[];
}

export type PrintFailure = Exclude<PrinterState, 'ready' | 'driver'> | 'image' | 'error';
/** `sheets`: 4x6 sheets it used. Two strips share one. */
export type PrintResult = { ok: true; jobId: string; sheets: number } | { ok: false; reason: PrintFailure };

const DEFAULT_DAEMON_URL = 'http://127.0.0.1:8000';

export function getHardwareDaemonUrl(): string {
  if (typeof window !== 'undefined') {
    return process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL || DEFAULT_DAEMON_URL;
  }
  return (
    process.env.HARDWARE_DAEMON_URL ||
    process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL ||
    DEFAULT_DAEMON_URL
  );
}

/**
 * Trigger physical DSLR capture via local Python daemon.
 * Returns the full-resolution JPEG as a data URL. A shot takes about 5 s on an
 * EOS R100 (mostly autofocus), so the default timeout leaves room for that.
 */
export async function triggerHardwareDslrCapture(
  timeoutMs: number = 20000,
  daemonUrl: string = getHardwareDaemonUrl()
): Promise<CaptureResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${daemonUrl}/camera/capture`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errorText = await res.text().catch(() => 'Unknown error');
      return {
        success: false,
        error: `Camera capture failed (HTTP ${res.status}): ${errorText}`,
      };
    }

    const data = await res.json();
    return {
      success: data.success ?? (data.status ? data.status === 'success' : Boolean(data.base64)),
      imagePath: data.imagePath || data.image_path,
      base64: data.base64 || data.imageBase64,
      error: data.error,
    };
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    const message = error instanceof Error ? error.message : 'Hardware daemon unreachable';
    return {
      success: false,
      error: `DSLR Capture Error: ${message}`,
    };
  }
}

/** Whether the camera and printer service on this computer answers. */
export async function serviceAnswers(daemonUrl: string): Promise<boolean> {
  try {
    return (await fetch(`${daemonUrl}/`, { signal: AbortSignal.timeout(2_500) })).ok;
  } catch {
    return false;
  }
}

/**
 * Whether there is a Canon, and whether it can be opened. `picture` also asks it for a picture from its live
 * view, the only proof that it works. That wakes the camera up, so it is not for a check that runs all day.
 */
export async function canonState(daemonUrl: string, picture: boolean): Promise<'ready' | 'stuck' | 'none'> {
  try {
    const res = await fetch(`${daemonUrl}/camera/status`, { signal: AbortSignal.timeout(5_000) });
    const camera = res.ok ? await res.json() : null;
    if (!camera?.connected) return camera?.usb_detected ? 'stuck' : 'none';
  } catch {
    return 'none';
  }
  if (!picture) return 'ready';
  return (await fetch(`${daemonUrl}/camera/preview`, { signal: AbortSignal.timeout(8_000) }).catch(() => null))?.ok ? 'ready' : 'stuck';
}

/** Closes the camera session and looks for the camera again. Letting go of a camera that hangs takes up to 15 s. */
export async function restartCamera(daemonUrl: string): Promise<void> {
  await fetch(`${daemonUrl}/camera/restart`, { method: 'POST', signal: AbortSignal.timeout(25_000) });
}

/** Lets a stopped printer go on. `clear` first drops the prints that wait in its queue; answers which jobs those were. */
export async function resumePrinter(daemonUrl: string, printer: string, clear = false): Promise<{ state: PrinterState; dropped: string[] }> {
  const res = await fetch(`${daemonUrl}/printer/resume?printer=${encodeURIComponent(printer)}&clear=${clear}`, { method: 'POST', signal: AbortSignal.timeout(25_000) });
  const data = res.ok ? await res.json() : null;
  return { state: toState(data?.state), dropped: (Array.isArray(data?.dropped) ? data.dropped : []).map(String) };
}

const STATES: PrinterState[] = ['ready', 'offline', 'paper', 'stopped', 'missing', 'driver'];
const toState = (v: unknown): PrinterState => (STATES.includes(v as PrinterState) ? (v as PrinterState) : 'missing');

/** The printer the booth will use, and every printer on this computer. `printer` '' means automatic. */
export async function fetchPrinterStatus(daemonUrl: string, printer = '', timeoutMs = 12_000): Promise<PrinterStatus> {
  try {
    const res = await fetch(`${daemonUrl}/printer/status?printer=${encodeURIComponent(printer)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = res.ok ? await res.json() : null;
    return {
      name: data?.name ?? null,
      label: data?.label ?? null,
      state: toState(data?.state),
      printers: (Array.isArray(data?.printers) ? data.printers : []).map((p: PrinterInfo) => ({
        name: String(p.name),
        label: String(p.label || p.name),
        state: toState(p.state),
      })),
    };
  } catch {
    return { name: null, label: null, state: 'missing', printers: [] };
  }
}

/** Uploaded strips are kept as links; the daemon only takes the picture itself. */
async function toDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:')) return src;
  const res = await fetch(src, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Picture HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${bytes[0] === 0x89 ? 'image/png' : 'image/jpeg'};base64,${btoa(raw)}`;
}

/** Only an explicit "sent" counts: daemons up to 0.1.11 answered "enqueued" and printed nothing. */
async function sendToPrinter(url: string, body: unknown, timeoutMs: number): Promise<PrintResult> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.status === 'sent') return { ok: true, jobId: String(data.job_id), sheets: Number(data.sheets) || 0 };
    return { ok: false, reason: typeof data?.reason === 'string' ? (data.reason as PrintFailure) : 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Prints a finished strip or photo. One copy is one strip; the daemon puts two on a sheet. */
export async function printPicture(
  job: { daemonUrl: string; printer: string; image: string; copies: number },
  timeoutMs = 45_000
): Promise<PrintResult> {
  let image: string;
  try {
    image = await toDataUrl(job.image);
  } catch {
    return { ok: false, reason: 'image' };
  }
  return sendToPrinter(
    `${job.daemonUrl}/printer/print`,
    { image_url_or_base64: image, copies: job.copies, printer: job.printer },
    timeoutMs
  );
}

export function printTestSheet(daemonUrl: string, printer: string): Promise<PrintResult> {
  return sendToPrinter(`${daemonUrl}/printer/test`, { printer }, 45_000);
}
