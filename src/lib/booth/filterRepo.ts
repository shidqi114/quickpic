import { stripUndefined, withFallback } from '@/lib/cloud';
import { toOwnerFilter, type OwnerFilter } from './filters';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<OwnerFilter>('filters', toOwnerFilter);

export async function listFilters(ownerId: string): Promise<OwnerFilter[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('filters', [['ownerId', ownerId]]));
  return docs.parseAll(result).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Stores the sliders; css and grain are worked out again on read. */
export async function saveFilter(f: OwnerFilter) {
  const data = stripUndefined({ ownerId: f.ownerId, name: f.name, params: f.params, updatedAt: Date.now() });
  await withFallback((s) => s.set(`filters/${f.id}`, data));
}

export async function deleteFilter(id: string) {
  await withFallback((s) => s.remove(`filters/${id}`));
}

export const useOwnerFilters = (pairing: LocalPairing, idle: boolean) => docs.useDocs(pairing, idle);
