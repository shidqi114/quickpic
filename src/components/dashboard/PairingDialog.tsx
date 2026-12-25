'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { formatPairingCode } from '@/lib/booth/pairing';
import { timeNow } from '@/lib/clock';
import { newPairingCode, onPaired, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useEvery, useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { Dialog, ui } from './ui';
import { useCopy } from './useCopy';

/** Shows a code to type on the booth, and notices when the booth has used it. */
export function PairingDialog({ booth, onClose }: { booth: BoothRow; onClose: () => void }) {
  const { t } = useDashT();
  const copy = useCopy();
  const code = useLoad(useCallback(() => newPairingCode(booth), [booth]));
  const [paired, setPaired] = useState(false);
  const [now, setNow] = useState(timeNow);
  useEvery(1_000, () => setNow(timeNow()));
  useEffect(() => onPaired(booth, () => setPaired(true)), [booth]);

  const seconds = code.data ? Math.max(0, Math.ceil((code.data.expiresAt - now) / 1000)) : 0;
  const renew = (
    <button type="button" onClick={code.reload} disabled={code.busy} className={ui.ghost}>
      {t('pair.newCode')}
    </button>
  );

  return (
    <Dialog title={t('pair.title', { name: booth.name })} onClose={onClose}>
      {paired ? (
        <>
          <p role="status" className="text-[16px]">
            {t('pair.done', { name: booth.name })}
          </p>
          <button type="button" onClick={onClose} className={`${ui.primary} justify-self-end`}>
            {t('common.close')}
          </button>
        </>
      ) : code.error ? (
        <>
          <p role="alert" className="text-[16px]">
            {t('pair.failed')}
          </p>
          <div>{renew}</div>
        </>
      ) : !code.data ? (
        <Loader2 className="w-5 h-5 animate-spin text-muted" />
      ) : (
        <>
          <p className="text-[16px] text-muted">{t('pair.steps')}</p>
          <p className={`py-6 rounded-2xl bg-paper-surface poster text-[clamp(48px,14vw,72px)] text-center tabular-nums ${seconds ? '' : 'text-muted line-through'}`}>{formatPairingCode(code.data.code)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-[15px] text-muted tabular-nums">
              {seconds ? t('pair.left', { t: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }) : t('pair.expired')}
            </p>
            {seconds > 0 && (
              <button type="button" onClick={() => void copy(code.data!.code)} className={ui.ghost}>
                <Copy className="w-4 h-4" /> {t('pair.copy')}
              </button>
            )}
            {renew}
          </div>
        </>
      )}
    </Dialog>
  );
}
