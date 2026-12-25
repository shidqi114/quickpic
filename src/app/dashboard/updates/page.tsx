'use client';

import { PageHeader } from '@/components/dashboard/PageHeader';
import { ui } from '@/components/dashboard/ui';
import { isNewUpdate, UPDATES } from '@/lib/dashboard/updates';
import { useDashT } from '@/lib/dashStrings';

export default function UpdatesPage() {
  const { t, lang, locale } = useDashT();
  return (
    <>
      <PageHeader title={t('nav.updates')} />
      <ul className={`${ui.card} divide-y divide-paper-line`}>
        {UPDATES.map((u) => (
          <li key={u.date + u.title.en} className="p-5 md:p-7 grid md:grid-cols-[11rem_1fr] gap-x-8 gap-y-2">
            <p className="text-[15px] text-muted flex md:flex-col items-center md:items-start gap-2">
              {new Date(`${u.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}
              {isNewUpdate(u.date) && <span className="px-2 h-6 rounded-lg bg-accent text-white text-[13px] font-medium inline-flex items-center">{t('updates.new')}</span>}
            </p>
            <div className="max-w-2xl grid gap-1.5">
              <h2 className={ui.heading}>{u.title[lang]}</h2>
              <p className="text-[16px]">{u.body[lang]}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
