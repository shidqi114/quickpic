'use client';

import React, { useCallback, useState } from 'react';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { useDash, useUnsaved } from '@/components/dashboard/DashContext';
import { Field } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import { bioUrl, cleanLinks, linkProblem, MAX_LINKS, normalizeSlug, slugProblem, typedSlug, type BioLink, type BioPage } from '@/lib/bio';
import { getOwnerBio, saveBioPage } from '@/lib/bioRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';

export default function LinkPage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const page = useLoad(useCallback(() => getOwnerBio(ownerId), [ownerId]));
  return (
    <>
      <PageHeader title={t('nav.link')}>
        {page.data && (
          <a href={bioUrl('', page.data.slug)} target="_blank" rel="noreferrer" className={`${ui.ghost} h-11`}>
            {t('bio.open')} <ArrowUpRight className="w-4 h-4" />
          </a>
        )}
      </PageHeader>
      <Ready of={page}>{(saved) => <BioForm saved={saved} onSaved={(next) => page.change(() => next)} />}</Ready>
    </>
  );
}

function BioForm({ saved, onSaved }: { saved: BioPage | null; onSaved: (page: BioPage) => void }) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { act, tell } = useFeedback();
  const [slug, setSlug] = useState(saved?.slug ?? '');
  const [title, setTitle] = useState(saved?.title ?? '');
  const [links, setLinks] = useState<BioLink[]>(saved?.links ?? []);
  const [taken, setTaken] = useState('');
  const [saving, setSaving] = useState(false);

  const page: BioPage = { slug: normalizeSlug(slug), ownerId, title: title.trim(), links: cleanLinks(links) };
  const dirty = saved ? page.slug !== saved.slug || page.title !== saved.title || JSON.stringify(links) !== JSON.stringify(saved.links) : slug !== '' || title !== '' || links.length > 0;
  useUnsaved(dirty);

  const short = page.slug && slugProblem(page.slug);
  const slugError = page.slug && page.slug === taken ? t('bio.err.taken') : short && t(`bio.err.${short}`);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      if ((await saveBioPage(page, saved?.slug)) === 'taken') return setTaken(page.slug);
      onSaved(page);
      setSlug(page.slug);
      setLinks(page.links);
      tell(t('common.saved'));
    });
    setSaving(false);
  };

  const setLink = (i: number, change: Partial<BioLink>) => setLinks(links.map((l, j) => (j === i ? { ...l, ...change } : l)));

  return (
    <form onSubmit={(e) => void save(e)} className="py-6 grid gap-5 max-w-2xl">
      <label className={ui.label}>
        {t('bio.address')}
        <span className="flex min-w-0">
          <span className="h-11 px-3 inline-flex items-center rounded-l border border-r-0 border-paper-control bg-paper-surface text-[15px] truncate">{bioUrl(window.location.host, '')}</span>
          <input
            required
            value={slug}
            ref={(el) => el?.setCustomValidity(slugError || '')}
            aria-invalid={!!slugError}
            onChange={(e) => setSlug(typedSlug(e.target.value))}
            className={`${ui.input} rounded-l-none flex-1 min-w-28 ${slugError ? 'border-negative!' : ''}`}
          />
        </span>
        {slugError && (
          <span role="alert" className="text-negative">
            {slugError}
          </span>
        )}
      </label>
      <Field label={t('bio.title')} maxLength={80} value={title} onChange={setTitle} />

      <div className="grid gap-3">
        <h2 className="text-[16px] font-semibold">{t('bio.links')}</h2>
        {links.map((l, i) => {
          const problem = linkProblem(l);
          return (
            <div key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[11rem_1fr_auto] gap-2 items-start">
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
              <button type="button" onClick={() => setLinks(links.filter((_, j) => j !== i))} aria-label={`${t('common.delete')} ${l.label}`} title={t('common.delete')} className={`${ui.icon} h-11 w-11 mt-[25px]`}>
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
        {links.length < MAX_LINKS && (
          <button type="button" onClick={() => setLinks([...links, { label: '', url: '' }])} className={`${ui.ghost} justify-self-start`}>
            <Plus className="w-4 h-4" /> {t('bio.addLink')}
          </button>
        )}
      </div>

      <button type="submit" disabled={saving || !dirty} className={`${ui.primary} justify-self-start`}>
        {t(saved ? 'common.save' : 'bio.publish')}
      </button>
    </form>
  );
}
