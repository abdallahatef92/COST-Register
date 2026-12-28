'use strict';
// A source file is a path (Node) or { name, data: ArrayBuffer | Uint8Array } (browser). The browser page provides XLSX globally.
const XLSX = (typeof globalThis !== 'undefined' && globalThis.XLSX) || require('xlsx');
const PLAIN = { cellHTML: false, cellText: false }; // the values are all that is read: less memory
const readBook = (src, o = {}) =>
  typeof src === 'string' ? XLSX.readFile(src, { ...PLAIN, ...o }) : XLSX.read(src.data, { type: 'array', ...PLAIN, ...o });
const baseName = (src) => (!src ? '' : typeof src === 'string' ? src.replace(/^.*[\\/]/, '') : src.name || '');

// ---------------------------------------------------------------- the report inside a workbook
// A report is not always on the first sheet, and column titles get retyped (capitals, extra spaces). Each reader names the
// titles it looks for (known); reportRows finds the sheet and row that hold them and gives them the tool's spelling.
const TITLES = new Map();
const titleKey = (t) =>
  String(t)
    .replace(/[\s\u00a0]+/g, ' ')
    .trim()
    .toLowerCase();
const known = (titles) => titles.forEach((t) => TITLES.set(titleKey(t), t));
const HEAD_ROWS = 40;
function reportRows(wb, opts) {
  let best = null;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws['!ref']) continue;
    const r = XLSX.utils.decode_range(ws['!ref']),
      top = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        raw: true,
        defval: null,
        range: { s: r.s, e: { r: Math.min(r.e.r, r.s.r + HEAD_ROWS - 1), c: r.e.c } },
      });
    top.forEach((row, i) => {
      const hits = row.reduce((n, c) => n + (typeof c === 'string' && TITLES.has(titleKey(c)) ? 1 : 0), 0);
      if (hits >= 2 && (!best || hits > best.hits)) best = { name, i, hits };
    });
  }
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[best ? best.name : wb.SheetNames[0]], {
    header: 1,
    raw: true,
    defval: null,
    ...opts,
  });
  if (best && rows[best.i]) rows[best.i] = rows[best.i].map((c) => (typeof c === 'string' && TITLES.get(titleKey(c))) || c);
  return rows;
}
// ---------------------------------------------------------------- one project of a file that holds several
// the project code inside a WBS element: R-SBAY.IN-05-2 → SBAY
const wbsProject = (w) => {
  const m = String(w ?? '').match(/^[A-Z]-([A-Z0-9]{2,8})(?=[.\-]|$)/);
  return m ? m[1].toUpperCase() : '';
};
// file.skip = the other projects of the CJI3: their rows are left out of every report
const skips = (file, project) => !!(file && file.skip && file.skip.includes(String(project ?? '').toUpperCase()));
module.exports = { XLSX, readBook, baseName, known, reportRows, wbsProject, skips };
