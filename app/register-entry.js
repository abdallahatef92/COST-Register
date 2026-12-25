'use strict';
// The one-sheet Register in the Steps preview (app/js/22-zz-steps-register.js). Bundled into the --steps page only,
// after the engine: the live Tool does not carry it.
const core = require('../src/registercore');

const COLS = core.COLUMNS.filter((c) => !core.CODING.includes(c) && c !== 'Status');
const cents = (x) => Math.round((Number(x) || 0) * 100);
const pack = (lines) => {
  const rows = core.registerRows(lines);
  return { rows: rows.map((r) => COLS.map((c) => r[c])), ids: rows.map((r) => r._ids) };
};
// a Register workbook by its content, whatever it is called
function isRegister(f) {
  if (!/\.xlsx$/i.test(f.name)) return false;
  try {
    const wb = XLSX.read(f.data, { type: 'array', sheetRows: 2 });
    if (!wb.SheetNames.includes('Register')) return false;
    const head = (XLSX.utils.sheet_to_json(wb.Sheets.Register, { header: 1 })[0] || []).map(String);
    return ['Row ID', 'PKG', 'MNL', 'Cost element code', 'Include'].every((c) => head.includes(c));
  } catch (e) {
    return false;
  }
}

globalThis.RegisterBook = {
  ...core,
  isRegister,
  // kept with each update: the CJI3 rows, and the items not yet in CJI3 (pending invoices, unsettled orders) for adjustment rows
  pack(P) {
    try {
      return {
        cji: P.cji.lines.reduce((t, l) => t + cents(l.amt), 0) / 100,
        bad: P.cji.files
          .filter((f) => typeof f.grand === 'number' && cents(f.grand) !== cents(f.sum))
          .map((f) => `${f.name}: lines ${f.sum}, SAP total ${f.grand}`),
        prog: !!P.prog,
        z: !!P.Z,
        main: pack(P.lines),
        // a pending invoice is a service row like a posted one: same Description and Row ID, so its codes move when it is posted
        uns: pack(
          P.lines.filter((l) => l.uns).map((l) => ({ ...l, uns: 0, ...(l.bucket === 'Subcontractor' ? { source: 'Certificate' } : {}) }))
        ),
      };
    } catch (e) {
      return { err: String(e.message || e) };
    }
  },
  unpack(p) {
    return p.rows.map((v, i) => {
      const r = {};
      COLS.forEach((c, k) => (r[c] = v[k]));
      r.Include = r.Part === 'Excluded' ? 'No' : '';
      r._ids = p.ids[i];
      return r;
    });
  },
};

const sniffInfo = globalThis.Engine.sniffInfo;
globalThis.Engine.sniffInfo = (f) => (isRegister(f) ? { kind: 'register', proj: '' } : sniffInfo(f));
globalThis.Engine.KINDS.register = 'Register – with your codes';
