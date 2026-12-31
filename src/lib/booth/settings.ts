/**
 * Per-field booth settings sync. Each field carries the time it was last set;
 * when two copies meet, the newer value of each field wins.
 * Pure module: unit tests import it directly.
 */
import { isMap, mapIn } from '../clean.ts';
import { timeNow } from '../clock.ts';
import { isColor } from '../color.ts';

export interface BoothConfig {
  pin: string;
  shotCount: number;
  countdownSeconds: number;
  sessionSeconds: number;
  reviewSeconds: number;
  cameraDeviceId: string;
  preferDslr: boolean;
  mirror: boolean;
  printEnabled: boolean;
  printCopies: number;
  /** The printer's name on the booth's computer; '' picks a DNP or Citizen. */
  printerName: string;
  /** 4x6 sheets on a full paper roll, so the booth can warn before it runs out. 0 turns the warning off. */
  rollSize: number;
  daemonUrl: string;
  activeEventId: string;
  mode: 'event' | 'regular';
  /** 'general': the Owner's general price, copied here. 'staff': the booth shows none, a User types it for each guest. */
  priceFrom: 'general' | 'own' | 'staff';
  price: number;
  /** One more print, bought with the session or as a Reprint. */
  extraPrintPrice: number;
  /** A second package: this many prints for bundlePrice. 0 turns it off. */
  bundlePrints: number;
  bundlePrice: number;
  playAudio: boolean;
  /** Days uploaded photos stay online. */
  retentionDays: number;
  /** Active event look, copied from the event when it is picked. */
  eventTitle: string;
  eventSubtitle: string;
  logoUrl: string;
  startLabel: string;
  backgroundUrl: string;
  /** Frames guests can pick; empty means all. */
  frameIds: string[];
  /** Filters guests can pick; empty means all. */
  filterIds: string[];
  /** Photo exposure sent to the DSLR; '' leaves it to the camera. */
  iso: string;
  shutterSpeed: string;
  aperture: string;
  whiteBalance: string;
  /** 'bundle': 1, 2 or 3 sessions. 'category': one price per frame category. */
  pricingModel: 'bundle' | 'category';
  /** Prices for 2 and 3 sessions in one purchase. 0 hides the option. */
  bundle2Price: number;
  bundle3Price: number;
  /** Frame category name to price, used when pricingModel is 'category'. */
  categoryPrices: Record<string, number>;
  /** photo_first: shoot, then pick a frame. frame_first: pick, then shoot. unlimited: shoot up to unlimitedMax, then pick. */
  flow: 'photo_first' | 'frame_first' | 'unlimited';
  unlimitedMax: number;
  /** Ask the guest for a name and WhatsApp before paying. */
  customerForm: boolean;
  /** Smart pick: marks the sharpest photo, and fills the frame with the sharpest in one tap. */
  smartPick: boolean;
  /** Then & now: guests can hold up an old photo, and take the same pose again. */
  thenNow: boolean;
  language: 'en' | 'id';
  accentColor: string;
  backdropColor: string;
  inkColor: string;
  welcomeStyle: string;
  welcomeLiveCamera: boolean;
  hideLogo: boolean;
  hideStartButton: boolean;
  startImageUrl: string;
  idleAdUrl: string;
  /**
   * Per screen look, keys like `payment.backgroundUrl` and `payment.title`.
   * Saving merges maps, so a key is cleared with '' and never left out.
   */
  screenLook: Record<string, string>;
}

