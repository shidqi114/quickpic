'use client';

import React, { useCallback, useState } from 'react';
import { KeyRound, Pencil, Plus, Search, Trash2, Unlink } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PairingDialog } from '@/components/dashboard/PairingDialog';
import { Ready, ui } from '@/components/dashboard/ui';
import { boothProblems } from '@/lib/booth/health';
import { boothStatus } from '@/lib/booth/pairing';
import { rupiah } from '@/lib/booth/pricing';
import { toConfig } from '@/lib/booth/settings';
import { createBooth, deleteBooth, listBooths, unpairBooth, type BoothRow } from '@/lib/dashboard/boothRepo';
import { isOnline } from '@/lib/dashboard/stats';
import { useEvery, useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

const REFRESH = 60_000;
const cell = 'px-4 py-3 text-[15px] whitespace-nowrap';

/** "3 min. ago", in the dashboard's language. */
function ago(at: number, now: number, locale: string) {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes / 1440), 'day'];
  return new Intl.RelativeTimeFormat(locale, { style: 'short' }).format(-n, unit);
}

export default function PhotoboxPage() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { ask, act } = useFeedback();
  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState('');
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<BoothRow | null>(null);
  useEvery(REFRESH, () => {
    setNow(Date.now());
    booths.reload();
  });

  const create = async () => {
    setBusy(true);
    const label = name?.trim() || `Photobox ${(booths.data?.length ?? 0) + 1}`;
    const ok = await act(async () => {
      const booth = await createBooth(ownerId, label);
      booths.change((list) => [...list, booth]);
      setPairing(booth);
    });
    setBusy(false);
    if (ok) setName(null);
  };

  const unpair = async (b: BoothRow) => {
    if (!(await ask({ text: t('photobox.confirmUnpair', { name: b.name }), action: t('photobox.unpair') }))) return;
    if (await act(() => unpairBooth(b))) booths.reload();
  };

  const remove = async (b: BoothRow) => {
    if (!(await ask({ text: t('photobox.confirmDelete', { name: b.name }), action: t('common.delete') }))) return;
    if (await act(() => deleteBooth(b))) booths.change((list) => list.filter((x) => x.id !== b.id));
  };

  const search = query.trim().toLowerCase();

  return (
    <>
      <PageHeader title={t('photobox.title')}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('photobox.search')} aria-label={t('photobox.search')} className={`${ui.input} pl-9 w-56`} />
          </label>
          {name === null ? (
            <button type="button" onClick={() => setName('')} className={ui.primary}>
              <Plus className="w-4 h-4" /> {t('photobox.add')}
            </button>
          ) : (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t('photobox.name')} aria-label={t('photobox.name')} className={`${ui.input} w-56`} />
              <button type="submit" disabled={busy} className={ui.primary}>
                {t('common.save')}
              </button>
              <button type="button" onClick={() => setName(null)} className={`${ui.ghost} h-11`}>
                {t('common.cancel')}
              </button>
            </form>
          )}
        </div>
      </PageHeader>

      <Ready of={{ ...booths, busy: false }}>
        {(list) => {
          const rows = list.filter((b) => `${b.name} ${b.location ?? ''}`.toLowerCase().includes(search));
          if (!rows.length) return <p className={`mt-6 ${ui.note}`}>{t(list.length ? 'common.noMatch' : 'photobox.none')}</p>;
          return (
            <div className="mt-6 border border-paper-line rounded overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-paper-line text-[14px] text-muted">
                    {(['photobox.colName', 'photobox.location', 'photobox.colPrice', 'photobox.colFrames', 'photobox.colStatus'] as const).map((k) => (
                      <th key={k} scope="col" className={`${cell} font-normal`}>
                        {t(k)}
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {rows.map((b) => (
                    <Row key={b.id} booth={b} now={now} onPair={() => setPairing(b)} onUnpair={() => void unpair(b)} onDelete={() => void remove(b)} />
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      </Ready>

      {pairing && (
        <PairingDialog
          booth={pairing}
          onClose={() => {
            setPairing(null);
            booths.reload();
          }}
        />
      )}
    </>
  );
}

function Row({ booth, now, onPair, onUnpair, onDelete }: { booth: BoothRow; now: number; onPair: () => void; onUnpair: () => void; onDelete: () => void }) {
  const { t, locale } = useDashT();
  const config = toConfig(booth.fields);
  const status = boothStatus(booth);
  const paired = status === 'paired';
  const online = paired && isOnline(booth.lastSeenAt, now);
  const edit = dashboardHref(`/photobox/${booth.id}`);
  const action = (label: string, icon: React.ReactNode, onClick: () => void, tone = '') => (
    <button type="button" onClick={onClick} aria-label={`${label} ${booth.name}`} title={label} className={`${ui.icon} ${tone}`}>
      {icon}
    </button>
  );
  return (
    <tr>
      <td className={cell}>
        <DashLink href={edit} className="text-[16px] font-medium hover:underline underline-offset-4">
          {booth.name}
        </DashLink>
        {booth.kind === 'local' && <p className="text-[14px] text-muted">{t('photobox.local')}</p>}
      </td>
      <td className={cell}>{booth.location || <span className="text-muted">—</span>}</td>
      <td className={`${cell} tabular-nums`}>
        {config.mode === 'event' ? (
          t('photobox.event')
        ) : config.pricingModel === 'category' ? (
          t('booth.modelCategory')
        ) : (
          <>
            {rupiah(config.price)}
            {config.bundlePrints > 0 && config.bundlePrice > 0 && (
              <p className="text-[14px] text-muted">{t('photobox.bundle', { n: config.bundlePrints, price: rupiah(config.bundlePrice) })}</p>
            )}
          </>
        )}
      </td>
      <td className={`${cell} tabular-nums`}>{config.frameIds.length || t('photobox.allFrames')}</td>
      <td className={cell}>
        <p className={online ? 'text-positive' : 'text-muted'}>{t(!paired ? (status === 'waiting' ? 'photobox.waiting' : 'photobox.unpaired') : online ? 'photobox.online' : 'photobox.offline')}</p>
        {paired && !online && booth.lastSeenAt && <p className="text-[14px] text-muted">{t('photobox.lastSeen', { t: ago(booth.lastSeenAt, now, locale) })}</p>}
        {online &&
          boothProblems(booth.health).map((p) => (
            <p key={p.key} className="text-[14px] text-negative">
              {t(p.key, 'n' in p ? { n: p.n } : undefined)}
            </p>
          ))}
      </td>
      <td className={cell}>
        <div className="flex justify-end gap-2">
          <DashLink href={edit} aria-label={`${t('photobox.edit')} ${booth.name}`} title={t('photobox.edit')} className={ui.icon}>
            <Pencil className="w-4 h-4" />
          </DashLink>
          {paired ? action(t('photobox.unpair'), <Unlink className="w-4 h-4" />, onUnpair) : action(t('photobox.pairAgain'), <KeyRound className="w-4 h-4" />, onPair)}
          {action(t('common.delete'), <Trash2 className="w-4 h-4" />, onDelete, 'text-negative')}
        </div>
      </td>
    </tr>
  );
}
