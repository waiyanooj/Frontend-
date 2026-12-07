export function exportColumns(rows) {
  return [...new Set(rows.flatMap(Object.keys))];
}

export function columnLabel(key) {
  return key.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

export async function createWorkbook({ title, rows, subtitle = '' }) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IronPulse';
  const sheet = workbook.addWorksheet('Records');
  const keys = exportColumns(rows);
  sheet.addRow([title]);
  sheet.addRow([subtitle || 'IronPulse export']);
  sheet.addRow([]);
  const header = sheet.addRow(keys.map(columnLabel));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBD263D' } };
  for (const row of rows) {
    sheet.addRow(keys.map(key => {
      const value = row[key];
      // Strings remain literal cells, including values starting with =, + or @.
      return value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : value;
    }));
  }
  sheet.getRow(1).font = { bold: true, size: 18 };
  keys.forEach((key, index) => {
    sheet.getColumn(index + 1).width = Math.min(42, Math.max(16, columnLabel(key).length + 3));
    if (['amount', 'price', 'final_price', 'base_price', 'discount_amount'].includes(key)) {
      for (let i = 5; i <= sheet.rowCount; i++) sheet.getCell(i, index + 1).numFmt = '#,##0;[Red]-#,##0';
    }
  });
  sheet.views = [{ state: 'frozen', ySplit: 4 }];
  if (keys.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: keys.length } };
  return workbook.xlsx.writeBuffer();
}

export async function exportExcel(options) {
  const buffer = await createWorkbook(options);
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = options.name + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPdf({ title, rows, subtitle = '', name }) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Allow pop-ups for this site, then try PDF again.');
  const doc = printWindow.document;
  doc.title = name;
  const style = doc.createElement('style');
  style.textContent = `@page{size:A4 landscape;margin:12mm}body{font:11px 'Myanmar Text','Segoe UI',sans-serif;color:#20242e;margin:24px}h1{font-size:24px;margin-bottom:8px}p{color:#555}table{border-collapse:collapse;width:100%;table-layout:fixed;margin:20px 0}th,td{padding:8px;border:1px solid #ddd;text-align:left;overflow-wrap:anywhere;white-space:pre-wrap;vertical-align:top}th{background:#f5e9ec}thead{display:table-header-group}tr{break-inside:avoid}section+section{break-before:page}button{padding:12px 20px;cursor:pointer} @media print{body{margin:0}button,.instructions{display:none}}`;
  doc.head.append(style);
  const add = (parent, tag, text) => { const element = doc.createElement(tag); element.textContent = text; parent.append(element); return element; };
  const button = add(doc.body, 'button', 'Print / Save as PDF');
  button.onclick = () => printWindow.print();
  add(doc.body, 'p', 'Choose “Save as PDF” as the destination in the print dialog.').className = 'instructions';
  const keys = exportColumns(rows);
  for (let offset = 0; offset < keys.length; offset += 6) {
    const columns = keys.slice(offset, offset + 6);
    // Repeat record identity when a wide export is split into column groups.
    if (offset > 0 && columns[0] !== keys[0]) columns.unshift(keys[0]);
    const section = add(doc.body, 'section', '');
    add(section, 'h1', title);
    add(section, 'p', `${subtitle ? subtitle + ' · ' : ''}${rows.length} records${keys.length > 6 ? ` · Column group ${Math.floor(offset / 6) + 1}` : ''}`);
    const table = add(section, 'table', '');
    const header = add(add(table, 'thead', ''), 'tr', '');
    columns.forEach(key => add(header, 'th', columnLabel(key)));
    const body = add(table, 'tbody', '');
    rows.forEach(row => { const tr = add(body, 'tr', ''); columns.forEach(key => add(tr, 'td', row[key] == null ? '' : String(row[key]))); });
  }
  doc.fonts.ready.then(() => { if (!printWindow.closed) { printWindow.focus(); printWindow.print(); } });
}
