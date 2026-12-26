'use strict';
// The history carried in the Cost Report (owner, 26 Dec 2026): every CJI3 line and every code, on two hidden sheets.
// Next month the report is added with the new CJI3 only – no data file. Nothing typed on the visible sheets is read back.
const { XLSX, readBook } = require('./io');

const CJI = '_CJI3',
  REG = '_Register',
  NUMS = new Set(['amt', 'qty']);

function addHistory(wb, lines, codes) {
  const keys = Object.keys(lines[0] || {}),
    h = wb.addWorksheet(CJI, { state: 'veryHidden' });
  h.addRow(keys);
  for (const l of lines) h.addRow(keys.map((k) => l[k]));
  const r = wb.addWorksheet(REG, { state: 'veryHidden' }),
    s = JSON.stringify({ ...codes, log: (codes.log || []).slice(-500) });
  r.addRow(['register', 1, codes.project || '', codes.cut || '']);
  for (let i = 0; i < s.length; i += 30000) r.addRow([s.slice(i, i + 30000)]);
}
const rowsOf = (wb, n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
// the CJI3 lines of a Cost Report, as readCji3 reads them from SAP; null when the file is not one
function historyLines(wb) {
  if (!wb.Sheets[CJI]) return null;
  const [keys, ...rows] = rowsOf(wb, CJI);
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, NUMS.has(k) ? +r[i] || 0 : String(r[i] ?? '')])));
}
// the codes of a Cost Report (the app's codes file); null when the file is not one
function historyCodes(src) {
  const wb = readBook(src, { sheets: [REG] });
  if (!wb.Sheets[REG]) return null;
  const rows = rowsOf(wb, REG);
  return JSON.parse(
    rows
      .slice(1)
      .map((r) => r[0])
      .join('')
  );
}
// last month's Cost Report and coded files together (owner, 26 Dec 2026): a team file is the newer, so its code wins – except
// an empty cell, a code typed by hand in the Tool, or a cell still as the file was sent (the team did not touch it)
function teamOver(base, team, first) {
  const sent = { items: {}, lines: {} };
  for (const s of Object.values((base.tfiles && base.tfiles.sent) || {})) {
    Object.assign(sent.items, s.items);
    Object.assign(sent.lines, s.lines);
  }
  const FIELDS = ['pkg', 'mnl', 'ce', 'div'];
  for (const [b, m] of team.coding) {
    const x = base.coding.get(b) || base.coding.set(b, new Map()).get(b);
    for (const [k, c] of m) {
      if ((base.cby || {})[b + '|' + k]) continue;
      const y = x.get(k) || x.set(k, { pkg: '', mnl: '', ce: '', inc: '' }).get(k),
        was = sent.items[b + '¦' + k];
      FIELDS.forEach((f, j) => {
        if (c[f] && !(was && was[j] === c[f])) y[f] = c[f];
      });
    }
  }
  const lines = base.over.get(first);
  for (const [id, c] of team.over.get(first)) {
    const y = { ...lines.get(id) },
      was = sent.lines[id] || {};
    for (const f of FIELDS) if (c[f] && was[f] !== c[f]) y[f] = c[f];
    lines.set(id, y);
  }
  base.indgl = team.indgl || base.indgl;
  base.names = { pkg: { ...base.names.pkg, ...team.names.pkg }, ce: { ...base.names.ce, ...team.names.ce } };
  base.typed = lines.size;
  return base;
}
module.exports = { CJI, REG, addHistory, historyLines, historyCodes, teamOver };
