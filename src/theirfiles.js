'use strict';
// The Material and Subcontractors team files are the owner's own report workbooks (material 1.2, subcontractor 2.6 writers,
// src/theirs/), fed with the register's CJI3 lines: colored families / types of works, qty · rate · amount per month, one
// Coding row per item, Data by period. This file only turns teamData() rows into what those writers expect.
const { lean } = require('./lean');
const E = require('./theirs/material-engine');
const MW = require('./theirs/material-writer');
const SW = require('./theirs/sub-writer');
const { divOfService } = require('./codes');

E.setGroupCatalogue(Object.entries(require('./groupnames.json')));

const DIV_NAMES = {
  'DIV 03': 'Concrete',
  'DIV 04': 'Masonry',
  'DIV 05': 'Metals',
  'DIV 06': 'Wood, Plastics and Composites',
  'DIV 07': 'Thermal and Moisture Protection',
  'DIV 08': 'Openings',
  'DIV 09': 'Finishes',
  'DIV 10': 'Specialties',
  'DIV 21': 'Fire Suppression',
  'DIV 22': 'Plumbing',
  'DIV 23': 'HVAC',
  'DIV 26': 'Electrical',
  'DIV 27': 'Communications',
  'DIV 31': 'Earthwork',
  'DIV 32': 'Exterior Improvements',
  'DIV 33': 'Utilities',
  INDIRECT: 'Indirect',
};
const MNL = [
  ['MAT', 'Material'],
  ['SUB', 'Subcontract'],
  ['EQU', 'Equipment'],
  ['LAB', 'Labour'],
  ['OTHER', 'Other resources'],
];
const utc = (iso) => (iso ? new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) || 1)) : null);
const r2 = (x) => Math.round(x * 100) / 100;
// the value that carries most of the money, and how many different ones there are
function most(ls, f) {
  const m = new Map();
  for (const l of ls) {
    const v = f(l);
    if (v) m.set(v, (m.get(v) || 0) + Math.abs(l.amt) + 0.001);
  }
  const a = [...m].sort((x, y) => y[1] - x[1]);
  return { v: a.length ? a[0][0] : '', n: a.length };
}
// the posting date, kept inside the month the register counts the line in
function postDate(l) {
  const d = utc(l.date);
  if (!d || !l.ym || String(l.date).slice(0, 7) === l.ym) return d;
  return new Date(Date.UTC(+l.ym.slice(0, 4), +l.ym.slice(5, 7), 0));
}
// codes typed on one line in the Tool or in an earlier file
function typedOf(l) {
  const out = {};
  for (const c of ['pkg', 'mnl', 'ce']) if (l.typed && l.typed[c === 'ce' ? 'cec' : c]) out[c] = l.eff[c];
  return Object.keys(out).length ? out : null;
}
function itemInfo(o, def) {
  const ls = o.ref,
    wbs = most(ls, (l) => l.wbs);
  return {
    key: o.key,
    def,
    wbs: wbs.v,
    wbsN: wbs.n,
    wbsName: (ls.find((l) => l.wbs === wbs.v) || {}).wbsText || '',
    header: o.big ? o.big.headerText : '',
    name: o.big ? o.big.lineName : '',
  };
}
const codeList = (T, c, extra = {}) => T.lists[c].map((code) => [code, T.names[c][code] || extra[code] || '']);
const toolInfo = (T, id, made) => ({ kind: 'team-file', file: id, project: T.project, cut: T.cut, made, format: 2 });
const check = (title, detail, count, amount) => ({ status: 'info', title, detail, count, amount, rows: null, cols: null });
function checksOf(file) {
  const adj = r2(file.added - file.taken),
    diff = r2(file.td - file.cji - adj),
    how = adj ? ` + added ${file.added} − taken out ${file.taken}` : '';
  return [
    {
      ...check('Ties to CJI3', `To date in this file ${file.td} · CJI3 ${file.cji}${how} · difference ${diff}.`, file.lines.length, diff),
      status: Math.abs(diff) < 1 ? 'ok' : 'warn',
    },
    check(
      'Pending – shown, not counted',
      'Not in CJI3 yet, or posted after the cut date.',
      file.out.length,
      r2(file.out.reduce((s, l) => s + l.amt, 0))
    ),
  ];
}
const howto = (what) => [
  ['h', 'What to do'],
  ['1', `Coding sheet: one row per ${what}. Type the yellow cells (the band on top counts what is left). An orange cell is still empty.`],
  ['2', 'Data sheet: only when one line differs from its item, type over its code there. The cell turns orange and wins.'],
  ['3', 'Send the file back. The Tool reads the codes; amounts always come from SAP (CJI3).'],
  ['h', 'Good to know'],
  ['', 'The one input is the cut date on the Summary (B4): every sheet follows it.'],
  ['', 'Do not rename or delete sheets or columns: the Tool reads this file back.'],
];

