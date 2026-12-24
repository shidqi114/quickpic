'use client';

import React, { useCallback, useState } from 'react';
import { Layers, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useDash } from '@/components/dashboard/DashContext';
import { ExcelButton, type Column } from '@/components/dashboard/DataTable';
import { Field, NumberField, SelectField } from '@/components/dashboard/fields';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Dialog, Ready, ui, useMore } from '@/components/dashboard/ui';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { rupiah } from '@/lib/booth/pricing';
import { boothLocations } from '@/lib/booth/templates';
import { createVoucher, deleteVoucher, listVouchers, saveVoucher } from '@/lib/booth/voucherRepo';
import { makeCodes, normalizeCode, sameLocation, voucherStatus, type OwnerVoucher, type VoucherStatus, type VoucherType } from '@/lib/booth/vouchers';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { listBooths, outletNames } from '@/lib/dashboard/boothRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT, type Translate } from '@/lib/dashStrings';
import { addDays, dayKey } from '@/lib/day';

const STATUSES: VoucherStatus[] = ['active', 'used', 'scheduled', 'expired', 'off'];
const TYPE_LABEL = { percentage: 'voucher.pct', fixed: 'voucher.fixed', free: 'voucher.free' } as const;
/** What the form starts with for each type. */
const START_VALUE: Record<VoucherType, number> = { percentage: 20, fixed: 10_000, free: 100 };
const MAX_MANY = 500;

const discountText = (v: Pick<OwnerVoucher, 'type' | 'value'>, t: Translate) => (v.type === 'free' ? t('voucher.free') : v.type === 'percentage' ? `${v.value}%` : rupiah(v.value));

