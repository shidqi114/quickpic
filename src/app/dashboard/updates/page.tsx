'use client';

import React from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { isNewUpdate, UPDATES } from '@/lib/dashboard/updates';

export default function UpdatesPage() {
  const { t, lang } = useDashT();
  return (
    <>
      <PageHeader title={t('updates.title')} />
      <ul className="mt-6 grid gap-6 max-w-2xl">
        {UPDATES.map((u) => (
          <li key={u.date + u.title.en} className="grid gap-1 pb-6 border-b border-paper-line">
            <p className="text-[14px] text-muted tabular-nums flex items-center gap-2">
              {u.date}
              {isNewUpdate(u.date) && <span className="px-2 h-5 rounded bg-accent text-white text-[12px] inline-flex items-center">{t('updates.new')}</span>}
            </p>
            <h2 className="text-[18px] font-semibold">{u.title[lang]}</h2>
            <p className="text-[16px]">{u.body[lang]}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
