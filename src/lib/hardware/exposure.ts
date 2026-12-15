/**
 * Camera exposure for the photos (ISO, shutter, aperture, white balance), set
 * through the hardware daemon. Pure helpers plus two fetch calls that never throw.
 */

export type ExposureKey = 'iso' | 'shutterSpeed' | 'aperture' | 'whiteBalance';
export type DaemonExposureField = 'iso' | 'shutter_speed' | 'aperture' | 'white_balance';

export const EXPOSURE_KEYS: { key: ExposureKey; field: DaemonExposureField }[] = [
  { key: 'iso', field: 'iso' },
  { key: 'shutterSpeed', field: 'shutter_speed' },
  { key: 'aperture', field: 'aperture' },
  { key: 'whiteBalance', field: 'white_balance' },
];

export type ExposureChoices = Partial<Record<DaemonExposureField, string[]>>;

export interface CameraExposure {
  available: boolean;
  /** 'camera' when the values were read from the camera, 'standard' for a common Canon list. */
  source: 'camera' | 'standard' | 'none';
  choices: ExposureChoices;
  /** What the daemon holds now; not compared or reported. */
  current?: Partial<Record<DaemonExposureField, string>>;
}

export const NO_EXPOSURE: CameraExposure = { available: false, source: 'none', choices: {} };

/** Choices to offer for one setting. '' (Auto) is always offered separately. */
export function optionsFor(choices: ExposureChoices, field: DaemonExposureField, current = ''): string[] {
  const list = (choices[field] ?? []).filter((v) => v && v.toLowerCase() !== 'auto');
  // Keep a value picked earlier visible even if this camera does not list it.
  if (current && list.length && !list.includes(current)) return [current, ...list];
  return list;
}

export function exposureLabel(field: DaemonExposureField, value: string): string {
  if (field === 'aperture') return /^f/i.test(value) ? value : `f/${value}`;
  if (field === 'shutter_speed') return /s$/.test(value) ? value : `${value} s`;
  return value;
}

export function exposureBody(config: Record<ExposureKey, string>): Record<DaemonExposureField, string> {
  const out = {} as Record<DaemonExposureField, string>;
  for (const { key, field } of EXPOSURE_KEYS) out[field] = config[key] ?? '';
  return out;
}

export function parseExposure(data: unknown): CameraExposure {
  const d = (data ?? {}) as { available?: unknown; source?: unknown; choices?: unknown; current?: unknown };
  if (!d.available) return NO_EXPOSURE;
  const choices: ExposureChoices = {};
  const raw = (d.choices ?? {}) as Record<string, unknown>;
  for (const { field } of EXPOSURE_KEYS) {
    const list = raw[field];
    if (Array.isArray(list)) {
      const values = list.filter((v): v is string => typeof v === 'string' && v.length > 0);
      if (values.length) choices[field] = values;
    }
  }
  if (!Object.keys(choices).length) return NO_EXPOSURE;
  const current: Partial<Record<DaemonExposureField, string>> = {};
  const rawCurrent = (d.current ?? {}) as Record<string, unknown>;
  for (const { field } of EXPOSURE_KEYS) if (typeof rawCurrent[field] === 'string') current[field] = rawCurrent[field] as string;
  return { available: true, source: d.source === 'camera' ? 'camera' : 'standard', choices, current };
}

export function sameExposure(a: CameraExposure | undefined, b: CameraExposure): boolean {
  if (!a) return false;
  return a.available === b.available && a.source === b.source && JSON.stringify(a.choices) === JSON.stringify(b.choices);
}

/** True when the daemon lost the chosen values (e.g. it restarted). */
export function needsResend(e: CameraExposure, body: Record<DaemonExposureField, string>): boolean {
  if (!e.available || !e.current) return false;
  return EXPOSURE_KEYS.some(({ field }) => (e.current?.[field] ?? '') !== body[field]);
}

export async function fetchCameraExposure(daemonUrl: string): Promise<CameraExposure> {
  try {
    const res = await fetch(`${daemonUrl}/camera/exposure`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return NO_EXPOSURE;
    return parseExposure(await res.json());
  } catch {
    return NO_EXPOSURE;
  }
}

export async function sendCameraExposure(daemonUrl: string, body: Record<DaemonExposureField, string>): Promise<boolean> {
  try {
    const res = await fetch(`${daemonUrl}/camera/exposure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
