'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { listBooths, listBypassLog } from '@/lib/booth/repo';
import { rupiah } from '@/lib/booth/pricing';
import type { BypassEntry } from '@/lib/booth/bypass';
import { galleryHref } from '@/lib/routes';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const cell = 'px-3 py-3 text-left align-top';

export default function BypassPage() {
  const { t, lang } = useDashT();
  const [entries, setEntries] = useState<Array<BypassEntry & { id: string }> | null>(null);
  const [booths, setBooths] = useState<Record<string, string>>({});
  const [boothId, setBoothId] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      const owner = currentOwnerId();
      const [list, log] = await Promise.all([listBooths(owner), listBypassLog(owner)]);
      if (!live) return;
      setBooths(Object.fromEntries(list.map((b) => [b.id, b.name])));
      setEntries(log);
    })();
    return () => {
      live = false;
    };
  }, []);

  const shown = useMemo(() => (entries ?? []).filter((e) => !boothId || e.boothId === boothId), [entries, boothId]);
  const total = shown.reduce((n, e) => n + e.amount, 0);
  const when = (at: number) =>
    new Date(at).toLocaleString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <PageHeader title={t('nav.bypass')}>
        <select value={boothId} onChange={(e) => setBoothId(e.target.value)} className={input} aria-label={t('gallery.booth')}>
          <option value="">{t('gallery.allBooths')}</option>
          {Object.entries(booths).map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
      </PageHeader>

      {entries === null ? (
        <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />
      ) : shown.length === 0 ? (
        <p className="mt-6 text-[16px] text-muted">{t('bypass.none')}</p>
      ) : (
        <>
          <p className="mt-6 text-[15px] text-muted">{t('bypass.total', { n: shown.length, amount: rupiah(total) })}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[15px] border-collapse">
              <thead className="text-muted text-[14px]">
                <tr className="border-b border-paper-line">
                  <th className={`${cell} font-normal`}>{t('bypass.time')}</th>
                  <th className={`${cell} font-normal`}>{t('gallery.booth')}</th>
                  <th className={`${cell} font-normal`}>{t('bypass.action')}</th>
                  <th className={`${cell} font-normal text-right`}>{t('bypass.amount')}</th>
                  <th className={`${cell} font-normal`}>{t('bypass.by')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className="border-b border-paper-line">
                    <td className={`${cell} tabular-nums whitespace-nowrap`}>{when(e.at)}</td>
                    <td className={cell}>{booths[e.boothId] || t('gallery.unknownBooth')}</td>
                    <td className={cell}>
                      {e.kind === 'payment' ? t('bypass.payment') : t('bypass.reprint')}
                      {e.sessionId && (
                        <a href={galleryHref(e.sessionId)} target="_blank" rel="noreferrer" className="ml-2 text-accent">
                          {t('bypass.session')}
                        </a>
                      )}
                    </td>
                    <td className={`${cell} text-right tabular-nums`}>{rupiah(e.amount)}</td>
                    <td className={cell}>{e.by || <span className="text-muted">{t('bypass.pin')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
