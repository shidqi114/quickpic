import { timeNow } from '@/lib/clock';
import { ownerStore, stripUndefined } from '@/lib/cloud';
import { toOwnerFrame, type OwnerFrame } from './customFrames';
import { ownerDocs } from './ownerDocs';

const docs = ownerDocs<OwnerFrame>('frames', toOwnerFrame);

export const listFrames = docs.list;
export const fetchFrames = docs.fetchCopy;
/** Booth: the Owner's frames. */
export const useOwnerFrames = docs.useDocs;

export async function saveFrame(frame: OwnerFrame) {
  const { id, ...data } = frame;
  await ownerStore().set(`frames/${id}`, stripUndefined({ ...data, updatedAt: timeNow() }));
}

export async function deleteFrame(id: string) {
  await ownerStore().remove(`frames/${id}`);
}

export async function listGroups(ownerId: string): Promise<string[]> {
  const doc = await ownerStore().get<{ names?: unknown }>(`frameGroups/${ownerId}`);
  return Array.isArray(doc?.names) ? doc.names.filter((n) => typeof n === 'string') : [];
}

export async function saveGroups(ownerId: string, names: string[]) {
  await ownerStore().set(`frameGroups/${ownerId}`, { names });
}
