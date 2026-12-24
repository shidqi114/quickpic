'use client';

import { PageHeader } from '@/components/dashboard/PageHeader';
import { isNewUpdate, UPDATES } from '@/lib/dashboard/updates';
import { useDashT } from '@/lib/dashStrings';

export default function UpdatesPage() {
  const { t, lang, locale } = useDashT();
  return (
    <>
      <PageHeader title={t('nav.updates')} />
      <ul className="max-w-2xl divide-y divide-paper-line">
        {UPDATES.map((u) => (
          <li key={u.date + u.title.en} className="grid gap-1 py-6">
            <p className="text-[14px] text-muted flex items-center gap-2">
              {new Date(`${u.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}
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
