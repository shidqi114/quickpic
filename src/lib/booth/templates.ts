import type { OutletEvent } from '@/types/photobooth';

/** Outlet that new booths and new templates are filed under. Locations are typed per booth instead. */
export const MAIN_OUTLET = 'main';

/** Every outlet a template may be stored under: the main one, the owner's outlets, and the ones booths point at. */
export function templateOutletIds(outletIds: string[], booths: Array<{ outletId: string }>): string[] {
  return [...new Set([MAIN_OUTLET, ...outletIds, ...booths.map((b) => b.outletId)].filter(Boolean))];
}

/** One list of templates from per-outlet lists: each id once, demo ids dropped, newest first. */
export function mergeTemplates(lists: OutletEvent[][], drop: Set<string> = new Set()): OutletEvent[] {
  const seen = new Map<string, OutletEvent>();
  for (const e of lists.flat()) if (!drop.has(e.id) && !seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** Distinct locations typed on booths, sorted. */
export function boothLocations(booths: Array<{ location?: string }>): string[] {
  return [...new Set(booths.map((b) => (b.location ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