export default function VouchersPage() {
  const { t, locale } = useDashT();
  const { ownerId } = useDash();
  const { ask, act } = useFeedback();
  const [tab, setTab] = useState<VoucherStatus>('active');
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState('');
  const [form, setForm] = useState<OwnerVoucher | 'one' | 'many' | null>(null);

  const data = useLoad(
    useCallback(async () => {
      const [vouchers, booths, frames] = await Promise.all([listVouchers(ownerId), listBooths(ownerId), listFrames(ownerId)]);
      const outlets = vouchers.some((v) => v.outletId) ? await outletNames(ownerId) : new Map<string, string>();
      return { vouchers, outlets, places: boothLocations(booths), frames: mergeFrames(FRAME_TEMPLATES, frames) };
    }, [ownerId])
  );
  const all = data.data?.vouchers ?? [];
  const places = data.data?.places ?? [];
  const frames = data.data?.frames ?? [];

  const today = dayKey();
  const frameName = (v: OwnerVoucher) => frames.find((f) => f.id === v.frameId)?.name ?? '';
  /** The typed location, or the outlet's name on older vouchers. */
  const placeOf = (v: OwnerVoucher) => v.location ?? data.data?.outlets.get(v.outletId ?? '') ?? '';
  const words = query.trim().toLowerCase();
  const found = all.filter((v) => (!place || sameLocation(placeOf(v), place)) && (!words || v.code.includes(normalizeCode(query)) || v.description.toLowerCase().includes(words)));
  const byStatus = (k: VoucherStatus) => found.filter((v) => voucherStatus(v, today) === k);
  const { shown, more } = useMore(byStatus(tab));

  const show = (changed: OwnerVoucher[]) =>
    data.change((d) => ({ ...d, vouchers: [...d.vouchers.filter((v) => !changed.some((c) => c.code === v.code)), ...changed].sort((a, b) => a.code.localeCompare(b.code)) }));

  const save = async (list: OwnerVoucher[], isNew: boolean) => {
    const ok = await act(async () => {
      await Promise.all(list.map(isNew ? createVoucher : saveVoucher));
      show(list);
    });
    // Some of many may have been saved.
    if (!ok && list.length > 1) data.reload();
    return ok;
  };

  const remove = async (v: OwnerVoucher) => {
    if (!(await ask({ text: t('voucher.confirmDelete', { code: v.code }), action: t('common.delete') }))) return;
    await act(async () => {
      await deleteVoucher(ownerId, v.code);
      data.change((d) => ({ ...d, vouchers: d.vouchers.filter((x) => x.code !== v.code) }));
    });
  };

  const columns: Column<OwnerVoucher>[] = [
    { header: t('voucher.code'), value: (v) => v.code, width: 22 },
    { header: t('voucher.type'), value: (v) => t(TYPE_LABEL[v.type]), width: 18 },
    { header: t('voucher.value'), value: (v) => (v.type === 'free' ? '' : v.value) },
    { header: t('photobox.colStatus'), value: (v) => t(`voucher.s.${voucherStatus(v, today)}`) },
    { header: t('voucher.uses'), value: (v) => v.usageCount },
    { header: t('voucher.maxUses'), value: (v) => v.maxUses ?? 0 },
    { header: t('voucher.from'), value: (v) => v.validFrom ?? '' },
    { header: t('voucher.until'), value: (v) => v.validUntil },
    { header: t('voucher.frame'), value: frameName, width: 20 },
    { header: t('photobox.location'), value: placeOf, width: 20 },
    { header: t('voucher.note'), value: (v) => v.description, width: 28 },
  ];

  return (
    <>
      <PageHeader title={t('nav.vouchers')}>
        <div className="flex flex-wrap items-center gap-2">
          <ExcelButton file="vouchers" sheet={t('nav.vouchers')} columns={columns} rows={found} />
          <button type="button" disabled={!data.data} onClick={() => setForm('many')} className={ui.ghost}>
            <Layers className="w-4 h-4" /> {t('voucher.bulk')}
          </button>
          <button type="button" disabled={!data.data} onClick={() => setForm('one')} className={ui.primary}>
            <Plus className="w-4 h-4" /> {t('voucher.add')}
          </button>
        </div>
      </PageHeader>

      <Ready of={data}>
        {() => (
          <>
            <div className="flex flex-wrap items-center gap-2 py-5">
              {STATUSES.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={tab === k}
                  onClick={() => setTab(k)}
                  className={`h-10 px-4 rounded text-[15px] cursor-pointer ${tab === k ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}
                >
                  {t(`voucher.s.${k}`)} <span className="tabular-nums opacity-70">{byStatus(k).length}</span>
                </button>
              ))}
              <label className="relative md:ml-auto">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('photobox.search')} aria-label={t('photobox.search')} className={`${ui.tool} pl-9 w-48`} />
              </label>
              {places.length > 1 && (
                <select value={place} onChange={(e) => setPlace(e.target.value)} aria-label={t('photobox.location')} className={ui.tool}>
                  <option value="">{t('voucher.allPlaces')}</option>
                  {places.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {shown.length === 0 ? (
              <p className={ui.note}>{t(all.length ? 'common.noMatch' : 'voucher.none')}</p>
            ) : (
              <ul className="border-y border-paper-line divide-y divide-paper-line">
                {shown.map((v) => (
                  <li key={v.code} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-[16px] font-medium break-all">{v.code}</p>
                      <p className="text-[15px] text-muted">{[...new Set([discountText(v, t), v.description, frameName(v), placeOf(v)])].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="text-[15px] tabular-nums md:text-right">
                      <p>{v.maxUses ? `${v.usageCount}/${v.maxUses}` : t('voucher.used', { n: v.usageCount })}</p>
                      {v.validUntil && <p className="text-[14px] text-muted">{new Date(`${v.validUntil}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void save([{ ...v, isActive: !v.isActive }], false)} className={ui.ghost}>
                        {t(v.isActive ? 'voucher.turnOff' : 'voucher.turnOn')}
                      </button>
                      <button type="button" onClick={() => setForm(v)} aria-label={`${t('common.edit')} ${v.code}`} title={t('common.edit')} className={ui.icon}>
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => void remove(v)} aria-label={`${t('common.delete')} ${v.code}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {more}
          </>
        )}
      </Ready>

      {form && (
        <VoucherForm
          edit={typeof form === 'object' ? form : undefined}
          many={form === 'many'}
          taken={all.map((v) => v.code)}
          frames={frames}
          places={places}
          oldPlace={typeof form === 'object' && form.outletId ? placeOf(form) : ''}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}

function VoucherForm({ edit, many, taken, frames, places, oldPlace, onSave, onClose }: {
  /** The voucher to change. Without one, new vouchers are made. */
  edit?: OwnerVoucher;
  many: boolean;
  /** Codes that already exist. */
  taken: string[];
  frames: Array<{ id: string; name: string }>;
  places: string[];
  /** The outlet an older voucher is tied to. */
  oldPlace: string;
  onSave: (vouchers: OwnerVoucher[], isNew: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const [code, setCode] = useState('');
  const [prefix, setPrefix] = useState('');
  const [count, setCount] = useState(20);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<OwnerVoucher>(
    () =>
      // A text that only repeats the discount is written again on saving.
      (edit && { ...edit, description: edit.description === discountText(edit, t) ? '' : edit.description }) ?? {
        ownerId,
        code: '',
        type: 'percentage',
        value: START_VALUE.percentage,
        description: '',
        validUntil: addDays(dayKey(), 90),
        isActive: true,
        usageCount: 0,
      }
  );
  const set = (change: Partial<OwnerVoucher>) => setDraft((d) => ({ ...d, ...change }));

  const clean = normalizeCode(code);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const voucher = { ...draft, description: draft.description.trim() || discountText(draft, t) };
    const codes = edit ? [edit.code] : many ? makeCodes(prefix, count, taken) : [clean];
    if (await onSave(codes.map((c) => ({ ...voucher, code: c })), !edit)) onClose();
    else setSaving(false);
  };

  const KEEP = 'outlet:';
  const listed = draft.location && !places.some((l) => sameLocation(l, draft.location!)) ? [draft.location, ...places] : places;

  return (
    <Dialog shape="wide" title={edit ? `${t('voucher.editTitle')} ${edit.code}` : t(many ? 'voucher.bulk' : 'voucher.add')} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="grid gap-5">
        <div className={ui.fields}>
          {many ? (
            <>
              <Field autoFocus label={t('voucher.prefix')} maxLength={12} value={prefix} onChange={(v) => setPrefix(v.toUpperCase())} />
              <NumberField label={t('voucher.howMany')} value={count} min={1} max={MAX_MANY} onChange={setCount} />
            </>
          ) : (
            !edit && (
              <Field
                autoFocus
                required
                pattern=".*\S.*"
                maxLength={30}
                label={t('voucher.code')}
                value={code}
                problem={taken.includes(clean) && t('voucher.taken', { code: clean })}
                onChange={(v) => setCode(v.toUpperCase())}
              />
            )
          )}
          <SelectField label={t('voucher.type')} value={draft.type} onChange={(type) => set({ type, value: START_VALUE[type] })}>
            {(Object.keys(TYPE_LABEL) as VoucherType[]).map((k) => (
              <option key={k} value={k}>
                {t(TYPE_LABEL[k])}
              </option>
            ))}
          </SelectField>
          {draft.type !== 'free' && (
            <NumberField label={`${t('voucher.value')} (${draft.type === 'percentage' ? '%' : 'Rp'})`} value={draft.value} min={1} max={draft.type === 'percentage' ? 100 : 10_000_000} onChange={(value) => set({ value })} />
          )}
          <Field type="date" label={t('voucher.from')} value={draft.validFrom ?? ''} onChange={(v) => set({ validFrom: v || undefined })} />
          <Field
            type="date"
            required
            label={t('voucher.until')}
            value={draft.validUntil}
            problem={!!draft.validFrom && !!draft.validUntil && draft.validUntil < draft.validFrom && t('voucher.dates')}
            onChange={(validUntil) => set({ validUntil })}
          />
          <NumberField label={t('voucher.maxUses')} value={draft.maxUses ?? 0} min={0} max={1_000_000} onChange={(maxUses) => set({ maxUses })} />
          <SelectField label={t('voucher.frame')} value={frames.some((f) => f.id === draft.frameId) ? draft.frameId! : ''} onChange={(v) => set({ frameId: v || undefined })}>
            <option value="">{t('voucher.anyFrame')}</option>
            {frames.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('photobox.location')}
            value={draft.location ?? (draft.outletId ? KEEP : '')}
            onChange={(v) => set(v === KEEP ? { location: undefined, outletId: edit?.outletId } : { location: v || undefined, outletId: undefined })}
          >
            <option value="">{t('voucher.allPlaces')}</option>
            {oldPlace && <option value={KEEP}>{oldPlace}</option>}
            {listed.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </SelectField>
          <Field label={t('voucher.note')} maxLength={80} value={draft.description} placeholder={discountText(draft, t)} onChange={(description) => set({ description })} className="col-span-full" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={`${ui.ghost} h-11 px-5 text-[16px]`}>
            {t('common.cancel')}
          </button>
          <button type="submit" disabled={saving} className={ui.primary}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