export const DEFAULT_BOOTH_CONFIG: BoothConfig = {
  /** Empty until the Owner sets one; the pad stays shut without a PIN or a User. */
  pin: '',
  shotCount: 4,
  countdownSeconds: 5,
  sessionSeconds: 180,
  reviewSeconds: 8,
  cameraDeviceId: '',
  preferDslr: true,
  mirror: true,
  printEnabled: false,
  printCopies: 1,
  printerName: '',
  rollSize: 0,
  daemonUrl: 'http://localhost:8000',
  activeEventId: '',
  mode: 'event',
  priceFrom: 'general',
  price: 35000,
  extraPrintPrice: 10000,
  bundlePrints: 0,
  bundlePrice: 0,
  playAudio: true,
  retentionDays: 7,
  eventTitle: '',
  eventSubtitle: '',
  logoUrl: '',
  startLabel: '',
  backgroundUrl: '',
  frameIds: [],
  filterIds: [],
  iso: '',
  shutterSpeed: '',
  aperture: '',
  whiteBalance: '',
  pricingModel: 'bundle',
  bundle2Price: 0,
  bundle3Price: 0,
  categoryPrices: {},
  flow: 'photo_first',
  unlimitedMax: 20,
  customerForm: false,
  smartPick: false,
  thenNow: false,
  language: 'en',
  accentColor: '',
  backdropColor: '',
  inkColor: '',
  welcomeStyle: 'strip',
  welcomeLiveCamera: true,
  hideLogo: false,
  hideStartButton: false,
  startImageUrl: '',
  idleAdUrl: '',
  screenLook: {},
};

export type BoothField = keyof BoothConfig;

/** The settings that make up a price list. */
export const PRICE_FIELDS = ['pricingModel', 'price', 'bundle2Price', 'bundle3Price', 'categoryPrices', 'extraPrintPrice'] as const satisfies readonly BoothField[];
export const MAX_PRICE = 10_000_000;
export const MAX_SHOTS = 12;
/** 4x6 sheets on the largest roll. */
export const MAX_ROLL = 5000;
/** The most photos a session can have, with the flow set to unlimited. */
export const MAX_UNLIMITED = 50;
/** Longest that photos stay online, in days. */
export const MAX_RETENTION_DAYS = 90;

export interface Stamped {
  v: unknown;
  at: number;
}
export type FieldMap = Partial<Record<string, Stamped>>;

/** The settings on a booth's record. A field without a proper stamp is left out. */
export const toFields = (raw: unknown): FieldMap => Object.fromEntries(Object.entries(mapIn(raw)).filter(([, s]) => isMap(s) && Number.isSafeInteger(s.at))) as FieldMap;

export function mergeFields(a: FieldMap = {}, b: FieldMap = {}): FieldMap {
  const out: FieldMap = { ...a };
  for (const [k, sb] of Object.entries(b)) if (sb && !(out[k] && out[k].at >= sb.at)) out[k] = sb;
  return out;
}

/**
 * Plain values as stamped fields that win over what the booth has now, also when that was stamped
 * by a computer whose clock runs ahead.
 */
export function stampFields(values: Partial<BoothConfig>, current: FieldMap = {}, now = timeNow()): FieldMap {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v, at: Math.max(now, (current[k]?.at ?? 0) + 1) }]));
}

/** What a form saves. A number field that was emptied and then hidden holds NaN: the saved number stays. */
export function fillGaps<T extends object>(typed: T, saved: Partial<T>): T {
  const keep = (key: string, v: unknown) => {
    const before = saved[key as keyof T];
    return Number.isNaN(v) ? before ?? 0 : isMap(v) ? fillGaps(v, mapIn(before)) : v;
  };
  return Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, keep(k, v)])) as T;
}

/** Fields in `local` that are newer than in `remote`: the ones still to push. */
export function pendingFields(local: FieldMap = {}, remote: FieldMap = {}): FieldMap {
  const out: FieldMap = {};
  for (const [k, s] of Object.entries(local)) {
    if (s && (!remote[k] || s.at > (remote[k] as Stamped).at)) out[k] = s;
  }
  return out;
}