function materialBook(ExcelJS, T, file, made) {
  const lines = [];
  for (const o of file.items)
    for (const l of o.lines) {
      if (l.taken) continue; // taken out on Adjust: not in this file
      const x = E.mkLine({
        lid: l.id,
        material: o.key,
        matNo: o.vals[3],
        plant: T.project,
        sloc: '',
        mvt: '221',
        mvtText: '',
        doc: l.docNo || l.doc || '',
        year: String(l.ym || '').slice(0, 4),
        item: '',
        date: postDate(l),
        desc: o.vals[4],
        sapQty: -(l.qty || 0),
        sapAmt: -l.amt,
        unit: o.vals[5],
        edate: null,
        supplier: '',
        wbs: l.wbs,
        wbsName: l.wbsText,
        order: l.order,
        orderName: l.orderName,
        resv: '',
        user: '',
        hdr: l.headerText,
        text: l.lineName,
        val: '',
        sapCe: l.ce,
        sapCeName: l.cen,
        offset: l.offset,
        docType: l.docType,
        po: l.po,
        typed: typedOf(l),
      });
      lines.push(x);
    }
  const master = new Map(file.items.map((o) => [o.key, { group: o.group || '', type: '', unit: o.vals[5], desc: o.vals[4] }]));
  const cstate = E.codingState({
    rows: file.items.map((o) => ({ mat: o.key, desc: o.vals[4], pkg: o.pkg, mnl: o.mnl, ce: o.ce })),
    lists: { pkg: codeList(T, 'pkg'), mnl: MNL.map((x) => x.slice()), ce: codeList(T, 'ce') },
    poTypes: [],
    plant: T.project,
    saved: null,
  });
  const mb = {
    lines,
    outside: [],
    plant: T.project,
    footer: null,
    rawRows: lines.length,
    rawSum: lines.reduce((s, l) => s + l.sapAmt, 0),
    summaryRows: 0,
    dupRows: 0,
    dupAmt: 0,
    zeroLines: null,
    zeroOwner: null,
  };
  const M = E.build({
    mb,
    me: null,
    master: { map: master, count: master.size },
    cstate,
    cutDate: utc(T.cut),
    rollYears: T.roll === true,
    files: {},
  });
  const info = new Map(file.items.map((o) => [o.key, o]));
  for (const r of M.crows) {
    const o = info.get(r.key);
    r.x = itemInfo(o, { mnl: o.def.mnl });
    r.mat = o.vals[3];
  }
  Object.assign(M, {
    currency: 'EGP',
    plant: T.project,
    checks: checksOf(file),
    changes: null,
    cjiTd: file.cji,
    adjTd: r2(file.added - file.taken),
    howto: howto('material'),
    tool: toolInfo(T, 'material', made),
  });
  if (T.lean) M.lean = lean;
  M.hint = T.hint;
  return MW.createWriter(E).buildReportWorkbook(M, ExcelJS);
}

