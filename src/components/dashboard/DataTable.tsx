'use client';

import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { rupiah } from '@/lib/booth/pricing';
import { downloadXlsx, type SheetColumn } from '@/lib/dashboard/xlsx';
import { useDashT } from '@/lib/dashStrings';
import { useFeedback } from './Feedback';
import { ui, useMore } from './ui';

/** One column, for the table on the page and for its Excel file. */
export interface Column<T> extends SheetColumn<T> {
  /** Shown on the page instead of the plain value. */
  show?: (row: T) => React.ReactNode;
  /** A second line under the value. In the file it has a column of its own. */
  under?: (row: T) => string | undefined;
  fileOnly?: boolean;
}

export function DataTable<T>({ columns, rows, rowKey, className = '' }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; className?: string }) {
  const { locale } = useDashT();
  const { shown, more } = useMore(rows);
  const cols = columns.filter((c) => !c.fileOnly);
  const side = cols.map((c) => (rows.length && typeof c.value(rows[0]) === 'number' ? 'text-right tabular-nums' : ''));
  const text = (c: Column<T>, row: T) => {
    const v = c.value(row);
    if (v instanceof Date) return v.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return c.money ? rupiah(Number(v)) : v;
  };
  return (
    <div className={className}>
      <div className={`${ui.card} overflow-x-auto`}>
        <table className="w-full text-[15px] border-collapse">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={c.header} scope="col" className={`${ui.th} ${side[i]}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={rowKey(row)} className={ui.row}>
                {cols.map((c, i) => (
                  <td key={c.header} className={`${ui.td} align-top whitespace-nowrap ${side[i]}`}>
                    {c.show ? c.show(row) : text(c, row)}
                    {c.under?.(row) && <p className="text-[14px] text-muted">{c.under(row)}</p>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more}
    </div>
  );
}

/** Downloads every row, also the ones the page has not shown yet. */
export function ExcelButton<T>({ file, sheet, columns, rows, main = false }: { file: string; sheet: string; columns: Column<T>[]; rows: T[]; main?: boolean }) {
  const { t } = useDashT();
  const { tell } = useFeedback();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      await downloadXlsx(`quickpic-${file}`, sheet, columns, rows);
    } catch (err) {
      console.warn('Excel file failed:', err);
      tell(t('common.loadFailed'), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={() => void download()} disabled={busy || rows.length === 0} className={main ? ui.primary : ui.second}>
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
      {main ? t('fin.download') : 'Excel'}
    </button>
  );
}
