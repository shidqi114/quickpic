import { timeNow } from '@/lib/clock';
import { ownerStore } from '@/lib/cloud';
import { toOwnerFilter, type OwnerFilter } from './filters';
import { ownerDocs } from './ownerDocs';

const docs = ownerDocs<OwnerFilter>('filters', toOwnerFilter);

/** Booth: the Owner's filters. */
export const useOwnerFilters = docs.useDocs;

export async function listFilters(ownerId: string): Promise<OwnerFilter[]> {
  return (await docs.list(ownerId)).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Stores the sliders; css and grain are worked out again on read. */
export async function saveFilter({ id, ownerId, name, params }: OwnerFilter) {
  await ownerStore().set(`filters/${id}`, { ownerId, name, params, updatedAt: timeNow() });
}

export async function deleteFilter(id: string) {
  await ownerStore().remove(`filters/${id}`);
}
