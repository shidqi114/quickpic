// Excel download for dashboard tables. exceljs loads only when someone clicks export.

export interface XlsxColumn {
  header: string;
  key: string;
  width?: number;
  /** Rupiah and other whole numbers get a thousands separator. */
  money?: boolean;
}

export async function downloadXlsx(filename: string, sheet: string, columns: XlsxColumn[], rows: Array<Record<string, string | number | boolean | Date | undefined>>) {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? Math.max(12, c.header.length + 4), style: c.money ? { numFmt: '#,##0' } : undefined }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  rows.forEach((r) => ws.addRow(r));
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
