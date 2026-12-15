'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { rupiah } from '@/lib/booth/pricing';
import { normalizeCode, todayKey, type OwnerVoucher, type VoucherType } from '@/lib/booth/vouchers';
import { deleteVoucher, listVouchers, saveVoucher } from '@/lib/booth/voucherRepo';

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

  const load = useCallback(async (owner: string) => setVouchers(await listVouchers(owner)), []);

  useEffect(() => {
    const id = currentOwnerId();
    setOwnerId(id);
    void load(id);
  }, [load]);

  const describe = (v: Pick<OwnerVoucher, 'type' | 'value'>) =>
    v.type === 'free' ? t('voucher.free') : v.type === 'percentage' ? `${v.value}%` : rupiah(v.value);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeCode(code);
    if (!clean) return;
    if (vouchers.some((v) => v.code === clean)) {
      setError(t('voucher.taken', { code: clean }));
      return;
    }
    const v: OwnerVoucher = {
      ownerId,
      code: clean,
      type,
      value: type === 'free' ? 100 : value,
      description: note.trim(),
      validUntil: until,
      isActive: true,
      usageCount: 0,
    };
    v.description ||= describe(v);
    await saveVoucher(v);
    setCreating(false);
    setCode('');
    setNote('');
    setError('');
    await load(ownerId);
  };

  const today = todayKey();

  return (
    <>
      <PageHeader title={t('nav.vouchers')}>
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2">
            <Plus className="w-4 h-4" /> {t('voucher.add')}
          </button>
        )}
      </PageHeader>

      {creating && (
        <form onSubmit={create} className="py-6 grid gap-4 border-b border-paper-line">
          <div className="flex flex-wrap items-end gap-4">
            <label className={label}>
              {t('voucher.code')}
              <input autoFocus required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={`${input} w-44 tabular-nums`} />
            </label>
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

      {vouchers.length === 0 ? (
        <p className="py-6 text-[16px] text-muted">{t('voucher.none')}</p>
      ) : (
        <ul className="divide-y divide-paper-line">
          {vouchers.map((v) => {
            const expired = Boolean(v.validUntil) && v.validUntil < today;
            const state = expired ? t('voucher.expired') : v.isActive ? t('voucher.on') : t('voucher.off');
            return (
              <li key={v.code} className="py-4 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[200px]">
                  <p className="text-[17px] font-medium tabular-nums">
                    {v.code}
                    <span className={`ml-3 text-[14px] font-normal ${v.isActive && !expired ? 'text-positive' : 'text-muted'}`}>{state}</span>
                  </p>
                  <p className="text-[15px] text-muted mt-1">{v.description || describe(v)}</p>
                </div>
                <div className="text-right text-[15px] tabular-nums">
                  <p>{t('voucher.used', { n: v.usageCount })}</p>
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
