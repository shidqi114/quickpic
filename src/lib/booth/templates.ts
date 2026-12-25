import type { OutletEvent } from '../../types/photobooth.ts';
import { textIn, textsIn, timeIn, type RawDoc } from '../clean.ts';

/** Outlet that new booths and new templates are filed under. Locations are typed per booth instead. */
export const MAIN_OUTLET = 'main';

/** Every outlet a template may be stored under: the main one, the owner's outlets, and the ones booths point at. */
export function templateOutletIds(outletIds: string[], booths: Array<{ outletId: string }>): string[] {
  return [...new Set([MAIN_OUTLET, ...outletIds, ...booths.map((b) => b.outletId)].filter(Boolean))];
}

/** A template's record as anyone may have written it. */
export function toTemplate(raw: RawDoc, outletId: string): OutletEvent {
  const texts = (['title', 'subtitle', 'logoUrl', 'startLabel', 'backgroundUrl'] as const).flatMap((key) => (textIn(raw[key]) ? [[key, textIn(raw[key])]] : []));
  return {
    id: raw.id,
    outletId,
    userId: textIn(raw.userId),
    name: textIn(raw.name).trim() || 'Template',
    ...(raw.operatingMode === 'regular' || raw.operatingMode === 'event' ? { operatingMode: raw.operatingMode } : {}),
    ...Object.fromEntries(texts),
    frameIds: textsIn(raw.frameIds),
    filterIds: textsIn(raw.filterIds),
    createdAt: timeIn(raw.createdAt),
    updatedAt: timeIn(raw.updatedAt),
  };
}

/** One list of templates from per-outlet lists: each id once, newest first. */
export function mergeTemplates(lists: OutletEvent[][]): OutletEvent[] {
  const seen = new Map<string, OutletEvent>();
  for (const e of lists.flat()) if (!seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

const key = (s: string) => s.trim().toLowerCase();

/** Distinct locations typed on booths, sorted. Spellings that differ only in case count once; the first one wins. */
export function boothLocations(booths: Array<{ location?: string }>): string[] {
  const seen = new Map<string, string>();
  for (const b of booths) {
    const l = (b.location ?? '').trim();
    if (l && !seen.has(key(l))) seen.set(key(l), l);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Booth id to its location as listed by `boothLocations`; '' when none is typed. */
export function locationByBooth(booths: Array<{ id: string; location?: string }>): Map<string, string> {
  const list = boothLocations(booths);
  return new Map(booths.map((b) => [b.id, list.find((l) => key(l) === key(b.location ?? '')) ?? '']));
}
