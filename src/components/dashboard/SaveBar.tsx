import { useDashT } from '@/lib/dashStrings';
import { useUnsaved } from './DashContext';
import { ui } from './ui';

interface SaveBarProps {
  /** The form's id. */
  form: string;
  /** Whether there is something to save. */
  dirty: boolean;
  busy?: boolean;
  /** Shows the bar without changes too: an editor that Cancel closes. */
  stay?: boolean;
  /** What the button says instead of "Save". */
  save?: string;
  onCancel: () => void;
}

/** Floats over the page while a form has changes, in the same place for every form. Asks before leaving the page with them. */
export function SaveBar({ form, dirty, busy = false, stay = false, save, onCancel }: SaveBarProps) {
  const { t } = useDashT();
  useUnsaved(dirty);
  if (!dirty && !stay) return null;
  return (
    <div className="fixed z-20 bottom-5 inset-x-4 md:left-[calc(var(--menu)+1rem)] flex justify-center pointer-events-none">
      <div className="pointer-events-auto animate-pop-in p-2.5 pb-3 rounded-2xl bg-ink shadow-[0_10px_30px_rgb(0_0_0/0.3)] flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="h-11 px-5 rounded-xl text-[16px] font-medium text-paper cursor-pointer hover:bg-paper/15 disabled:opacity-50">
          {t('common.cancel')}
        </button>
        <button type="submit" form={form} disabled={busy} className={ui.primary}>
          {save ?? t('common.save')}
        </button>
      </div>
    </div>
  );
}
