'use client';

import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { rupiah } from '@/lib/booth/pricing';
import { MAX_PRICE } from '@/lib/booth/settings';
import type { Transaction } from '@/lib/booth/transaction';
import { saveCorrection } from '@/lib/dashboard/records';
import { useDashT } from '@/lib/dashStrings';
import { useDash } from './DashContext';
import { useFeedback } from './Feedback';
import { keepSale } from './Finance';
import { ui } from './ui';

const button = `${ui.icon} w-9 h-9`;

/** What a sale brought in. The Owner and admins can put a price right that a User typed. */
export function SaleAmount<T extends Transaction & { id: string }>({ sale, onSaved }: { sale: T; onSaved: (sale: T) => void }) {
  const { t, locale } = useDashT();
  const { user, manages } = useDash();
  const { act } = useFeedback();
  const [typed, setTyped] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const { corrected } = sale;

  if (typed !== null) {
    const save = async (e: React.FormEvent) => {
      e.preventDefault();
      setSaving(true);
      const put = async () => {
        const saved = await saveCorrection(sale, typed, user.email);
        keepSale(saved);
        onSaved(saved);
      };
      if (typed === sale.amount || (await act(put, t('common.saved')))) setTyped(null);
      setSaving(false);
    };
    return (
      <form
        onSubmit={(e) => void save(e)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          // The panel around the list stays open.
          e.preventDefault();
          setTyped(null);
        }}
        className="flex justify-end gap-2"
      >
        <input
          autoFocus
          type="number"
          inputMode="numeric"
          required
          min={0}
          max={MAX_PRICE}
          aria-label={t('fin.correct')}
          value={Number.isNaN(typed) ? '' : typed}
          onChange={(e) => setTyped(e.target.valueAsNumber)}
          className="h-9 w-32 px-2.5 rounded-lg border border-paper-control text-right tabular-nums outline-accent"
        />
        <button type="submit" disabled={saving} aria-label={t('common.save')} title={t('common.save')} className={button}>
          <Check className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setTyped(null)} aria-label={t('common.cancel')} title={t('common.cancel')} className={button}>
          <X className="w-4 h-4" />
        </button>
      </form>
    );
  }

  return (
    <>
      <span className="inline-flex items-center justify-end gap-2">
        {manages && sale.method === 'cash' && (
          <button type="button" onClick={() => setTyped(sale.amount)} aria-label={t('fin.correct')} title={t('fin.correct')} className={`${button} -my-2 border-transparent text-muted hover:text-ink`}>
            <Pencil className="w-4 h-4" />
          </button>
        )}
        {rupiah(sale.amount)}
      </span>
      {corrected && (
        <s
          title={`${corrected.by}, ${new Date(corrected.at).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
          className="block text-[14px] text-muted"
        >
          {rupiah(corrected.from)}
        </s>
      )}
    </>
  );
}
