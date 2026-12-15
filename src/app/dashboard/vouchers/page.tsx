'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Trash2, Layers, Search } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { rupiah } from '@/lib/booth/pricing';
import { makeCodes, normalizeCode, sameLocation, todayKey, voucherStatus, type OwnerVoucher, type VoucherStatus, type VoucherType } from '@/lib/booth/vouchers';
import { getUserOutlets, type Outlet } from '@/lib/firebase';
import { listFrames } from '@/lib/booth/frameRepo';
import { mergeFrames } from '@/lib/booth/customFrames';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { downloadXlsx } from '@/lib/dashboard/xlsx';
import { deleteVoucher, listVouchers, saveVoucher } from '@/lib/booth/voucherRepo';
import { listBooths } from '@/lib/booth/repo';
import { boothLocations } from '@/lib/booth/templates';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const ghost = 'h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface';
const label = 'grid gap-1 text-[14px] text-muted';

function nextYearEnd() {
  return `${new Date().getFullYear()}-12-31`;
}

export default function VouchersPage() {
  const { t } = useDashT();
  const [ownerId, setOwnerId] = useState('');
  const [vouchers, setVouchers] = useState<OwnerVoucher[]>([]);
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState('');
  const [type, setType] = useState<VoucherType>('percentage');
  const [value, setValue] = useState(20);
  const [until, setUntil] = useState(nextYearEnd);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<VoucherStatus>('active');
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState('');
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [frames, setFrames] = useState<Array<{ id: string; name: string }>>(FRAME_TEMPLATES);
  const [from, setFrom] = useState('');
  const [maxUses, setMaxUses] = useState(0);
  const [frameId, setFrameId] = useState('');
  const [location, setLocation] = useState('');
  const [bulk, setBulk] = useState<{ prefix: string; n: number } | null>(null);

  const load = useCallback(async (owner: string) => {
    setVouchers(await listVouchers(owner));
    setOutlets(await getUserOutlets(owner));
    setLocations(boothLocations(await listBooths(owner).catch(() => [])));
    setFrames(mergeFrames(FRAME_TEMPLATES, await listFrames(owner).catch(() => [])));
  }, []);

  useEffect(() => {
    const id = currentOwnerId();
    setOwnerId(id);
    void load(id);
  }, [load]);

  const describe = (v: Pick<OwnerVoucher, 'type' | 'value'>) =>
    v.type === 'free' ? t('voucher.free') : v.type === 'percentage' ? `${v.value}%` : rupiah(v.value);

  const build = (clean: string): OwnerVoucher => {
    const v: OwnerVoucher = {
      ownerId,
      code: clean,
      type,
      value: type === 'free' ? 100 : value,
      description: note.trim(),
      validUntil: until,
      isActive: true,
      usageCount: 0,
      ...(from ? { validFrom: from } : {}),
      ...(maxUses > 0 ? { maxUses } : {}),
      ...(frameId ? { frameId } : {}),
      ...(location ? { location } : {}),
    };
    v.description ||= describe(v);
    return v;
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bulk) {
      const codes = makeCodes(bulk.prefix, bulk.n, vouchers.map((v) => v.code));
      await Promise.all(codes.map((c) => saveVoucher(build(c))));
      setBulk(null);
      setCreating(false);
      await load(ownerId);
      return;
    }
    const clean = normalizeCode(code);
    if (!clean) return;
    if (vouchers.some((v) => v.code === clean)) {
      setError(t('voucher.taken', { code: clean }));
      return;
    }
    await saveVoucher(build(clean));
    setCreating(false);
    setCode('');
    setNote('');
    setError('');
    await load(ownerId);
  };

  /** Typed location, or the outlet name on vouchers made before locations were typed. */
  const placeOf = (v: OwnerVoucher) => v.location ?? outlets.find((o) => o.id === v.outletId)?.name ?? '';
  const today = todayKey();
  const STATUS: VoucherStatus[] = ['active', 'used', 'scheduled', 'expired', 'off'];
  const inScope = vouchers.filter(
    (v) => (!place || sameLocation(placeOf(v), place)) && (!query.trim() || v.code.includes(normalizeCode(query)) || v.description.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const count = (k: VoucherStatus) => inScope.filter((v) => voucherStatus(v, today) === k).length;
  const shown = inScope.filter((v) => voucherStatus(v, today) === tab);
  const frameName = (id?: string) => frames.find((f) => f.id === id)?.name ?? '';

  const exportXlsx = () =>
    downloadXlsx(
      'vouchers',
      'Vouchers',
      [
        { header: 'Code', key: 'code', width: 22 },
        { header: 'Type', key: 'type' },
        { header: 'Value', key: 'value', money: true },
        { header: 'Status', key: 'status' },
        { header: 'Used', key: 'used' },
        { header: 'Max uses', key: 'max' },
        { header: 'From', key: 'from' },
        { header: 'Until', key: 'until' },
        { header: 'Frame', key: 'frame', width: 20 },
        { header: 'Location', key: 'outlet', width: 20 },
      ],
      inScope.map((v) => ({
        code: v.code,
        type: v.type,
        value: v.value,
        status: voucherStatus(v, today),
        used: v.usageCount,
        max: v.maxUses ?? 0,
        from: v.validFrom ?? '',
        until: v.validUntil,
        frame: frameName(v.frameId),
        outlet: placeOf(v),
      }))
    );

  return (
    <>
      <PageHeader title={t('nav.vouchers')}>
        {!creating && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void exportXlsx()} className={`${ghost} h-11 inline-flex items-center gap-2`}>
              <Download className="w-4 h-4" /> Excel
            </button>
            <button type="button" onClick={() => { setBulk({ prefix: '', n: 20 }); setCreating(true); }} className={`${ghost} h-11 inline-flex items-center gap-2`}>
              <Layers className="w-4 h-4" /> {t('voucher.bulk')}
            </button>
            <button type="button" onClick={() => { setBulk(null); setCreating(true); }} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> {t('voucher.add')}
            </button>
          </div>
        )}
      </PageHeader>

      {creating && (
        <form onSubmit={create} className="py-6 grid gap-4 border-b border-paper-line">
          <div className="flex flex-wrap items-end gap-4">
            {bulk ? (
              <>
                <label className={label}>
                  {t('voucher.prefix')}
                  <input autoFocus value={bulk.prefix} onChange={(e) => setBulk({ ...bulk, prefix: e.target.value.toUpperCase() })} className={`${input} w-36 tabular-nums`} />
                </label>
                <label className={label}>
                  {t('voucher.howMany')}
                  <input type="number" min={1} max={500} value={bulk.n} onChange={(e) => setBulk({ ...bulk, n: Math.max(1, Math.min(500, parseInt(e.target.value) || 1)) })} className={`${input} w-28 tabular-nums`} />
                </label>
              </>
            ) : (
              <label className={label}>
                {t('voucher.code')}
                <input autoFocus required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={`${input} w-44 tabular-nums`} />
              </label>
            )}
            <label className={label}>
              {t('voucher.type')}
              <select value={type} onChange={(e) => setType(e.target.value as VoucherType)} className={input}>
                <option value="percentage">{t('voucher.pct')}</option>
                <option value="fixed">{t('voucher.fixed')}</option>
                <option value="free">{t('voucher.free')}</option>
              </select>
            </label>
            {type !== 'free' && (
              <label className={label}>
                {t('voucher.value')}
                <input
                  type="number"
                  min={1}
                  max={type === 'percentage' ? 100 : undefined}
                  value={value}
                  onChange={(e) => setValue(Math.max(0, parseInt(e.target.value) || 0))}
                  className={`${input} w-32 tabular-nums`}
                />
              </label>
            )}
            <label className={label}>
              {t('voucher.until')}
              <input type="date" required value={until} onChange={(e) => setUntil(e.target.value)} className={input} />
            </label>
            <label className={label}>
              {t('voucher.from')}
              <input type="date" value={from} max={until} onChange={(e) => setFrom(e.target.value)} className={input} />
            </label>
            <label className={label}>
              {t('voucher.maxUses')}
              <input type="number" min={0} value={maxUses} onChange={(e) => setMaxUses(Math.max(0, parseInt(e.target.value) || 0))} className={`${input} w-28 tabular-nums`} />
            </label>
            <label className={label}>
              {t('voucher.frame')}
              <select value={frameId} onChange={(e) => setFrameId(e.target.value)} className={input}>
                <option value="">{t('voucher.anyFrame')}</option>
                {frames.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t('photobox.location')}
              <select value={location} onChange={(e) => setLocation(e.target.value)} className={input}>
                <option value="">{t('voucher.allPlaces')}</option>
                {locations.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
            <label className={`${label} flex-1 min-w-[220px]`}>
              {t('voucher.note')}
              <input value={note} onChange={(e) => setNote(e.target.value)} className={input} />
            </label>
          </div>
          {error && <p role="alert" className="text-[15px] text-negative">{error}</p>}
          <div className="flex gap-3">
            <button type="submit" className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer">
              {t('common.save')}
            </button>
            <button type="button" onClick={() => { setCreating(false); setError(''); }} className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {!creating && (
        <div className="flex flex-wrap items-center gap-2 py-5">
          {STATUS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`h-10 px-4 rounded text-[15px] cursor-pointer ${tab === k ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}
            >
              {t(`voucher.s.${k}`)} <span className="tabular-nums opacity-70">{count(k)}</span>
            </button>
          ))}
          <label className="relative ml-auto">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('photobox.search')} className={`${input} pl-9 w-48`} />
          </label>
          {locations.length > 1 && (
            <select value={place} onChange={(e) => setPlace(e.target.value)} aria-label={t('photobox.location')} className={input}>
              <option value="">{t('voucher.allPlaces')}</option>
              {locations.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="py-6 text-[16px] text-muted">{t('voucher.none')}</p>
      ) : (
        <ul className="divide-y divide-paper-line">
          {shown.map((v) => {
            const st = voucherStatus(v, today);
            const expired = st !== 'active';
            const state = t(`voucher.s.${st}`);
            return (
              <li key={v.code} className="py-4 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[200px]">
                  <p className="text-[17px] font-medium tabular-nums">
                    {v.code}
                    <span className={`ml-3 text-[14px] font-normal ${v.isActive && !expired ? 'text-positive' : 'text-muted'}`}>{state}</span>
                  </p>
                  <p className="text-[15px] text-muted mt-1">{[v.description || describe(v), frameName(v.frameId), placeOf(v)].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="text-right text-[15px] tabular-nums">
                  <p>{v.maxUses ? `${v.usageCount}/${v.maxUses}` : t('voucher.used', { n: v.usageCount })}</p>
                  <p className="text-[14px] text-muted">{v.validUntil}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await saveVoucher({ ...v, isActive: !v.isActive });
                    await load(ownerId);
                  }}
                  className={ghost}
                >
                  {v.isActive ? t('voucher.turnOff') : t('voucher.turnOn')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(t('voucher.confirmDelete', { code: v.code }))) return;
                    await deleteVoucher(ownerId, v.code);
                    await load(ownerId);
                  }}
                  aria-label={t('voucher.confirmDelete', { code: v.code }).replace('?', '')}
                  title={t('filter.delete')}
                  className="w-10 h-10 rounded flex items-center justify-center text-muted hover:text-negative hover:bg-paper-surface cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
