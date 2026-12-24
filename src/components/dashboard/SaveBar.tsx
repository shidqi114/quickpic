import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { DashLink } from './DashContext';
import { ui } from './ui';

/** Stays at the bottom of a long form. `form` is the form's id, `back` the page that Cancel goes to. */
export function SaveBar({ form, back, disabled }: { form: string; back: string; disabled: boolean }) {
  const { t } = useDashT();
  return (
    <div className="sticky bottom-0 z-10 -mb-8 -mx-5 md:-mx-6 lg:-mx-10 px-5 md:px-6 lg:px-10 py-3 flex justify-end gap-3 bg-paper border-t border-paper-line">
      <DashLink href={dashboardHref(back)} className={ui.second}>
        {t('photobox.cancelChanges')}
      </DashLink>
      <button type="submit" form={form} disabled={disabled} className={ui.primary}>
        {t('photobox.saveChanges')}
      </button>
    </div>
  );
}