/** The daemon runs on the booth's own computer; a synced setting must not point the booth anywhere else. */
export const isDaemonAddress = (v: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(v);

export function clampInt(n: unknown, min: number, max: number, fallback: number): number {
  const x = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.min(max, Math.max(min, x));
}

function cleanRecord(v: Record<string, unknown>, kind: 'number' | 'string') {
  const out: Record<string, number | string> = {};
  for (const [k, x] of Object.entries(v)) {
    if (kind === 'number' && typeof x === 'number' && Number.isFinite(x)) out[k] = clampInt(x, 0, MAX_PRICE, 0);
    if (kind === 'string' && typeof x === 'string') out[k] = x;
  }
  return out as Record<string, never>;
}

export function toConfig(map: FieldMap = {}): BoothConfig {
  const c: BoothConfig = { ...DEFAULT_BOOTH_CONFIG };
  for (const key of Object.keys(DEFAULT_BOOTH_CONFIG) as BoothField[]) {
    const s = map[key];
    if (!s) continue;
    const def = DEFAULT_BOOTH_CONFIG[key];
    if (isMap(def)) {
      if (isMap(s.v)) (c as unknown as Record<string, unknown>)[key] = cleanRecord(s.v, key === 'categoryPrices' ? 'number' : 'string');
    } else if (Array.isArray(def)) {
      if (Array.isArray(s.v)) (c as unknown as Record<string, unknown>)[key] = s.v.filter((x) => typeof x === 'string');
    } else if (typeof s.v === typeof def) (c as unknown as Record<string, unknown>)[key] = s.v;
  }
  c.shotCount = clampInt(c.shotCount, 1, MAX_SHOTS, DEFAULT_BOOTH_CONFIG.shotCount);
  c.countdownSeconds = clampInt(c.countdownSeconds, 1, 15, DEFAULT_BOOTH_CONFIG.countdownSeconds);
  c.sessionSeconds = clampInt(c.sessionSeconds, 30, 900, DEFAULT_BOOTH_CONFIG.sessionSeconds);
  c.reviewSeconds = clampInt(c.reviewSeconds, 0, 15, DEFAULT_BOOTH_CONFIG.reviewSeconds);
  c.printCopies = clampInt(c.printCopies, 1, 10, 1);
  c.printerName = c.printerName.slice(0, 220);
  c.rollSize = clampInt(c.rollSize, 0, MAX_ROLL, 0);
  if (!['general', 'own', 'staff'].includes(c.priceFrom)) c.priceFrom = 'general';
  // A price saved before there was a general one stays the booth's own.
  if (!map.priceFrom && [...PRICE_FIELDS, 'bundlePrice'].some((k) => map[k])) c.priceFrom = 'own';
  c.price = clampInt(c.price, 0, MAX_PRICE, DEFAULT_BOOTH_CONFIG.price);
  c.extraPrintPrice = clampInt(c.extraPrintPrice, 0, MAX_PRICE, DEFAULT_BOOTH_CONFIG.extraPrintPrice);
  c.bundlePrints = clampInt(c.bundlePrints, 0, 10, 0);
  c.bundlePrice = clampInt(c.bundlePrice, 0, MAX_PRICE, 0);
  c.retentionDays = clampInt(c.retentionDays, 1, MAX_RETENTION_DAYS, DEFAULT_BOOTH_CONFIG.retentionDays);
  c.bundle2Price = clampInt(c.bundle2Price, 0, MAX_PRICE, 0);
  c.bundle3Price = clampInt(c.bundle3Price, 0, MAX_PRICE, 0);
  c.unlimitedMax = clampInt(c.unlimitedMax, 2, MAX_UNLIMITED, DEFAULT_BOOTH_CONFIG.unlimitedMax);
  if (c.pricingModel !== 'category') c.pricingModel = 'bundle';
  if (!['photo_first', 'frame_first', 'unlimited'].includes(c.flow)) c.flow = 'photo_first';
  if (c.language !== 'id') c.language = 'en';
  for (const k of ['accentColor', 'backdropColor', 'inkColor'] as const) if (!isColor(c[k])) c[k] = '';
  if (c.mode !== 'regular') c.mode = 'event';
  if (!isDaemonAddress(c.daemonUrl)) c.daemonUrl = DEFAULT_BOOTH_CONFIG.daemonUrl;
  if (!/^\d{4,6}$/.test(c.pin)) c.pin = '';
  return c;
}
