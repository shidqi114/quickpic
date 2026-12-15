import { stripUndefined, withFallback } from '@/lib/cloud';
import { toOwnerFrame, type OwnerFrame } from './customFrames';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<OwnerFrame>('frames', toOwnerFrame);
const parse = docs.parseAll;

/** Dashboard: the owner's frames from the cloud, or this device's store when the cloud is unavailable. */
export async function listFrames(ownerId: string): Promise<OwnerFrame[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('frames', [['ownerId', ownerId]]));
  return parse(result);
}

export async function saveFrame(frame: OwnerFrame) {
  const data = stripUndefined({ ...frame, updatedAt: Date.now() } as unknown as Record<string, unknown>);
  delete data.id;
  await withFallback((s) => s.set(`frames/${frame.id}`, data));
}

export async function deleteFrame(id: string) {
  await withFallback((s) => s.remove(`frames/${id}`));
}

export async function listGroups(ownerId: string): Promise<string[]> {
  const { result } = await withFallback((s) => s.get<{ names?: string[] }>(`frameGroups/${ownerId}`));
  return Array.isArray(result?.names) ? result.names.filter((n) => typeof n === 'string') : [];
}

export async function saveGroups(ownerId: string, names: string[]) {
  await withFallback((s) => s.set(`frameGroups/${ownerId}`, { names }));
}

/** Booth: the owner's frames, cached for offline starts. */
export const loadBoothFrames = (pairing: LocalPairing) => docs.load(pairing);

/** Booth: owner frames, refreshed every few minutes and whenever the booth returns to its start screen. */
export const useOwnerFrames = (pairing: LocalPairing, idle: boolean) => docs.useDocs(pairing, idle);
