'use strict';
// Recognise a download by its content (column headers / sheet names), whatever the file is called.
const { XLSX, readBook, baseName, known, reportRows } = require('./io');
// the titles that tell the reports apart
known([
  'Cost Estimate Number',
  'Sales Document',
  'Deduction Type',
  'This Period Deduction (ZTOTAL)',
  'SC Work Current Cost',
  'PO Service Code',
  'Order Type Description',
  'Order',
  'Activity Type',
  'Actual',
  'Document Number',
  'Val/COArea Crcy',
  'Cost Element',
  'Material',
  'Material Group',
  'Purchasing Document',
  'Purchasing Doc.',
  'Plant',
  'Plnt',
]);
const KINDS = {
  cji3: 'CJI3 – actual cost line items',
  zscprg01: 'ZSCPRG01 – subcontractor invoices',
  zscsrv1: 'ZSCSRV1 – PO services',
  zscd04: 'ZSCD04 – subcontractor deductions',
  zintc1: 'ZINTC1 – internal orders (equipment, fuel, fleet, house rent)',
  mb52: 'MB52 – stock (material groups)',
  me2n: 'ME2N – purchase orders (material groups)',
  zsdps: 'ZSDPS – selling BOQ with cost estimates (resource budget)',
  prev: 'Last report (codes)',
  team: 'Coded source file',
  ignore: 'Ignore',
};
// the project a download belongs to: the most frequent WBS project code (I-SUTH.01 → SUTH), else the most frequent Plant – '' when the file has neither
function projectOf(rows) {
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || '',
    w = new Map(),
    p = new Map();
  rows.forEach(
    (r) =>
      r &&
      r.forEach((c) => {
        const x = String(c ?? '').match(/^[A-Z]-([A-Z0-9]{2,8})[.\-]/);
        if (x) w.set(x[1].toUpperCase(), (w.get(x[1].toUpperCase()) || 0) + 1);
      })
  );
  if (w.size) return top(w);
  const h = rows.findIndex((r) => r && r.some((c) => /^(Plant|Plnt)$/.test(String(c ?? '').trim())));
  if (h >= 0) {
    const j = rows[h].findIndex((c) => /^(Plant|Plnt)$/.test(String(c ?? '').trim()));
    rows.slice(h + 1).forEach((r) => {
      const v = String((r && r[j]) ?? '')
        .trim()
        .toUpperCase();
      if (v) p.set(v, (p.get(v) || 0) + 1);
    });
  }
  return top(p);
}
function sniffInfo(src) {
  if (/\.json$/i.test(baseName(src))) return { kind: 'prev', proj: '' };
  const wb = readBook(src, { sheetRows: 400, dense: true }),
    names = wb.SheetNames;
  // last month's Cost Report: it holds the CJI3 history and the codes (src/history.js)
  if (names.includes('_CJI3') && names.includes('_Register')) {
    const p = XLSX.utils.sheet_to_json(wb.Sheets._Register, { header: 1, raw: true })[0] || [];
    return { kind: 'cji3', proj: String(p[2] || ''), summary: true };
  }
  // one of the five coding files (src/teamfiles.js) – before the old reports, which also have a Coding sheet
  if (names.includes('_tool') && names.includes('Coding') && names.includes('Data')) {
    const info = new Map(XLSX.utils.sheet_to_json(wb.Sheets._tool, { header: 1, raw: true }).map((r) => [r[0], r[1]]));
    if (info.get('kind') === 'team-file') return { kind: 'team', proj: String(info.get('project') || '') };
  }
  // the coded workbooks of the older material and subcontractor tools
  if (names.includes('_Meta') && names.includes('Coding') && names.includes('Data')) {
    const info = new Map(XLSX.utils.sheet_to_json(wb.Sheets._Meta, { header: 1, raw: true }).map((r) => [r[0], r[1]]));
    if (info.get('Tool') === 'Material Cost Report' || info.get('Tool') === 'Subcontract Cost Report')
      return { kind: 'team', proj: String(info.get('Plant') || '') };
  }
  if (names.some((n) => / Coding$/.test(n) || n === 'Coding') && (names.includes('Summary') || names.includes('Lines')))
    return { kind: 'prev', proj: '' };
  const rows = reportRows(wb),
    head = rows.slice(0, 40),
    has = (t) => head.some((x) => x && x.some((c) => String(c ?? '').trim() === t));
  let kind = 'ignore';
  if (has('Cost Estimate Number') && has('Sales Document'))
    kind = 'zsdps'; // before MB52: it has Material and Material Group too
  else if (has('Deduction Type') && has('This Period Deduction (ZTOTAL)')) kind = 'zscd04';
  else if (has('SC Work Current Cost')) kind = 'zscprg01';
  else if (has('PO Service Code')) kind = 'zscsrv1';
  else if (has('Order Type Description') && has('Order') && (has('Activity Type') || has('Actual'))) kind = 'zintc1';
  else if (has('Document Number') && (has('Val/COArea Crcy') || has('Cost Element'))) kind = 'cji3';
  else if (has('Material') && has('Material Group')) kind = has('Purchasing Document') || has('Purchasing Doc.') ? 'me2n' : 'mb52';
  return { kind, proj: kind === 'ignore' ? '' : projectOf(rows) };
}
const sniff = (src) => sniffInfo(src).kind;
module.exports = { sniff, sniffInfo, KINDS };
