// One filter list for the editor preview and the printed strip.
// Both use the same CSS filter string: <img style.filter> on screen and
// CanvasRenderingContext2D.filter in the compositor.

export interface FilterDef {
  id: string;
  name: string;
  nameId?: string;
  css: string;
  /** Film grain, 0–100. CSS filters can't draw it, so it is an overlay on screen and in print. */
  grain?: number;
}

export interface FilterParams {
  brightness: number;
  contrast: number;
  saturate: number;
  hue: number;
  sepia: number;
  grayscale: number;
  grain: number;
}

export type FilterParam = keyof FilterParams;

export const NEUTRAL_PARAMS: FilterParams = { brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0, grayscale: 0, grain: 0 };

export const PARAM_RANGE: Record<FilterParam, [number, number]> = {
  brightness: [50, 150],
  contrast: [50, 150],
  saturate: [0, 200],
  hue: [-180, 180],
  sepia: [0, 100],
  grayscale: [0, 100],
  grain: [0, 100],
};

/** A dashboard filter: built from sliders, stored per owner. */
export interface OwnerFilter extends FilterDef {
  ownerId: string;
  params: FilterParams;
  updatedAt: number;
}

export function clampParams(raw: Partial<Record<string, unknown>> = {}): FilterParams {
  const out = { ...NEUTRAL_PARAMS };
  for (const k of Object.keys(PARAM_RANGE) as FilterParam[]) {
    const v = raw[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const [lo, hi] = PARAM_RANGE[k];
    out[k] = Math.min(hi, Math.max(lo, Math.round(v)));
  }
  return out;
}

/** CSS filter for slider values; neutral values are left out. */
export function paramsCss(p: FilterParams): string {
  const parts: string[] = [];
  if (p.brightness !== 100) parts.push(`brightness(${p.brightness}%)`);
  if (p.contrast !== 100) parts.push(`contrast(${p.contrast}%)`);
  if (p.saturate !== 100) parts.push(`saturate(${p.saturate}%)`);
  if (p.hue !== 0) parts.push(`hue-rotate(${p.hue}deg)`);
  if (p.sepia !== 0) parts.push(`sepia(${p.sepia}%)`);
  if (p.grayscale !== 0) parts.push(`grayscale(${p.grayscale}%)`);
  return parts.join(' ') || 'none';
}

/** A stored filter doc, or null when it can't be used. */
export function toOwnerFilter(raw: Record<string, unknown> & { id: string }): OwnerFilter | null {
  if (!raw.id || typeof raw.ownerId !== 'string' || !raw.ownerId) return null;
  const params = clampParams((raw.params as Record<string, unknown>) ?? {});
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Filter';
  return {
    id: raw.id,
    ownerId: raw.ownerId,
    name,
    css: paramsCss(params),
    grain: params.grain,
    params,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

/** Filters guests can pick. Original always stays; empty or unmatched ids mean all. */
export function filtersFor<T extends { id: string }>(filters: T[], ids: string[] = []): T[] {
  if (!ids.length) return filters;
  const picked = filters.filter((f) => f.id === 'none' || ids.includes(f.id));
  return picked.some((f) => f.id !== 'none') ? picked : filters;
}

export const BUILT_IN_FILTERS: FilterDef[] = [
  { id: 'none', name: 'Original', nameId: 'Asli', css: 'none' },
  { id: 'natural', name: 'Natural', css: 'saturate(108%) contrast(104%)' },
  { id: 'portrait', name: 'Portrait', nameId: 'Potret', css: 'brightness(106%) contrast(96%) saturate(92%) sepia(8%)' },
  { id: 'clean', name: 'Clean', nameId: 'Bersih', css: 'brightness(110%) contrast(108%) saturate(90%)' },
  { id: 'bw', name: 'B&W', nameId: 'Hitam Putih', css: 'grayscale(100%) contrast(112%)' },
  { id: 'vintage', name: 'Vintage', css: 'sepia(35%) contrast(115%) saturate(120%) hue-rotate(-10deg)' },
  { id: 'noir', name: 'Noir', css: 'grayscale(100%) contrast(150%) brightness(88%)' },
  { id: 'vibrant', name: 'Vibrant', nameId: 'Cerah', css: 'saturate(165%) contrast(110%)' },
  { id: 'sunset', name: 'Sunset', nameId: 'Senja', css: 'sepia(25%) saturate(145%) hue-rotate(-15deg) brightness(104%)' },
  { id: 'dream', name: 'Dream', nameId: 'Mimpi', css: 'brightness(112%) contrast(88%) saturate(118%) blur(0.4px)' },
];

/** Built-ins first, then the owner's filters; an owner filter can't shadow a built-in id. */
export function allFilters(custom: FilterDef[] = []): FilterDef[] {
  const ids = new Set(BUILT_IN_FILTERS.map((f) => f.id));
  return [...BUILT_IN_FILTERS, ...custom.filter((f) => f.id && !ids.has(f.id))];
}

/** CSS filter for an id; unknown or empty ids fall back to no filter. */
export function filterCss(id: string | undefined, custom: FilterDef[] = []): string {
  if (!id) return 'none';
  return allFilters(custom).find((f) => f.id === id)?.css || 'none';
}

/** Grain amount for an id, 0 when none. */
export function filterGrain(id: string | undefined, custom: FilterDef[] = []): number {
  if (!id) return 0;
  return allFilters(custom).find((f) => f.id === id)?.grain || 0;
}

export function filterName(f: FilterDef, language: 'en' | 'id'): string {
  return language === 'id' && f.nameId ? f.nameId : f.name;
}
