// Excel files of the dashboard's tables. exceljs loads only when someone downloads one.
import { saveBlob } from '@/lib/download';

export interface SheetColumn<T> {
  header: string;
  value: (row: T) => string | number | Date;
  /** Rupiah. */
  money?: boolean;
  /** Column width in the file, in characters. */
  width?: number;
}

/** Excel has no time zones and exceljs writes UTC, so the clock on the wall goes in as if it were UTC. */
const wallClock = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000);

export async function downloadXlsx<T>(file: string, sheet: string, columns: SheetColumn<T>[], rows: T[]) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  const page = book.addWorksheet(sheet.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  page.addRow(columns.map((c) => c.header)).font = { bold: true };
  for (const row of rows) {
    page.addRow(
      columns.map((c) => {
        const v = c.value(row);
        return v instanceof Date ? wallClock(v) : v;
      })
    );
  }
  columns.forEach((c, i) => {
    const column = page.getColumn(i + 1);
    const date = rows.length > 0 && c.value(rows[0]) instanceof Date;
    column.width = c.width ?? Math.max(date ? 18 : 12, c.header.length + 4);
    if (c.money) column.numFmt = '#,##0';
    else if (date) column.numFmt = 'dd/mm/yyyy hh:mm';
  });
  saveBlob(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${file}.xlsx`);
}
