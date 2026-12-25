'use client';

import React, { useCallback, useId, useState } from 'react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { NumberField } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { SaveBar } from '@/components/dashboard/SaveBar';
import { Ready, ui } from '@/components/dashboard/ui';
import { MAX_RETENTION_DAYS, toConfig } from '@/lib/booth/settings';
import { listBooths, updateBooths, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

export default function SettingsPage() {
  const { t } = useDashT();
  const { ownerId, can } = useDash();
  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  return (
    <>
      <PageHeader title={t('nav.settings')} />
      <Ready of={booths}>
        {(list) =>
          list.length ? (
            <Retention booths={list} onSaved={(saved) => booths.change(() => saved)} />
          ) : (
            <div className="grid gap-4 justify-items-start">
              <p className={ui.note}>{t('photobox.none')}</p>
              {can('photobox') && (
                <DashLink href={dashboardHref('/photobox?add')} className={ui.primary}>
                  {t('photobox.add')}
                </DashLink>
              )}
            </div>
          )
        }
      </Ready>
    </>
  );
}

/** How long photos stay online, for every photobox at once. */
function Retention({ booths, onSaved }: { booths: BoothRow[]; onSaved: (booths: BoothRow[]) => void }) {
  const { t } = useDashT();
  const { act } = useFeedback();
  const form = useId();
  const now = booths.map((b) => toConfig(b.fields).retentionDays);
  const [low, high] = [Math.min(...now), Math.max(...now)];
  const [typed, setTyped] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // Photoboxes set apart from each other start with an empty field and their range as a hint.
  const days = typed ?? (low === high ? low : NaN);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await act(async () => {
      onSaved(await updateBooths(booths, () => ({ retentionDays: days })));
      setTyped(null);
    }, t('common.saved'));
    setSaving(false);
  };

  return (
    <>
      <form id={form} onSubmit={(e) => void save(e)} className={`max-w-md grid gap-3 ${ui.card} p-5 md:p-7`}>
        <NumberField label={t('booth.retention')} value={days} min={1} max={MAX_RETENTION_DAYS} placeholder={low === high ? undefined : `${low}–${high}`} onChange={setTyped} />
        <p className="text-[15px] text-muted">{t('settings.saveAll')}</p>
      </form>
      <SaveBar form={form} dirty={typed !== null && typed !== (low === high ? low : null)} busy={saving} onCancel={() => setTyped(null)} />
    </>
  );
}
