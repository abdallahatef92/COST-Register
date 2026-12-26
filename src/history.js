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
  h.addRow(['history', 2]);
  addText(h, JSON.stringify([keys, ...keys.map((k) => lines.map((l) => l[k]))])); // column by column: it packs far smaller
  const r = wb.addWorksheet(REG, { state: 'veryHidden' });
  r.addRow(['register', 1, codes.project || '', codes.cut || '']);
  addText(r, JSON.stringify({ ...codes, log: (codes.log || []).slice(-500) }));
}
// a long text over as many cells as it needs (a cell holds 32,767 characters); a two-part character is not cut in half
function addText(ws, s) {
  for (let i = 0; i < s.length; ) {
    let j = Math.min(i + 30000, s.length);
    const c = s.charCodeAt(j - 1);
    if (j < s.length && c >= 0xd800 && c <= 0xdbff) j--;
    ws.addRow([s.slice(i, j)]);
    i = j;
  }
}
const textOf = (rows) =>
  rows
    .slice(1)
    .map((r) => r[0])
    .join('');
const rowsOf = (wb, n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
// the CJI3 lines of a Cost Report, as readCji3 reads them from SAP; null when the file is not one
function historyLines(wb) {
  if (!wb.Sheets[CJI]) return null;
  const rows = rowsOf(wb, CJI),
    val = (k, v) => (NUMS.has(k) ? +v || 0 : String(v ?? ''));
  // the first preview reports held one line a row
  if (rows[0][0] !== 'history') return rows.slice(1).map((r) => Object.fromEntries(rows[0].map((k, i) => [k, val(k, r[i])])));
  const [keys, ...cols] = JSON.parse(textOf(rows));
  return (cols[0] || []).map((_, n) => Object.fromEntries(keys.map((k, i) => [k, val(k, cols[i][n])])));
}
// the codes of a Cost Report (the app's codes file); null when the file is not one
function historyCodes(src) {
  const wb = readBook(src, { sheets: [REG] });
  if (!wb.Sheets[REG]) return null;
  return JSON.parse(textOf(rowsOf(wb, REG)));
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
