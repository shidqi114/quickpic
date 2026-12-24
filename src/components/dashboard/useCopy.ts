import { useCallback } from 'react';
import { useDashT } from '@/lib/dashStrings';
import { useFeedback } from './Feedback';

/** Copies a text and says so. */
export function useCopy() {
  const { t } = useDashT();
  const { tell } = useFeedback();
  return useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        tell(t('gallery.copied'));
      } catch {
        tell(t('common.copyFailed'), true);
      }
    },
    [t, tell]
  );
}
