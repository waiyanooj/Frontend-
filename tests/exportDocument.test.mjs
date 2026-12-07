import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createWorkbook } from '../src/lib/exportDocument.js';

test('Excel preserves numeric amounts, Unicode and literal formula-like text', async () => {
  const buffer = await createWorkbook({ title: 'Financial report', subtitle: 'December · MMK', rows: [
    { member: 'ဝေယံ', phone: '09400349148', amount: -45000, note: '=1+1' },
    { member: 'Sample', phone: '+959123456789', amount: 150000, note: null },
  ] });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet('Records');
  assert.equal(sheet.getCell('A5').value, 'ဝေယံ');
  assert.equal(sheet.getCell('B5').value, '09400349148');
  assert.equal(sheet.getCell('C5').value, -45000);
  assert.equal(sheet.getCell('D5').value, '=1+1');
  assert.equal(sheet.getCell('D5').type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('B6').value, '+959123456789');
  assert.equal(sheet.getCell('C6').value, 150000);
  assert.equal(sheet.rowCount, 6);
});
