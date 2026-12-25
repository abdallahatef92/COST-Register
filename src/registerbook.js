'use strict';
// The Register from the command line: the rules are in registercore.js; here are the files.
const fs = require('fs');
const ExcelJS = require('exceljs');
const core = require('./registercore');
const { r2 } = require('./util');
const { COLUMNS, CODING, GONE, registerRows, headerOf, updateRegister, text } = core;
const cents = (x) => Math.round((Number(x) || 0) * 100);
const newBook = () => core.newBook(ExcelJS);

// The whole step: last month's workbook (optional) + this month's prepared SAP data → the workbook, checked against CJI3.
async function writeRegister({ prepared, prev, out }) {
  let wb;
  if (prev) {
    wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.readFile(prev);
    } catch (e) {
      throw new Error(
        `Register: could not open ${prev} (${e.message}). A chart or picture added to the workbook can cause this – move it to another file.`
      );
    }
    const ws = wb.getWorksheet('Register');
    if (!ws) throw new Error('Register: the workbook has no "Register" sheet');
    const at = headerOf(ws),
      had = new Set();
    ws.eachRow((row) => had.add(text(row.getCell(at.Source).value)));
    // without the detail file every detail row would look gone
    if (had.has('Subcontractor service') && !prepared.prog)
      throw new Error('Register: last month had subcontractor services – add ZSCPRG01');
    if (had.has('Order breakdown') && !prepared.Z) throw new Error('Register: last month had order breakdowns – add ZINTC1');
  } else wb = newBook();
  // each CJI3 file must add up to its own SAP grand total; a line found in two files counts once
  for (const f of prepared.cji.files)
    if (typeof f.grand === 'number' && cents(f.grand) !== cents(f.sum))
      throw new Error(`Register: ${f.name} has lines of ${f.sum} but its SAP grand total is ${f.grand} – nothing written`);
  const cji = prepared.cji.lines.reduce((t, l) => t + cents(l.amt), 0) / 100,
    rows = registerRows(prepared.lines),
    res = updateRegister(wb, rows),
    diff = r2(res.covered - cji);
  if (cents(diff) !== 0) throw new Error(`Register does not tie to CJI3: difference ${diff} – nothing written`);
  fs.writeFileSync(out, await core.setFilter(await wb.xlsx.writeBuffer(), res.filter.colId, res.filter.month));
  return { ...res, rows: rows.length, diff };
}

module.exports = { COLUMNS, CODING, GONE, registerRows, newBook, updateRegister, writeRegister, text };
