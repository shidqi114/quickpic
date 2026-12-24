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
    <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-paper-line">
      <div className="flex items-center gap-4 min-w-0">
        {back !== undefined && (
          <DashLink href={dashboardHref(back)} aria-label={t('photobox.back')} className={ui.icon}>
            <ArrowLeft className="w-4 h-4" />
          </DashLink>
        )}
        <h1 className="text-[clamp(26px,2.6vw,36px)] leading-none font-semibold tracking-[-0.02em] min-w-0 break-words">{title}</h1>
      </div>
      {children}
    </div>
  );
}
