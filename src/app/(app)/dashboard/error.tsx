'use client';

import { useEffect } from 'react';
import { ui } from '@/components/dashboard/ui';
import { useDashT } from '@/lib/dashStrings';

/** A fault on one dashboard page. The menu around it keeps working. */
export default function DashboardFault({ error }: { error: Error }) {
  const { t } = useDashT();
  useEffect(() => console.error('The page stopped:', error), [error]);
  return (
    <div role="alert" className="grid gap-4 justify-items-start">
      <p className="text-[18px]">{t('common.crashed')}</p>
      <button type="button" onClick={() => window.location.reload()} className={ui.primary}>
        {t('common.retry')}
      </button>
    </div>
  );
}
