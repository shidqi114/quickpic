'use client';

import React, { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { KeyRound, Pencil, Plus, Trash2, Unlink, Wrench } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { SearchField } from '@/components/dashboard/fields';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PairingDialog } from '@/components/dashboard/PairingDialog';
import { usePriceText } from '@/components/dashboard/PriceFields';
import { TroubleshootDialog } from '@/components/dashboard/TroubleshootDialog';
import { Ready, ui } from '@/components/dashboard/ui';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { boothProblems } from '@/lib/booth/health';
import { boothStatus } from '@/lib/booth/pairing';
import { needsPayment, rupiah } from '@/lib/booth/pricing';
import { toConfig } from '@/lib/booth/settings';
import { timeNow } from '@/lib/clock';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { createBooth, deleteBooth, listBooths, unpairBooth, type BoothRow } from '@/lib/dashboard/boothRepo';
import { nextName } from '@/lib/dashboard/pairHere';
import { isOnline } from '@/lib/dashboard/stats';
import { useEvery, useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

const REFRESH = 60_000;
/** Columns that give way on small screens. */
const fromSm = 'hidden sm:table-cell whitespace-nowrap';
const fromMd = 'hidden md:table-cell whitespace-nowrap';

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
  const [now, setNow] = useState(timeNow);
  /** The frames there are, once a photobox shows only some: a picked one may be deleted since. */
  const picky = booths.data?.some((b) => toConfig(b.fields).frameIds.length > 0) ?? false;
  const frames = useLoad(useCallback(async () => (picky ? mergeFrames(FRAME_TEMPLATES, await listFrames(ownerId)).map((f) => f.id) : null), [ownerId, picky])).data;
  const [query, setQuery] = useState('');
  /** The name of a new photobox while it is typed. Home opens the page with the form ready. */
  const [name, setName] = useState<string | null>(useSearchParams().has('add') ? '' : null);
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<BoothRow | null>(null);
  const [helping, setHelping] = useState<BoothRow | null>(null);
  useEvery(REFRESH, () => {
    setNow(timeNow());
    booths.reload();
  });

  const create = async () => {
    setBusy(true);
    const label = name?.trim() || nextName(booths.data ?? []);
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
          <SearchField value={query} onChange={setQuery} />
          {name === null ? (
            <>
              <DashLink href={dashboardHref('/photobox/price')} className={ui.second}>
                {t('price.general')}
              </DashLink>
              <button type="button" onClick={() => setName('')} className={ui.primary}>
                <Plus className="w-4 h-4" /> {t('photobox.add')}
              </button>
            </>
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
              <button type="button" onClick={() => setName(null)} className={ui.second}>
                {t('common.cancel')}
              </button>
            </form>
          )}
        </div>
      </PageHeader>

      <Ready of={{ ...booths, busy: false }}>
        {(list) => {
          const rows = list.filter((b) => `${b.name} ${b.location ?? ''}`.toLowerCase().includes(search));
          if (!rows.length) return <p className={ui.note}>{t(list.length ? 'common.noMatch' : 'photobox.none')}</p>;
          return (
            <div className={`${ui.card} overflow-x-auto`}>
              <table className="w-full text-[15px]">
                <thead>
                  <tr>
                    {(
                      [
                        ['photobox.colName', ''],
                        ['photobox.colPrice', fromMd],
                        ['photobox.colFrames', fromMd],
                        ['photobox.colStatus', fromSm],
                      ] as const
                    ).map(([key, width]) => (
                      <th key={key} scope="col" className={`${ui.th} ${width}`}>
                        {t(key)}
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <Row key={b.id} booth={b} frames={frames} now={now} onPair={() => setPairing(b)} onHelp={() => setHelping(b)} onUnpair={() => void unpair(b)} onDelete={() => void remove(b)} />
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
      {helping && (
        <TroubleshootDialog
          booth={helping}
          onClose={() => {
            setHelping(null);
            booths.reload();
          }}
        />
      )}
    </>
  );
}

interface RowProps {
  booth: BoothRow;
  frames: string[] | null | undefined;
  now: number;
  onPair: () => void;
  onHelp: () => void;
  onUnpair: () => void;
  onDelete: () => void;
}

function Row({ booth, frames, now, onPair, onHelp, onUnpair, onDelete }: RowProps) {
  const { t, locale } = useDashT();
  const price = usePriceText();
  const config = toConfig(booth.fields);
  const shown = config.frameIds.filter((id) => !frames || frames.includes(id)).length;
  const status = boothStatus(booth);
  const paired = status === 'paired';
  const online = paired && isOnline(booth.lastSeenAt, now);
  const edit = dashboardHref(`/photobox/${booth.id}`);
  const action = (label: string, icon: React.ReactNode, onClick: () => void, tone = '') => (
    <button type="button" onClick={onClick} aria-label={`${label} ${booth.name}`} title={label} className={`${ui.icon} ${tone}`}>
      {icon}
    </button>
  );
  const state = (
    <>
      <p className={online ? 'text-positive' : 'text-muted'}>{t(!paired ? (status === 'waiting' ? 'photobox.waiting' : 'photobox.unpaired') : online ? 'photobox.online' : 'photobox.offline')}</p>
      {paired && !online && booth.lastSeenAt && <p className="text-[14px] text-muted">{t('photobox.lastSeen', { t: ago(booth.lastSeenAt, now, locale) })}</p>}
      {online &&
        boothProblems(booth.health).map((p) => (
          <p key={p.key} className="text-[14px] text-negative">
            {t(p.key, 'n' in p ? { n: p.n } : undefined)}
          </p>
        ))}
    </>
  );
  return (
    <tr className={ui.row}>
      <td className={ui.td}>
        <DashLink href={edit} className="text-[16px] font-medium hover:underline underline-offset-4 break-words">
          {booth.name}
        </DashLink>
        {booth.location && <p className="text-[14px] text-muted">{booth.location}</p>}
        {booth.kind === 'local' && <p className="text-[14px] text-muted">{t('photobox.local')}</p>}
        <div className="sm:hidden mt-1">{state}</div>
      </td>
      <td className={`${ui.td} ${fromMd} tabular-nums`}>
        {price.short(config)}
        {needsPayment(config.mode) && config.priceFrom === 'own' && config.pricingModel === 'bundle' && config.bundlePrints > 0 && config.bundlePrice > 0 && (
          <p className="text-[14px] text-muted">{t('photobox.bundle', { n: config.bundlePrints, price: rupiah(config.bundlePrice) })}</p>
        )}
      </td>
      <td className={`${ui.td} ${fromMd} tabular-nums`}>{shown || t('photobox.allFrames')}</td>
      <td className={`${ui.td} ${fromSm}`}>{state}</td>
      <td className={ui.td}>
        <div className="flex justify-end">
          {paired && action(t('help.open'), <Wrench className="w-4 h-4" />, onHelp)}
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
