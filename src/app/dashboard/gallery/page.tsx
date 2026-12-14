'use client';

import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';

export default function GalleryPage() {
  const { t } = useDashT();
  return (
    <>
      <PageHeader title={t('nav.gallery')} />
      <p className="mt-6 text-[16px] text-muted">{t('common.soon')}</p>
    </>
  );
}
