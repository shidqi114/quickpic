'use client';

import React, { useCallback, useId, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useDash } from '@/components/dashboard/DashContext';
import { ColorField, Field, ImageField, SelectField } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PhonePreview } from '@/components/dashboard/PhonePreview';
import { SaveBar } from '@/components/dashboard/SaveBar';
import { Check, Ready, Section, ui } from '@/components/dashboard/ui';
import { GuestPhotos } from '@/components/ui/GuestPhotos';
import { loadSharing, saveSharing } from '@/lib/booth/sharingRepo';
import { SAMPLE_PHOTO, SAMPLE_STRIP } from '@/lib/constants';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import type { Slide } from '@/lib/guestGallery';
import { DEFAULT_LOOK, FONT_STACK, GALLERY_FONTS, toSharingLook, type SharingLook } from '@/lib/sharing';

const SAMPLES: Slide[] = [SAMPLE_STRIP, SAMPLE_PHOTO].map((url) => ({ url, kind: 'image', name: '' }));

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
  const { t, lang } = useDashT();
  const { act } = useFeedback();
  const form = useId();
  const [look, setLook] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [now] = useState(() => Date.now());
  // As it is saved and shown to guests: half-typed colours fall back to the standard ones.
  const clean = toSharingLook({ ...look }) ?? saved;
  const dirty = JSON.stringify(clean) !== JSON.stringify(toSharingLook({ ...saved }));

  const set = (change: Partial<SharingLook>) => setLook((l) => ({ ...l, ...change }));
  const color = (key: 'background' | 'text' | 'accent') => <ColorField label={t(`sharing.${key}`)} value={look[key]} standard={DEFAULT_LOOK[key]} onChange={(v) => set({ [key]: v })} />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      await saveSharing(clean);
      onSaved(clean);
    }, t('common.saved'));
    setSaving(false);
  };

  return (
    <div className="flex max-lg:flex-col items-start gap-8 lg:gap-10">
      <form id={form} onSubmit={(e) => void save(e)} className="flex-1 min-w-0 max-lg:w-full grid gap-4">
        <Section
          title={t('sharing.gallery')}
          action={
            <button type="button" onClick={() => set(DEFAULT_LOOK)} className={ui.ghost}>
              <RotateCcw className="w-4 h-4" /> {t('sharing.reset')}
            </button>
          }
        >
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
          <Field label="Instagram" placeholder="@name" maxLength={200} value={look.instagram ?? ''} onChange={(instagram) => set({ instagram })} />
          <Field label="TikTok" placeholder="@name" maxLength={200} value={look.tiktok ?? ''} onChange={(tiktok) => set({ tiktok })} />
          <div className="col-span-full">
            <Check label={t('sharing.askReview')} checked={look.askReview === true} onChange={(askReview) => set({ askReview })} />
          </div>
          {look.askReview && (
            <Field
              className="col-span-full"
              type="url"
              required
              pattern="https?://.+"
              label={t('sharing.reviewUrl')}
              placeholder="https://maps.app.goo.gl/…"
              value={look.reviewUrl ?? ''}
              onChange={(reviewUrl) => set({ reviewUrl })}
            />
          )}
        </Section>
        <Section title={t('sharing.consent')}>
          <label className={`${ui.label} col-span-full`}>
            {t('sharing.consentText')}
            <textarea
              rows={3}
              maxLength={400}
              value={look.consentText ?? ''}
              placeholder={t('sharing.consentDefault')}
              onChange={(e) => set({ consentText: e.target.value })}
              className={`${ui.input} h-auto py-2.5 leading-normal`}
            />
          </label>
        </Section>
      </form>
      <PhonePreview>
        <GuestPhotos look={clean} language={lang} boothName="Photobox 1" takenAt={now} keptUntil={0} slides={SAMPLES} onSave={() => {}} onShare={() => {}} />
      </PhonePreview>
      <SaveBar form={form} dirty={dirty} busy={saving} onCancel={() => setLook(saved)} />
    </div>
  );
}
