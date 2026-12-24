'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Unlink, KeyRound, Pencil, Search } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { KioskPairingModal } from '@/components/ui/KioskPairingModal';
import { toConfig } from '@/lib/booth/settings';
import { MAIN_OUTLET } from '@/lib/booth/templates';
import { currentOwnerId } from '@/lib/owner';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import { boothStatus, type BoothDoc } from '@/lib/booth/pairing';
import { boothProblems } from '@/lib/booth/health';
import { createBooth, deleteBooth, listBooths, regenerateCode, unpairBooth } from '@/lib/booth/repo';

type BoothRow = BoothDoc & { id: string; kind: 'firestore' | 'local' };

interface CodeView {
  booth: { id: string; name: string; ownerId: string; outletId: string };
  location: string;
  code: string;
}

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

function ago(at: number | undefined, now = Date.now()) {
  if (!at) return '';
  const m = Math.max(0, Math.round((now - at) / 60_000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
}

const btn = 'h-10 w-10 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface';
const cell = 'px-4 py-3 text-[15px] align-middle whitespace-nowrap';

export default function PhotoboxPage() {
  const { t } = useDashT();
  const [ownerId, setOwnerId] = useState('');
  const [booths, setBooths] = useState<BoothRow[]>([]);
  const [drafting, setDrafting] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [codeView, setCodeView] = useState<CodeView | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async (uid: string) => {
    setBooths(await listBooths(uid));
  }, []);

  useEffect(() => {
    const uid = currentOwnerId();
    setOwnerId(uid);
    void load(uid);
  }, [load]);

  const create = async () => {
    const name = draftName.trim() || `Photobox ${booths.length + 1}`;
    setBusy(true);
    try {
      const res = await createBooth(ownerId, MAIN_OUTLET, name);
      setCodeView({ booth: { id: res.boothId, name, ownerId, outletId: MAIN_OUTLET }, location: '', code: res.code });
      setDrafting(false);
      setDraftName('');
      await load(ownerId);
    } catch (err) {
      console.error('Create booth failed', err);
      alert(t('photobox.codeFailed'));
    } finally {
      setBusy(false);
    }
  };

  const showCode = async (b: BoothRow) => {
    try {
      const { code } = await regenerateCode(b);
      setCodeView({ booth: { id: b.id, name: b.name, ownerId: b.ownerId, outletId: b.outletId }, location: b.location ?? '', code });
    } catch (err) {
      console.error('Regenerate code failed', err);
      alert(t('photobox.codeFailed'));
    }
  };

  const unpair = async (b: BoothRow) => {
    if (!confirm(t('photobox.confirmUnpair', { name: b.name }))) return;
    await unpairBooth(b.id, b.kind);
    await load(ownerId);
  };

  const remove = async (b: BoothRow) => {
    if (!confirm(t('photobox.confirmDelete', { name: b.name }))) return;
    await deleteBooth(b.id, b.kind);
    await load(ownerId);
  };

  const statusLabel = (b: BoothRow) => {
    const s = boothStatus(b);
    return s === 'paired' ? t('photobox.paired') : s === 'waiting' ? t('photobox.waiting') : t('photobox.unpaired');
  };

  const q = query.trim().toLowerCase();
  const rows = booths.filter((b) => `${b.name} ${b.location ?? ''}`.toLowerCase().includes(q));

  return (
    <>
      <PageHeader title={t('photobox.title')}>
        <label className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('photobox.search')} className="h-11 pl-9 pr-3 rounded border border-paper-control bg-paper text-[16px] w-56" />
        </label>
        {drafting ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={t('photobox.name')}
              className="h-11 px-3 rounded border border-paper-control text-[16px] w-56"
            />
            <button type="submit" disabled={busy} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
              {t('photobox.create')}
            </button>
            <button type="button" onClick={() => setDrafting(false)} className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
              {t('common.cancel')}
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setDrafting(true)} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer">
            <span className="inline-flex items-center gap-2"><Plus className="w-4 h-4" /> {t('photobox.add')}</span>
          </button>
        )}
      </PageHeader>

      <div className="mt-6">
        {rows.length === 0 ? (
          <p className="text-[15px] text-muted">{t('photobox.none')}</p>
        ) : (
          <div className="border border-paper-line rounded overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-paper-line text-[13px] uppercase tracking-wide text-muted">
                  <th className={`${cell} font-medium`}>{t('photobox.colName')}</th>
                  <th className={`${cell} font-medium`}>{t('photobox.location')}</th>
                  <th className={`${cell} font-medium`}>{t('photobox.colPrice')}</th>
                  <th className={`${cell} font-medium`}>{t('photobox.colFrames')}</th>
                  <th className={`${cell} font-medium`}>{t('photobox.colStatus')}</th>
                  <th className={`${cell} font-medium text-right`} />
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {rows.map((b) => {
                  const s = boothStatus(b);
                  const c = toConfig(b.fields);
                  return (
                    <tr key={b.id}>
                      <td className={cell}>
                        <Link href={dashboardHref(`/photobox/${b.id}`)} className="text-[16px] font-medium hover:underline">{b.name}</Link>
                        <p className="text-[13px] text-muted tabular-nums">{b.kind === 'local' ? t('photobox.local') : b.id}</p>
                      </td>
                      <td className={cell}>{b.location || <span className="text-muted">—</span>}</td>
                      <td className={`${cell} tabular-nums`}>
                        {c.mode === 'regular' ? (
                          <>
                            {rupiah(c.price)}
                            {c.bundlePrints > 0 && c.bundlePrice > 0 && (
                              <p className="text-[13px] text-muted">{t('photobox.bundle', { n: c.bundlePrints, price: rupiah(c.bundlePrice) })}</p>
                            )}
                          </>
                        ) : (
                          t('photobox.event')
                        )}
                      </td>
                      <td className={`${cell} tabular-nums`}>{c.frameIds.length || t('photobox.allFrames')}</td>
                      <td className={cell}>
                        <span className={s === 'paired' ? 'text-accent' : 'text-muted'}>{statusLabel(b)}</span>
                        {b.lastSeenAt ? <p className="text-[13px] text-muted">{t('photobox.lastSeen', { t: ago(b.lastSeenAt) })}</p> : null}
                        {s === 'paired' && boothProblems(b.health).map((p) => (
                          <p key={p.key} className="text-[13px] text-negative">{t(p.key, 'n' in p ? { n: p.n } : undefined)}</p>
                        ))}
                      </td>
                      <td className={cell}>
                        <div className="flex justify-end gap-2">
                          <Link href={dashboardHref(`/photobox/${b.id}`)} aria-label={t('photobox.edit')} title={t('photobox.edit')} className={btn}>
                            <Pencil className="w-4 h-4" />
                          </Link>
                          {s !== 'paired' ? (
                            <button type="button" onClick={() => void showCode(b)} aria-label={t('photobox.showCode')} title={t('photobox.showCode')} className={btn}>
                              <KeyRound className="w-4 h-4" />
                            </button>
                          ) : (
                            <button type="button" onClick={() => void unpair(b)} aria-label={t('photobox.unpair')} title={t('photobox.unpair')} className={btn}>
                              <Unlink className="w-4 h-4" />
                            </button>
                          )}
                          <button type="button" onClick={() => void remove(b)} aria-label={t('photobox.delete')} title={t('photobox.delete')} className={`${btn} text-negative`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <KioskPairingModal
        isOpen={!!codeView}
        onClose={() => {
          setCodeView(null);
          void load(ownerId);
        }}
        boothId={codeView?.booth.id}
        boothName={codeView?.booth.name}
        location={codeView?.location}
        initialCode={codeView?.code}
        onRegeneratePin={async () => (codeView ? (await regenerateCode({ ...codeView.booth })).code : undefined)}
      />
    </>
  );
}
