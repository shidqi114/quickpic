'use client';

import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { ImageField } from '@/components/dashboard/EventEditor';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { DEFAULT_LOOK, GALLERY_FONTS, FONT_STACK, lookVars, type GalleryFont, type SharingLook } from '@/lib/sharing';
import { getSharing, saveSharing } from '@/lib/booth/sharingRepo';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const label = 'grid gap-1 text-[14px] text-muted';

function ColorField({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={label}>
      {name}
      <span className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-10 h-10 rounded border border-paper-control bg-paper cursor-pointer" />
        <input value={value} onChange={(e) => onChange(e.target.value)} pattern="#[0-9a-fA-F]{6}" className={`${input} w-28 tabular-nums uppercase`} />
      </span>
    </label>
  );
}

/** A small copy of the guest gallery, drawn with the chosen look. */
function Preview({ look }: { look: SharingLook }) {
  const { t } = useDashT();
  return (
    <div style={lookVars(look) as React.CSSProperties} className="w-[260px] rounded border border-paper-line bg-paper text-ink p-4 grid gap-3 self-start">
      <div className="flex items-center justify-between h-8">
        <span className="text-[13px] text-muted">Booth</span>
        {look.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.logoUrl} alt="" className="h-8 max-w-[96px] object-contain" />
        ) : (
          <span className="text-[14px] font-semibold">QuickPic</span>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mock/session-1.jpg" alt="" className="w-full aspect-[3/4] object-cover bg-paper-surface" />
      <span className="h-10 rounded bg-accent text-[15px] font-medium grid place-items-center" style={{ color: 'var(--on-accent)' }}>
        {t('sharing.save')}
      </span>
      <span className="h-10 rounded border border-paper-control text-[15px] grid place-items-center">{t('sharing.share')}</span>
      {look.askReview && look.reviewUrl && <span className="h-10 rounded border border-paper-control text-[15px] grid place-items-center">{t('sharing.review')}</span>}
      {(look.instagram || look.tiktok) && <p className="text-[13px] text-muted text-center">{[look.instagram, look.tiktok].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

export default function SharingPage() {
  const { t } = useDashT();
  const [look, setLook] = useState<SharingLook | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    const ownerId = currentOwnerId();
    void getSharing(ownerId).then((l) => setLook(l ?? { ownerId, ...DEFAULT_LOOK }));
  }, []);

  if (!look) return <PageHeader title={t('nav.sharing')} />;

  const set = <K extends keyof SharingLook>(k: K, v: SharingLook[K]) => {
    setLook({ ...look, [k]: v });
    setState('idle');
  };

  return (
    <>
      <PageHeader title={t('nav.sharing')} />
      <form
        className="py-6 flex flex-wrap gap-10"
        onSubmit={async (e) => {
          e.preventDefault();
          setState('saving');
          try {
            await saveSharing(look);
            setState('saved');
          } catch {
            setState('error');
          }
        }}
      >
        <div className="grid gap-5 flex-1 min-w-[300px] max-w-xl content-start">
          <h2 className="text-[18px] font-semibold">{t('sharing.gallery')}</h2>
          <div className="flex flex-wrap gap-5">
            <ColorField name={t('sharing.background')} value={look.background} onChange={(v) => set('background', v)} />
            <ColorField name={t('sharing.text')} value={look.text} onChange={(v) => set('text', v)} />
            <ColorField name={t('sharing.accent')} value={look.accent} onChange={(v) => set('accent', v)} />
          </div>
          <label className={label}>
            {t('sharing.font')}
            <select value={look.font} onChange={(e) => set('font', e.target.value as GalleryFont)} className={`${input} w-48`} style={{ fontFamily: FONT_STACK[look.font] }}>
              {GALLERY_FONTS.map((f) => (
                <option key={f} value={f} style={{ fontFamily: FONT_STACK[f] }}>
                  {t(`sharing.font.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <ImageField label={t('event.logo')} value={look.logoUrl} kind="logo" onChange={(v) => set('logoUrl', v)} />
          <div className="flex flex-wrap gap-5">
            <label className={label}>
              Instagram
              <input value={look.instagram ?? ''} placeholder="@name" onChange={(e) => set('instagram', e.target.value || undefined)} className={`${input} w-48`} />
            </label>
            <label className={label}>
              TikTok
              <input value={look.tiktok ?? ''} placeholder="@name" onChange={(e) => set('tiktok', e.target.value || undefined)} className={`${input} w-48`} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-[15px]">
            <input type="checkbox" checked={look.askReview === true} onChange={(e) => set('askReview', e.target.checked)} className="w-4 h-4 accent-accent" />
            {t('sharing.askReview')}
          </label>
          {look.askReview && (
            <label className={label}>
              {t('sharing.reviewUrl')}
              <input type="url" value={look.reviewUrl ?? ''} placeholder="https://maps.app.goo.gl/…" onChange={(e) => set('reviewUrl', e.target.value || undefined)} className={input} />
            </label>
          )}

          <h2 className="text-[18px] font-semibold pt-3">{t('sharing.consent')}</h2>
          <label className={label}>
            {t('sharing.consentText')}
            <textarea
              rows={3}
              value={look.consentText ?? ''}
              placeholder={t('sharing.consentDefault')}
              onChange={(e) => set('consentText', e.target.value || undefined)}
              className="px-3 py-2 rounded border border-paper-control bg-paper text-ink text-[15px] leading-normal"
            />
          </label>

          <div className="flex items-center gap-3">
            <button type="submit" disabled={state === 'saving'} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
              {t('common.save')}
            </button>
            <button
              type="button"
              onClick={() => {
                setLook({ ownerId: look.ownerId, ...DEFAULT_LOOK, consentText: look.consentText });
                setState('idle');
              }}
              className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> {t('sharing.reset')}
            </button>
            {state === 'saved' && <span className="text-[15px] text-positive">{t('common.saved')}</span>}
            {state === 'error' && <span className="text-[15px] text-negative">{t('common.offline')}</span>}
          </div>
        </div>
        <Preview look={look} />
      </form>
    </>
  );
}
