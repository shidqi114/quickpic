import { ownerStore, storeOf, type DocData } from '@/lib/cloud';
import { toBioPage, type BioPage } from './bio';

const pathOf = (slug: string) => `bioPages/${slug}`;

/** Public page: null when there is none, or when it can't be read. */
export async function getBioPage(slug: string): Promise<BioPage | null> {
  return toBioPage(await storeOf('firestore').get<DocData>(pathOf(slug)).catch(() => null), slug);
}

/** The Owner's page, if they made one. */
export async function getOwnerBio(ownerId: string): Promise<BioPage | null> {
  const [d] = await ownerStore().list<DocData>('bioPages', [['ownerId', ownerId]]);
  return d ? toBioPage(d, d.id) : null;
}

/** Saves the page at its address and gives up the old address when it moved. Someone else's address is refused. */
export async function saveBioPage(page: BioPage, oldSlug?: string | null): Promise<'ok' | 'taken'> {
  const store = ownerStore();
  const existing = await store.get<DocData>(pathOf(page.slug));
  if (existing && existing.ownerId !== page.ownerId) return 'taken';
  await store.set(pathOf(page.slug), { ...page });
  if (oldSlug && oldSlug !== page.slug) await store.remove(pathOf(oldSlug));
  return 'ok';
}
