import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { DashLink } from './DashContext';
import { ui } from './ui';

/** A page's title, a way back for pages below another one, and the page's own buttons. */
export function PageHeader({ title, back, children }: { title: string; back?: string; children?: React.ReactNode }) {
  const { t } = useDashT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 pb-7">
      <div className="flex items-center gap-2 min-w-0">
        {back !== undefined && (
          <DashLink href={dashboardHref(back)} aria-label={t('photobox.back')} className={`${ui.icon} -ml-2`}>
            <ArrowLeft className="w-6 h-6" />
          </DashLink>
        )}
        <h1 className="poster text-[clamp(38px,4vw,52px)] min-w-0 break-words">{title}</h1>
      </div>
      {children}
    </div>
  );
}
