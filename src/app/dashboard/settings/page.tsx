'use client';

import React, { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { listBooths, pushBoothFields, type BoothDoc } from '@/lib/booth/repo';
import { clampInt, setField, toConfig, DEFAULT_BOOTH_CONFIG } from '@/lib/booth/settings';

type BoothRow = BoothDoc & { id: string; kind: 'firestore' | 'local' };

export default function SettingsPage() {
  const { t } = useDashT();
  const [booths, setBooths] = useState<BoothRow[]>([]);
  const [days, setDays] = useState(DEFAULT_BOOTH_CONFIG.retentionDays);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    void listBooths(currentOwnerId()).then((b) => {
      setBooths(b);
      if (b[0]) setDays(toConfig(b[0].fields).retentionDays);
    });
  }, []);

  const save = async () => {
    const v = clampInt(days, 1, 90, DEFAULT_BOOTH_CONFIG.retentionDays);
    setDays(v);
    setState('saving');
    const fields = setField({}, 'retentionDays', v);
    const results = await Promise.allSettled(booths.map((b) => pushBoothFields(b.id, b.kind, fields)));
    setState(results.some((r) => r.status === 'rejected') ? 'error' : 'saved');
  };

  return (
    <>
      <PageHeader title={t('nav.settings')} />
      <form
        className="mt-6 grid gap-4 max-w-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="grid gap-1 text-[14px] text-muted">
          {t('booth.retention')}
          <input
            type="number"
            min={1}
            max={90}
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setState('idle');
            }}
            className="h-11 px-3 rounded border border-paper-control bg-paper text-ink text-[16px] tabular-nums"
          />
        </label>
        <p className="text-[14px] text-muted">{t('settings.saveAll')}</p>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={state === 'saving' || !booths.length}
            className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50"
          >
            {t('common.save')}
          </button>
          {state === 'saved' && <span className="text-[14px] text-accent">{t('common.saved')}</span>}
          {state === 'error' && <span className="text-[14px] text-negative">{t('common.offline')}</span>}
        </div>
      </form>
    </>
  );
}
