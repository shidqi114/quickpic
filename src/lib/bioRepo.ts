import { withFallback } from '@/lib/cloud';
import { toBioPage, type BioPage } from './bio';

export async function getBioPage(slug: string): Promise<BioPage | null> {
  try {
    const { result } = await withFallback((s) => s.get<Record<string, unknown>>(`bioPages/${slug}`));
    return toBioPage(result, slug);
  } catch {
    return null;
  }
}

/** The owner's page, if they made one. */
export async function getOwnerBio(ownerId: string): Promise<BioPage | null> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown> & { id: string }>('bioPages', [['ownerId', ownerId]]));
  const d = result[0];
  return d ? toBioPage(d, d.id) : null;
}

/** Creates the page, or edits the owner's own. A slug someone else holds is refused. */
export async function saveBioPage(page: BioPage): Promise<'ok' | 'taken'> {
  const existing = await getBioPage(page.slug);
  if (existing && existing.ownerId !== page.ownerId) return 'taken';
  await withFallback((s) => s.set(`bioPages/${page.slug}`, { ...page }));
  return 'ok';
}

export async function deleteBioPage(slug: string) {
  await withFallback((s) => s.remove(`bioPages/${slug}`));
}
