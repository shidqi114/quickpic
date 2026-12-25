'use client';

import React, { useCallback, useId, useState } from 'react';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { useDash } from '@/components/dashboard/DashContext';
import { Field } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PhonePreview } from '@/components/dashboard/PhonePreview';
import { SaveBar } from '@/components/dashboard/SaveBar';
import { Ready, ui } from '@/components/dashboard/ui';
import { BioView } from '@/components/ui/guest';
import { bioUrl, cleanLinks, linkProblem, MAX_LINKS, normalizeSlug, slugProblem, typedSlug, type BioLink, type BioPage } from '@/lib/bio';
import { getOwnerBio, saveBioPage } from '@/lib/bioRepo';
import { getSharing } from '@/lib/booth/sharingRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import type { SharingLook } from '@/lib/sharing';

export default function LinkPage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const bio = useLoad(
    useCallback(async () => {
      const [page, look] = await Promise.all([getOwnerBio(ownerId), getSharing(ownerId)]);
      return { page, look };
    }, [ownerId])
  );
  return (
    <>
      <PageHeader title={t('nav.link')}>
        {bio.data?.page && (
          <a href={bioUrl('', bio.data.page.slug)} target="_blank" rel="noreferrer" className={ui.second}>
            {t('bio.open')} <ArrowUpRight className="w-4 h-4" />
          </a>
        )}
      </PageHeader>
      <Ready of={bio}>{({ page, look }) => <BioForm saved={page} look={look} onSaved={(next) => bio.change((d) => ({ ...d, page: next }))} />}</Ready>
    </>
  );
}

const EMPTY = { slug: '', title: '', links: [] as BioLink[] };

function BioForm({ saved, look, onSaved }: { saved: BioPage | null; look: SharingLook | null; onSaved: (page: BioPage) => void }) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { act, tell } = useFeedback();
  const form = useId();
  const before = saved ?? EMPTY;
  const [{ slug, title, links }, setDraft] = useState<typeof EMPTY>(before);
  const [taken, setTaken] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (change: Partial<typeof EMPTY>) => setDraft((d) => ({ ...d, ...change }));
  const page: BioPage = { slug: normalizeSlug(slug), ownerId, title: title.trim(), links: cleanLinks(links) };
  const dirty = page.slug !== before.slug || page.title !== before.title || JSON.stringify(links) !== JSON.stringify(before.links);

  const short = page.slug && slugProblem(page.slug);
  const slugError = page.slug && page.slug === taken ? t('bio.err.taken') : short && t(`bio.err.${short}`);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      if ((await saveBioPage(page, saved?.slug)) === 'taken') return setTaken(page.slug);
      onSaved(page);
      setDraft(page);
      tell(t('common.saved'));
    });
    setSaving(false);
  };

  const setLink = (i: number, change: Partial<BioLink>) => set({ links: links.map((l, j) => (j === i ? { ...l, ...change } : l)) });

  return (
    <div className="flex max-lg:flex-col items-start gap-8 lg:gap-10">
      <form id={form} onSubmit={(e) => void save(e)} className={`flex-1 min-w-0 max-lg:w-full grid gap-5 ${ui.card} p-5 md:p-7`}>
        <label className={ui.label}>
          {t('bio.address')}
          <span className="flex min-w-0">
            <span className="h-11 px-3.5 inline-flex items-center rounded-l-xl border border-r-0 border-paper-control bg-paper-surface text-[15px] font-normal truncate">{bioUrl(window.location.host, '')}</span>
            <input
              required
              value={slug}
              ref={(el) => el?.setCustomValidity(slugError || '')}
              aria-invalid={!!slugError}
              onChange={(e) => set({ slug: typedSlug(e.target.value) })}
              className={`${ui.input} rounded-l-none flex-1 min-w-28 ${slugError ? 'border-negative!' : ''}`}
            />
          </span>
          {slugError && (
            <span role="alert" className="text-negative">
              {slugError}
            </span>
          )}
        </label>
        <Field label={t('bio.title')} maxLength={80} value={title} onChange={(v) => set({ title: v })} />

        <div className="grid gap-4 pt-5 border-t border-paper-line">
          <h2 className={ui.heading}>{t('bio.links')}</h2>
          {links.map((l, i) => {
            const problem = linkProblem(l);
            return (
              <div key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[2fr_3fr_auto] gap-2 items-start">
                <Field label={t('bio.label')} maxLength={60} value={l.label} problem={problem === 'label' && t('bio.err.label')} onChange={(label) => setLink(i, { label })} />
                <Field
                  label={t('bio.url')}
                  inputMode="url"
                  placeholder="https://"
                  value={l.url}
                  problem={problem === 'link' && t('bio.err.link')}
                  onChange={(url) => setLink(i, { url })}
                  className="max-sm:col-span-2 max-sm:row-start-2"
                />
                <button type="button" onClick={() => set({ links: links.filter((_, j) => j !== i) })} aria-label={`${t('common.delete')} ${l.label}`} title={t('common.delete')} className={`${ui.icon} w-11 h-11 mt-[27px]`}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
          {links.length < MAX_LINKS && (
            <button type="button" onClick={() => set({ links: [...links, { label: '', url: '' }] })} className={`${ui.ghost} justify-self-start`}>
              <Plus className="w-4 h-4" /> {t('bio.addLink')}
            </button>
          )}
        </div>
      </form>
      <PhonePreview>
        <BioView look={look} page={page} />
      </PhonePreview>
      <SaveBar form={form} dirty={dirty} busy={saving} save={saved ? undefined : t('bio.publish')} onCancel={() => setDraft(before)} />
    </div>
  );
}
