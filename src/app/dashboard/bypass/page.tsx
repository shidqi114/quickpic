'use client';

import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';

export default function BypassPage() {
  const { t } = useDashT();
  return (
    <>
      <PageHeader title={t('nav.bypass')} />
      <p className="mt-6 text-[16px] text-muted">{t('common.soon')}</p>
    </>
  );
}