function subsBook(ExcelJS, T, file, made) {
  const lines = [],
    units = new Map(),
    codes = new Map(),
    info = new Map(),
    divs = new Set();
  for (const o of file.items) {
    const ded = o.bucket === 'Subcontractor deductions',
      svc = ded || String(o.vals[1] || '').startsWith('(') ? '' : o.vals[1] || '',
      tow = ded ? 'Sub. deductions' : String(o.vals[0] || '').replace(/^~ /, ''),
      text = String((ded ? o.vals[0] : o.vals[2]) || (o.big && o.big.lineName) || ''),
      sup = most(o.ref, (l) => l.subName || l.offset),
      def = { mnl: o.def.mnl, div: ded ? '' : divOfService(o.vals[1]) };
    units.set(svc + '\u0001' + text, ded ? '' : o.vals[3] || '');
    codes.set(o.key, { svc, desc: text, div: o.div || def.div, pkg: o.pkg, mnl: o.mnl, ce: o.ce });
    divs.add(o.div || def.div);
    info.set(o.key, { ...itemInfo(o, def), sup: sup.v, supN: sup.n, certText: o.big ? o.big.certText : '' });
    for (const l of o.lines) {
      if (l.taken) continue; // taken out on Adjust: not in this file
      const opening = l.counted && l.per === 'Opening',
        approved = l.counted || l.why === 'After cut date',
        date = postDate(l),
        month = l.ym ? +l.ym.replace('-', '') : null,
        supName = l.subName || l.offset || '';
      lines.push({
        key: o.key,
        date,
        cdate: utc(l.cdate),
        month,
        po: String(l.po || '(no PO)'),
        serial: String(l.cert || ''),
        item: '',
        pkg: '',
        line: '',
        svc,
        text,
        tow,
        supName,
        supCode: supName || '(no name)',
        vendor: l.vendor,
        appr: approved ? 'X' : '',
        approved,
        flag: opening ? 'X' : '',
        opening,
        pend: l.counted ? '' : l.why,
        bucket: !l.counted ? 'Pending' : opening ? 'Opening' : E.util.mKey(month),
        docNo: l.docNo || l.doc || '',
        docType: l.docType,
        es: l.entry,
        certText: l.certText,
        hdr: l.headerText,
        lineName: l.lineName,
        wbs: l.wbs,
        wbsName: l.wbsText,
        ctype: l.ctype,
        tax: l.tax,
        price: l.gross || 0,
        qty: l.qty || 0,
        rq: l.qty || 0,
        paid: l.progress,
        vat: l.vat || 0,
        amt: l.amt,
        net: 0,
        rateUsed: 0,
        ltype: 'Normal',
        pol: '',
        lid: l.id,
        wbsRows: 1,
        wp: '',
        source: l.source || (ded ? 'Sub. deduction' : 'CJI3'),
        sapCe: l.ce,
        sapCeName: l.cen,
        typed: typedOf(l),
        info: null,
        ckey: '',
      });
    }
  }
  const sum = r2(lines.reduce((s, l) => s + l.amt, 0));
  const M = SW.buildModel({
    reportMonth: T.repKey,
    cutDate: utc(T.cut),
    plant: T.project,
    pc: '',
    currency: 'EGP',
    files: {},
    lines,
    prog: { footer: sum, rawRows: lines.length, summaryRows: 0, rawSum: sum, dupRows: 0, dupAmt: 0, dupLines: 0 },
    serv: { unit: new Map(), group: new Map(), poType: new Map(), poTitle: new Map(), poQty: new Map(), plant: T.project, lines: 0 },
    unitOf: (svc, text) => units.get(svc + '\u0001' + text) || '',
    cstate: {
      codes,
      lists: {
        div: [...divs]
          .filter(Boolean)
          .sort()
          .map((d) => [d, DIV_NAMES[d] || '']),
        pkg: codeList(T, 'pkg'),
        mnl: MNL.map((x) => x.slice()),
        ce: codeList(T, 'ce'),
      },
      legacy: new Map(),
      fileKeys: new Set(),
      added: [],
      towOrder: [],
      hasFile: false,
      format: null,
      plant: '',
      saved: null,
    },
    vat: {},
    checks: checksOf(file),
    changes: { label: 'first month', none: true, rows: [], monthTable: [], total: 0 },
    rollYears: T.roll === true,
  });
  for (const r of M.crows) r.x = info.get(r.key);
  Object.assign(M, { cjiTd: file.cji, adjTd: r2(file.added - file.taken), howto: howto('service'), tool: toolInfo(T, 'subs', made) });
  if (T.lean) M.lean = lean;
  M.hint = T.hint;
  return SW.buildReportWorkbook(M, ExcelJS);
}
module.exports = { materialBook, subsBook };
