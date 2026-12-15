'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { bioUrl, cleanLinks, normalizeSlug, slugProblem, MAX_LINKS, type BioLink } from '@/lib/bio';
import { deleteBioPage, getOwnerBio, saveBioPage } from '@/lib/bioRepo';

const input = 'h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px]';
const label = 'grid gap-1 text-[14px] text-muted';

export default function LinkPage() {
  const { t } = useDashT();
  const [owner, setOwner] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [links, setLinks] = useState<BioLink[]>([]);
  const [error, setError] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  useEffect(() => {
    const id = currentOwnerId();
    setOwner(id);
    void getOwnerBio(id).then((p) => {
      if (!p) return;
      setSaved(p.slug);
      setSlug(p.slug);
      setTitle(p.title);
      setLinks(p.links);
    });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeSlug(slug);
    const problem = slugProblem(clean);
    if (problem) return setError(t(`bio.err.${problem}`));
    setState('saving');
    // Changing the address moves the page: the old address is released.
    const res = await saveBioPage({ slug: clean, ownerId: owner, title: title.trim(), links: cleanLinks(links) });
    if (res === 'taken') {
      setState('idle');
      return setError(t('bio.err.taken'));
    }
    if (saved && saved !== clean) await deleteBioPage(saved);
    setSaved(clean);
    setSlug(clean);
    setLinks(cleanLinks(links));
    setError('');
    setState('saved');
  };

  const setLink = (i: number, p: Partial<BioLink>) => {
    setLinks(links.map((l, j) => (j === i ? { ...l, ...p } : l)));
    setState('idle');
  };

  return (
    <>
      <PageHeader title={t('nav.link')} />
      <form onSubmit={submit} className="py-6 grid gap-5 max-w-xl">
        <label className={label}>
          {t('bio.address')}
          <span className="flex items-center">
            <span className="h-11 px-3 inline-flex items-center rounded-l border border-r-0 border-paper-control bg-paper-surface text-[15px] text-muted">{origin.replace(/^https?:\/\//, '')}/l/</span>
            <input value={slug} onChange={(e) => { setSlug(normalizeSlug(e.target.value)); setState('idle'); setError(''); }} required className={`${input} rounded-l-none flex-1 min-w-0`} />
          </span>
        </label>
        <label className={label}>
          {t('bio.title')}
          <input value={title} onChange={(e) => { setTitle(e.target.value); setState('idle'); }} className={input} />
        </label>
        <div className="grid gap-3">
          <p className="text-[14px] text-muted">{t('bio.links')}</p>
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input value={l.label} onChange={(e) => setLink(i, { label: e.target.value })} placeholder={t('bio.label')} className={`${input} w-44`} />
              <input value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} placeholder="https://" className={`${input} flex-1 min-w-0`} />
              <button type="button" onClick={() => { setLinks(links.filter((_, j) => j !== i)); setState('idle'); }} aria-label={t('photobox.delete')} className="w-11 h-11 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface">
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {links.length < MAX_LINKS && (
            <button type="button" onClick={() => setLinks([...links, { label: '', url: '' }])} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2 justify-self-start">
              <Plus className="w-4 h-4" /> {t('bio.addLink')}
            </button>
          )}
        </div>
        {error && <p role="alert" className="text-[15px] text-negative">{error}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={state === 'saving'} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
            {saved ? t('common.save') : t('bio.publish')}
          </button>
          {state === 'saved' && <span className="text-[15px] text-positive">{t('common.saved')}</span>}
          {saved && (
            <a href={bioUrl(origin, saved)} target="_blank" rel="noreferrer" className="ml-auto text-[15px] text-accent inline-flex items-center gap-1">
              {t('bio.open')} <ArrowUpRight className="w-4 h-4" />
            </a>
          )}
        </div>
      </form>
    </>
  );
}
