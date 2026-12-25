import { ownerStore, storeOf, stripUndefined, type DocData } from '@/lib/cloud';
import { toSharingLook, type SharingLook } from '@/lib/sharing';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

/** The record named after the Owner is theirs. Another one may only say so. */
const docs = ownerDocs<SharingLook>('sharing', (d) => (d.id === d.ownerId ? toSharingLook(d) : null));
const pathOf = (ownerId: string) => `sharing/${ownerId}`;

/** Guest pages: the Owner's look, or null for the default one. */
export async function getSharing(ownerId: string): Promise<SharingLook | null> {
  return toSharingLook(await storeOf('firestore').get<DocData>(pathOf(ownerId)).catch(() => null));
}

/** Dashboard: the saved look, or null when there is none yet. Throws when it can't be read. */
export async function loadSharing(ownerId: string): Promise<SharingLook | null> {
  return toSharingLook(await ownerStore().get<DocData>(pathOf(ownerId)));
}

export async function saveSharing(look: SharingLook) {
  await ownerStore().set(pathOf(look.ownerId), stripUndefined(look));
}

/** The booth's copy, for the consent screen. */
export function useOwnerSharing(pairing: LocalPairing, idle: boolean): SharingLook | null {
  return docs.useDocs(pairing, idle)[0] ?? null;
}
