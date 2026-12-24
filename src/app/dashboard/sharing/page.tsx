'use client';

import React, { useCallback, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useDash, useUnsaved } from '@/components/dashboard/DashContext';
import { ColorField, Field, ImageField, SelectField } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Check, Ready, ui } from '@/components/dashboard/ui';
import { loadSharing, saveSharing } from '@/lib/booth/sharingRepo';
import { SAMPLE_PHOTO } from '@/lib/constants';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { DEFAULT_LOOK, FONT_STACK, GALLERY_FONTS, lookVars, toSharingLook, type SharingLook } from '@/lib/sharing';

export default function SharingPage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const saved = useLoad(useCallback(async () => (await loadSharing(ownerId)) ?? { ownerId, ...DEFAULT_LOOK }, [ownerId]));
  return (
    <>
      <PageHeader title={t('nav.sharing')} />
      <Ready of={saved}>{(look) => <LookForm saved={look} onSaved={(next) => saved.change(() => next)} />}</Ready>
    </>
  );
}

function LookForm({ saved, onSaved }: { saved: SharingLook; onSaved: (look: SharingLook) => void }) {
  const { t } = useDashT();
  const { act } = useFeedback();
  const [look, setLook] = useState(saved);
  const [saving, setSaving] = useState(false);
  // As it is saved and shown to guests: half-typed colours fall back to the standard ones.
  const clean = toSharingLook({ ...look }) ?? saved;
  const dirty = JSON.stringify(clean) !== JSON.stringify(toSharingLook({ ...saved }));
  useUnsaved(dirty);

  const set = (change: Partial<SharingLook>) => setLook((l) => ({ ...l, ...change }));
  const color = (key: 'background' | 'text' | 'accent') => <ColorField label={t(`sharing.${key}`)} value={look[key]} standard={DEFAULT_LOOK[key]} onChange={(v) => set({ [key]: v })} />;

  return (
    <form
      className="py-6 flex flex-wrap gap-10"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        await act(async () => {
          await saveSharing(clean);
          onSaved(clean);
        }, t('common.saved'));
        setSaving(false);
      }}
    >
      <div className="grid gap-5 flex-1 min-w-[min(300px,100%)] max-w-2xl content-start">
        <h2 className={ui.heading}>{t('sharing.gallery')}</h2>
        <div className={ui.fields}>
          {color('background')}
          {color('text')}
          {color('accent')}
          <SelectField label={t('sharing.font')} value={look.font} onChange={(font) => set({ font })}>
            {GALLERY_FONTS.map((f) => (
              <option key={f} value={f} style={{ fontFamily: FONT_STACK[f] }}>
                {t(`sharing.font.${f}`)}
              </option>
            ))}
          </SelectField>
          <ImageField label={t('event.logo')} value={look.logoUrl ?? ''} kind="logo" onChange={(logoUrl) => set({ logoUrl })} />
        </div>
        <div className={ui.fields}>
          <Field label="Instagram" placeholder="@name" maxLength={200} value={look.instagram ?? ''} onChange={(instagram) => set({ instagram })} />
          <Field label="TikTok" placeholder="@name" maxLength={200} value={look.tiktok ?? ''} onChange={(tiktok) => set({ tiktok })} />
        </div>
        <div className="grid gap-2">
          <Check label={t('sharing.askReview')} checked={look.askReview === true} onChange={(askReview) => set({ askReview })} />
          {look.askReview && (
            <Field type="url" required pattern="https?://.+" label={t('sharing.reviewUrl')} placeholder="https://maps.app.goo.gl/…" value={look.reviewUrl ?? ''} onChange={(reviewUrl) => set({ reviewUrl })} />
          )}
        </div>

        <h2 className={`${ui.heading} pt-3`}>{t('sharing.consent')}</h2>
        <label className={ui.label}>
          {t('sharing.consentText')}
          <textarea
            rows={3}
            maxLength={400}
            value={look.consentText ?? ''}
            placeholder={t('sharing.consentDefault')}
            onChange={(e) => set({ consentText: e.target.value })}
            className="px-3 py-2 rounded border border-paper-control bg-paper text-ink text-[16px] leading-normal"
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving || !dirty} className={ui.primary}>
            {t('common.save')}
          </button>
          <button type="button" onClick={() => set(DEFAULT_LOOK)} className={ui.second}>
            <RotateCcw className="w-4 h-4" /> {t('sharing.reset')}
          </button>
        </div>
      </div>
      <Preview look={clean} />
    </form>
  );
}

/** A small copy of the guest page with the chosen look. */
function Preview({ look }: { look: SharingLook }) {
  const { t } = useDashT();
  const button = 'h-10 rounded border border-paper-control text-[15px] grid place-items-center';
  return (
    <div style={lookVars(look) as React.CSSProperties} className="w-[260px] rounded border border-paper-line bg-paper text-ink p-4 grid gap-3 self-start">
      <div className="flex items-center justify-between h-8">
        <span className="text-[13px] text-muted">Photobox 1</span>
        {look.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.logoUrl} alt="" className="h-8 max-w-[96px] object-contain" />
        ) : (
          <span className="text-[14px] font-semibold">QuickPic</span>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SAMPLE_PHOTO} alt="" className="w-full aspect-[3/4] object-cover bg-paper-surface" />
      <span className="h-10 rounded bg-accent text-[15px] font-medium grid place-items-center" style={{ color: 'var(--on-accent)' }}>
        {t('sharing.save')}
      </span>
      <span className={button}>{t('sharing.share')}</span>
      {look.askReview && look.reviewUrl && <span className={button}>{t('sharing.review')}</span>}
      {(look.instagram || look.tiktok) && <p className="text-[13px] text-muted text-center break-words">{[look.instagram, look.tiktok].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}
