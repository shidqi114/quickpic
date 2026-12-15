import { stripUndefined, withFallback } from '@/lib/cloud';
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
