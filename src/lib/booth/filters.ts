// One filter list for the editor preview and the printed strip.
// Both use the same CSS filter string: <img style.filter> on screen and
// CanvasRenderingContext2D.filter in the compositor.

export interface FilterDef {
  id: string;
  name: string;
  nameId?: string;
  css: string;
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

export function filterName(f: FilterDef, language: 'en' | 'id'): string {
  return language === 'id' && f.nameId ? f.nameId : f.name;
}
