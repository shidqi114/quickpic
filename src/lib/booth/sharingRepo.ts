import { localStore, stripUndefined, withFallback } from '@/lib/cloud';
import { toSharingLook, type SharingLook } from '@/lib/sharing';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<SharingLook>('sharing', toSharingLook);

export async function getSharing(ownerId: string): Promise<SharingLook | null> {
  try {
    const { result } = await withFallback((s) => s.get<Record<string, unknown>>(`sharing/${ownerId}`));
    return toSharingLook(result);
  } catch {
    return null;
  }
}

export async function saveSharing(look: SharingLook) {
  await withFallback((s) => s.set(`sharing/${look.ownerId}`, stripUndefined({ ...look })));
}

/** The booth's copy, for the consent screen. */
export function useOwnerSharing(pairing: LocalPairing, idle: boolean): SharingLook | null {
  return docs.useDocs(pairing, idle)[0] ?? null;
}

/** The booth's display name, for the guest gallery. Booth docs are readable by id. */
export async function getBoothName(boothId: string): Promise<string | null> {
  try {
    const { result, kind } = await withFallback((s) => s.get<{ name?: string }>(`booths/${boothId}`));
    const doc = result ?? (kind === 'firestore' ? await localStore().get<{ name?: string }>(`booths/${boothId}`) : null);
    return doc?.name?.trim() || null;
  } catch {
    return null;
  }
}
