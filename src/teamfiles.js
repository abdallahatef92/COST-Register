'use strict';
// The five team files (owner, 25 Dec 2026): Material, Subcontractors, G&A, Orders, Assets – one coding file per team, formatted
// like the owner's material and subcontractor reports. A team codes on the Coding sheet (one row per item); a Data line is coded
// on its own only when it differs. An untouched Data code cell is a formula to its item on Coding; a typed value has no formula,
// turns orange and wins. Hidden columns (item no., line id, period key, item key, defaults) are what the Tool reads back.
//   teamData(P)                  P = prepare() → the five files as plain rows (what the tests check)
//   teamBooks(ExcelJS, P, opt)   → [{ id, name, fileName, wb }]  (opt.ids: only these files)
const { r2, colL, ymLabel, MON } = require('./util');
const { applyCodes } = require('./codes');
const { IND_GL, EQ_GL, isCharge, CHARGE_NAMES, eqCode, glMap, CE_NAMES } = require('./indirect');
const { materialBook, subsBook } = require('./theirfiles');
const { PREVIOUS, periodsOf } = require('./rollup');
const { lean } = require('./lean');
const E = require('./theirs/material-engine');
const { periodColours } = require('./theirs/common');
const { table: theirTable, C: THEIR } = require('./theirs/material-writer').createWriter(E).kit;

const FILES = [
  { id: 'material', name: 'Material', title: 'Material Cost', buckets: ['Material'] },
  { id: 'subs', name: 'Subcontractors', title: 'Subcontract Cost', buckets: ['Subcontractor', 'Subcontractor deductions'] },
  { id: 'ga', name: 'G&A', title: 'G&A and Labour', buckets: ['G&A', 'Labor', 'Other direct cost', 'Unclassified'] },
  { id: 'orders', name: 'Orders', title: 'Orders', buckets: ['Equipment / fuel', 'Fleet / transportation', 'House rent'] },
  { id: 'assets', name: 'Assets', title: 'Assets', buckets: ['Asset depreciation'] },
];
const INDIRECT = ['G&A', 'Equipment / fuel', 'Fleet / transportation', 'House rent', 'Asset depreciation'];
const GROUP = { Labor: 'Labour', 'Other direct cost': 'Other direct', Unclassified: 'Unclassified', 'Asset depreciation': 'Depreciation' };
const MNL = [
  ['MAT', 'Material'],
  ['SUB', 'Subcontract'],
  ['EQU', 'Equipment'],
  ['LAB', 'Labour'],
  ['OTHER', 'Other resources'],
];

// ------------------------------------------------------------------ the data of the five files (no Excel here)
const push = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);
const biggest = (ls) => (ls || []).reduce((m, l) => (!m || Math.abs(l.amt) > Math.abs(m.amt) ? l : m), null);
const total = (ls, f = (l) => l.amt) => r2(ls.reduce((s, l) => s + (f(l) || 0), 0));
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

function teamData(P) {
  const M = P.model;
  for (const b of M.buckets) applyCodes(b, P.prev && P.prev.over);
  const cut = M.cut,
    repMonth = cut.slice(0, 7),
    repKey = +repMonth.replace('-', ''),
    mapping = (P.prev && P.prev.indgl) || IND_GL,
    gl2ce = glMap(mapping);
  const months = M.months.filter((m) => m <= repMonth);
  // CJI3 lookups: WBS names; the CJI3 lines behind a certificate (by SAP document) and behind an order charge (by order and month)
  const wbsN = new Map(),
    byRef = new Map(),
    byOrder = new Map(),
    glName = new Map();
  for (const l of P.cji.lines) {
    if (l.wbs && l.wbsName) {
      const m = wbsN.get(l.wbs) || wbsN.set(l.wbs, new Map()).get(l.wbs);
      m.set(l.wbsName, (m.get(l.wbsName) || 0) + 1);
    }
    if (l.refDoc) push(byRef, l.refDoc, l);
    if (l.order) push(byOrder, l.order + '|' + l.ym, l);
    if (l.ce && l.cen) glName.set(l.ce, l.cen);
  }
  const wbsName = (w) => (wbsN.has(w) ? [...wbsN.get(w)].sort((a, b) => b[1] - a[1])[0][0] : '');
  const progBy = new Map((P.prog ? P.prog.lines : []).map((x) => [x.lid, x]));
  const poSup = (po) => (P.serv && P.serv.poSup && P.serv.poSup.get(po)) || '';

  // what was added or taken out on Adjust before making the files (from the Tool's screen); without it: CJI3 lines only
  const A = P.adj || null;
  const line = (l0, bucket) => {
    const set = A ? A.set.get(l0.id) : undefined,
      l = set === undefined ? l0 : { ...l0, amt: set },
      inc = !A ? !l.uns : l.uns ? A.add.has(l.id) : !A.out.has(l.id),
      taken = !inc && !l.uns;
    const z = String(l.source || '').startsWith('ZINTC1'),
      cert = bucket === 'Subcontractor' && progBy.has(l.id),
      prog = cert ? progBy.get(l.id) : null,
      cji = cert && l.doc ? biggest(byRef.get(l.doc)) : z && !l.uns ? biggest(byOrder.get(l.order + '|' + l.ym)) : null,
      counted = inc && l.per !== 'Pending';
    return {
      ...l,
      bucket,
      counted,
      why: counted ? '' : l.uns ? l.source : taken ? 'Taken out on Adjust' : 'After cut date',
      taken,
      amt0: l0.amt,
      pk: !counted ? 999999 : l.per === 'Opening' ? 0 : +l.ym.replace('-', ''),
      period: l.per,
      wbsText: l.wbsName || (prog && prog.wbsDesc) || wbsName(l.wbs),
      cen: l.cen || glName.get(l.ce) || '',
      certText: cert ? l.header : '',
      headerText: cert || z ? (cji ? cji.header : '') : l.header,
      lineName: cert || z ? (cji ? cji.name : '') : l.name,
      docNo: cji ? cji.doc : l.doc,
      docType: cji ? cji.type : l.type === '(blank)' ? '' : l.type,
      subName: bucket === 'Subcontractor' ? l.sup || poSup(l.po) : bucket === 'Subcontractor deductions' ? poSup(l.po) : '',
      entry: prog ? prog.es : '',
      vendor: prog ? prog.supCode : '',
      progress: prog ? prog.progress : '',
      // order charges
      item: z ? l.zcen : l.cen,
      zce: l.zce || '',
      zcen: z ? l.zcen || '' : '',
      bpn: z ? l.bpn || '' : '',
      place: z ? l.offset : '',
    };
  };

  const files = FILES.map((f) => ({ ...f, items: [] }));
  for (const mb of M.buckets) {
    const bucket = mb.def.id,
      f = files.find((x) => x.buckets.includes(bucket));
    if (!f) continue;
    for (const it of mb.items) {
      const lines = it.lines.map((l) => line(l, bucket)),
        cnt = lines.filter((l) => l.counted),
        ref = cnt.length ? cnt : lines,
        big = biggest(ref);
      const o = {
        bucket,
        key: bucket + '¦' + it.key,
        k: it.key,
        vals: it.vals,
        group: it.group,
        headLabel: it.headLabel,
        lines,
        ref,
        big,
        wbs: most(ref, (l) => l.wbs),
        td: total(cnt),
        mo: total(cnt.filter((l) => l.pk === repKey)),
        // the sum Excel makes of the same lines, so the stored results match the formulas
        qty: Math.round(cnt.reduce((t, l) => t + (l.qty || 0), 0) * 1e6) / 1e6,
        isNew: cnt.length > 0 && cnt.every((l) => l.pk === repKey),
        // defaults: what the Tool fills when the team has typed nothing
        def: { pkg: '', mnl: mb.def.mnl, ce: '', div: '' },
        pkg: it.pkg || '',
        mnl: it.mnl || '',
        ce: it.ce || '',
        div: it.div || '',
        mapped: false,
      };
      if (bucket === 'Subcontractor') o.def.div = require('./codes').divOfService(it.vals[1]);
      if (INDIRECT.includes(bucket)) {
        const gl = most(ref, (l) => l.ce).v,
          charge = most(ref, (l) => l.zce).v,
          byCharge = isCharge(charge) ? gl2ce.get(charge) || '' : '',
          ce =
            byCharge || (gl === EQ_GL ? eqCode(big.item + ' ' + (big.actDesc || '') + ' ' + (big.orderName || '')) : gl2ce.get(gl) || '');
        o.gl = gl;
        o.charge = isCharge(charge) ? charge : '';
        if (ce) {
          o.def.pkg = 'Indirect';
          o.def.ce = ce;
          // follows the Mapping sheet of its file: G&A by SAP cost element, Orders by charge type
          const listed = f.id === 'ga' ? bucket === 'G&A' && gl !== EQ_GL : f.id === 'orders' && !!byCharge;
          o.mapped = listed && !o.pkg && !o.ce;
          o.pkg = o.pkg || 'Indirect';
          o.ce = o.ce || ce;
        }
      }
      f.items.push(o);
    }
  }

  // a CJI3 control per file: the CJI3 lines of the file's buckets up to the cut date (the certificates and order detail replace
  // CJI3 lines one for one, so the amounts must be the same)
  for (const f of files) {
    f.items.forEach((o, i) => {
      o.no = i + 1;
      for (const l of o.lines) {
        l.no = o.no;
        l.eff = {};
        for (const c of ['pkg', 'mnl', 'ce']) {
          const typed = l.typed && l.typed[c === 'ce' ? 'cec' : c];
          l.eff[c] = typed ? (c === 'ce' ? l.cec : l[c]) || '' : o[c];
        }
      }
    });
    const all = f.items.flatMap((o) => o.lines);
    f.lines = all.filter((l) => l.counted).sort((a, b) => a.pk - b.pk || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.no - b.no);
    f.out = all.filter((l) => !l.counted).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.no - b.no);
    f.td = total(f.lines);
    f.mo = total(f.lines.filter((l) => l.pk === repKey));
    f.cji = total(P.cji.lines.filter((l) => f.buckets.includes(l.bucket) && l.date <= cut));
    // Adjust: added to CJI3 (not in it yet, or valued by you) and taken out of it
    f.added = r2(f.lines.reduce((s, l) => s + (l.uns ? l.amt : l.amt - l.amt0), 0));
    f.taken = r2(all.reduce((s, l) => s + (l.taken && l.per !== 'Pending' ? l.amt0 : 0), 0));
  }

  // the code lists: everything in use (they grow month by month from what the teams type)
  const names = (P.prev && P.prev.names) || { pkg: {}, ce: {} };
  const used = (c) =>
    [
      ...new Set(
        [...files.flatMap((f) => f.items.flatMap((o) => [o[c], ...o.lines.map((l) => l.eff[c])])), ...Object.keys(names[c] || {})].filter(
          Boolean
        )
      ),
    ].sort();
  // the mapping: cost elements of the indirect buckets in this project first, then the rest of the list
  const gls = new Map();
  for (const f of files)
    for (const o of f.items)
      if (INDIRECT.includes(o.bucket)) for (const l of o.lines) if (l.counted && l.ce) gls.set(l.ce, r2((gls.get(l.ce) || 0) + l.amt));
  const charges = new Map();
  for (const o of files.flatMap((x) => (x.id === 'orders' ? x.items : [])))
    for (const l of o.lines) {
      if (!isCharge(l.zce)) continue;
      const c = charges.get(l.zce) || charges.set(l.zce, { gl: l.zce, name: l.zcen, amt: 0 }).get(l.zce);
      if (l.counted) c.amt = r2(c.amt + l.amt);
    }
  for (const [gl, name] of Object.entries(CHARGE_NAMES)) if (!charges.has(gl)) charges.set(gl, { gl, name, amt: 0 });
  const chargeMap = [...charges.values()]
    .sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))
    .map((c) => ({ ...c, ce: gl2ce.get(c.gl) || '' }));
  const map = [...gls]
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([gl, amt]) => ({ gl, name: glName.get(gl) || '', amt, ce: gl2ce.get(gl) || '' }));
  for (const [gl, ce] of gl2ce) if (!gls.has(gl) && !isCharge(gl)) map.push({ gl, name: glName.get(gl) || '', amt: 0, ce });

  return {
    project: (P.project || '').toString(),
    cut,
    repKey,
    roll: P.roll === true, // earlier years as one Previous years block
    repLabel: ymLabel(repMonth),
    months,
    files,
    lists: { pkg: used('pkg'), ce: used('ce') },
    names,
    map,
    chargeMap,
    poSup,
    prog: P.prog,
    serv: P.serv,
    ded: P.ded,
  };
}

// ------------------------------------------------------------------ Excel
const NAVY = '1F3864',
  GOLD = 'BF8F00',
  LIGHT = 'DDEBF7',
  CUR = 'FFF2CC',
  EDIT = 'FFFFCC',
  EMPTY = 'F8CBAD',
  MUTED = '595959',
  GRID = 'BFBFBF';
const TAB = { sum: NAVY, work: 'BF8F00', check: 'C55A11', month: '2F5597' };
const NUM = {
  amt: '#,##0;[Red]-#,##0;"-"',
  qty: '#,##0.00;[Red]-#,##0.00;"-"',
  rate: '#,##0.00;[Red]-#,##0.00;""',
  int: '#,##0;-#,##0;"-"',
  date: 'dd-mmm-yy',
  pct: '0.0%;[Red]-0.0%;"-"',
  chk: '[Red]#,##0.00;[Red]-#,##0.00;"✔ 0"',
};
// one object for each look, shared by all its cells: tens of thousands of rows would otherwise hold millions of copies
const same = new Map();
const once = (key, make) => same.get(key) || same.set(key, make()).get(key);
const font = (o) => once('font' + JSON.stringify(o || {}), () => ({ name: 'Arial', size: 10, ...o }));
const fill = (c) => once('fill' + c, () => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } }));
const cfFill = (c) => ({ type: 'pattern', pattern: 'solid', bgColor: { argb: 'FF' + c } });
const thin = { style: 'thin', color: { argb: 'FF' + GRID } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const day = (iso) => (iso ? new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))) : null);
const f = (formula, result) => ({ formula, result });
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}-${MON[+iso.slice(5, 7) - 1]}-${iso.slice(0, 4)}` : '');

function sheet(wb, name, tab, freeze = 0) {
  const ws = wb.addWorksheet(name, {
    properties: { tabColor: { argb: 'FF' + (TAB[tab] || NAVY) } }, // never an unknown name: Excel calls such a file damaged
    views: [freeze ? { state: 'frozen', ySplit: freeze, showGridLines: false } : { showGridLines: false }],
  });
  return ws;
}
function title(ws, text, sub) {
  ws.getCell('A1').value = text;
  ws.getCell('A1').font = font({ size: 15, bold: true, color: { argb: 'FF' + NAVY } });
  if (sub) {
    ws.getCell('A2').value = sub;
    ws.getCell('A2').font = font({ size: 9, color: { argb: 'FF' + MUTED } });
  }
}
function head(ws, row, col, labels, color = () => NAVY) {
  labels.forEach((t, i) => {
    const c = ws.getCell(row, col + i);
    c.value = t;
    c.font = font({ bold: true, color: { argb: 'FFFFFFFF' } });
    c.fill = fill(color(t, i));
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = box;
  });
}
function put(ws, row, col, value, o = {}) {
  const c = ws.getCell(row, col);
  c.value = value === undefined || value === '' ? null : value;
  if (value === '') c.value = '';
  c.font = font(o.font);
  c.border = box;
  if (o.fmt) c.numFmt = o.fmt;
  if (o.fill) c.fill = fill(o.fill);
  if (o.align) c.alignment = { horizontal: o.align };
  return c;
}
const widths = (ws, list) => list.forEach((w, i) => (ws.getColumn(i + 1).width = w));
// a plain table: columns [{h, w, v(row), fmt, fill(row), total}] – header at row `at`; returns the last row used
function table(ws, at, cols, rows, o = {}) {
  head(
    ws,
    at,
    1,
    cols.map((c) => c.h),
    (t, i) => (cols[i].code ? GOLD : NAVY)
  );
  ws.getRow(at).height = 28;
  let r = at;
  for (const row of rows) {
    r++;
    cols.forEach((c, i) => put(ws, r, i + 1, c.v(row, r), { fmt: c.fmt, fill: c.fill && c.fill(row), font: c.font }));
  }
  if (o.total && rows.length) {
    r++;
    cols.forEach((c, i) => {
      const L = colL(i + 1),
        v = !i
          ? 'Total'
          : c.total
            ? f(`SUM(${L}${at + 1}:${L}${r - 1})`, r2(rows.reduce((s, row) => s + (+(c.value ? c.value(row) : c.v(row)) || 0), 0)))
            : '';
      put(ws, r, i + 1, v, { fmt: c.fmt, fill: LIGHT, font: { bold: true } });
    });
  }
  return r;
}

// ------------------------------------------------------------------ Coding: one row per item
function codingCols(T, file) {
  const id = (h, w, v, extra = {}) => ({ h, w, v, ...extra });
  const wbs = [
    id('Main WBS', 17, (o) => o.wbs.v),
    id('Main WBS name', 24, (o) => o.wbs.v && (o.ref.find((l) => l.wbs === o.wbs.v) || {}).wbsText),
    id('WBS count', 7, (o) => o.wbs.n, { fmt: NUM.int }),
  ];
  const codes = [
    id('PKG', 11, null, { code: 'pkg' }),
    id('MNL', 8, null, { code: 'mnl' }),
    id('Cost element', 11, null, { code: 'ce' }),
    id('Status', 13, null, { status: true }),
  ];
  const qty = [id('Qty to date', 12, null, { sum: 'qty' }), id('Rate', 11, null, { rate: true })];
  const money = [
    id('To date', 13, null, { sum: 'td' }),
    id(`This month ${T.repLabel}`, 13, null, { sum: 'mo' }),
    id('New', 6, (o) => (o.isNew ? 'New' : '')),
  ];
  const texts = (a, b) => [id('Header text', 18, (o) => o.big[a]), id('Name', 22, (o) => o.big[b])];
  const count = id('Lines count', 7, (o) => o.lines.length, { fmt: NUM.int });
  if (file.id === 'orders')
    return [
      id('Order type', 22, (o) => o.headLabel),
      id('Order', 11, (o) => o.big.order),
      id('Order name', 30, (o) => o.big.orderName),
      id('Charge code', 8, (o) => o.charge || most(o.ref, (l) => l.zce).v, { gl: true }),
      id('Charge type (ZINTC1)', 26, (o) => most(o.ref, (l) => l.zcen).v),
      id('Type count', 7, (o) => most(o.ref, (l) => l.zcen).n, { fmt: NUM.int }),
      id('Equipment / activity', 28, (o) => most(o.ref, (l) => l.actDesc).v),
      id('Business partner', 22, (o) => most(o.ref, (l) => l.bpn).v),
      id('Functional location', 22, (o) => most(o.ref, (l) => l.place).v),
      ...wbs,
      id('Name', 22, (o) => o.big.lineName),
      id('Unit', 6, (o) => most(o.ref, (l) => l.unit).v),
      count,
      ...codes,
      ...qty,
      ...money,
    ];
  return [
    id('Group', 40, (o) => (o.bucket === 'G&A' ? o.vals[0] : GROUP[o.bucket])),
    id('SAP cost element', 11, (o) => o.gl || most(o.ref, (l) => l.ce).v, { gl: true }),
    id('SAP cost element name', 26, (o) => o.big.cen),
    ...wbs,
    id('Main offsetting account', 24, (o) => most(o.ref, (l) => l.offset).v),
    ...texts('headerText', 'lineName'),
    count,
    ...codes,
    ...money,
  ];
}
// the groups of a file (G&A head, order type …), largest first, each with its colour
function groupsOf(file) {
  const name = (o) =>
    String((file.id === 'orders' ? o.headLabel : o.bucket === 'G&A' ? o.vals[0] : GROUP[o.bucket]) || GROUP[o.bucket] || o.bucket);
  const sum = new Map();
  for (const o of file.items) sum.set(name(o), (sum.get(name(o)) || 0) + Math.abs(o.td));
  const list = [...sum].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const colour = (k, strong) => E.hslHex(E.towHue(list.indexOf(k)), strong ? 62 : 70, strong ? 78 : 88);
  const items = file.items.slice().sort((a, b) => list.indexOf(name(a)) - list.indexOf(name(b)) || Math.abs(b.td) - Math.abs(a.td));
  return { name, list, colour, items };
}
const medium = { style: 'medium', color: { argb: 'FF' + NAVY } };
const statusOf = (o) => (o.pkg && o.mnl && o.ce ? 'Coded' : o.pkg || o.mnl || o.ce ? 'Partly coded' : 'Not coded');
// the band above the Coding sheet: what is still to code, each figure above the column it counts
function band(ws, at, label, formula, result, fmt, warn, span = 1) {
  const a = ws.getCell(1, at),
    b = ws.getCell(2, at);
  if (span > 1) {
    ws.mergeCells(1, at, 1, at + span - 1);
    ws.mergeCells(2, at, 2, at + span - 1);
  }
  a.value = label;
  a.font = font({ size: 9, bold: true, color: { argb: 'FFFFFFFF' } });
  a.fill = fill(warn ? GOLD : NAVY);
  b.value = f(formula, result);
  if (fmt) b.numFmt = fmt;
  b.font = font({ size: 13, bold: true, color: { argb: 'FF' + NAVY } });
  for (const c of [a, b]) {
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = box;
  }
  if (warn) {
    const ref = `${colL(at)}2`;
    ws.addConditionalFormatting({
      ref,
      rules: [
        { type: 'expression', priority: 20, formulae: [`ROUND(${ref},0)=0`], style: { fill: cfFill(THEIR.ok) } },
        { type: 'expression', priority: 21, formulae: [`ROUND(${ref},0)<>0`], style: { fill: cfFill(THEIR.warn) } },
      ],
    });
  }
}
function codingSheet(wb, T, file, lists) {
  const ws = sheet(wb, 'Coding', 'work', 4),
    cols = codingCols(T, file).filter((c) => c.h !== 'Lines count'),
    g = groupsOf(file),
    items = g.items,
    N = items.length,
    R1 = 5,
    RZ = R1 + Math.max(N, 1) - 1;
  const at = (pred) => cols.findIndex(pred) + 1;
  const C = {};
  for (const c of ['div', 'pkg', 'mnl', 'ce']) C[c] = at((x) => x.code === c);
  C.status = at((x) => x.status);
  C.gl = at((x) => x.gl);
  const hidden = ['No.', 'Key', 'Default PKG', 'Default MNL', 'Default CE', 'Default DIV', 'PKG seq'],
    H1 = cols.length + 1;
  const rng = (col) => `$${colL(col)}$${R1}:$${colL(col)}$${RZ}`;
  head(
    ws,
    4,
    1,
    cols.map((c) => c.h),
    (t, i) => (cols[i].code ? GOLD : NAVY)
  );
  head(ws, 4, H1, hidden);
  ws.getRow(4).height = 30;
  const seen = new Map();
  const tdCol = at((x) => x.sum === 'td'),
    moCol = at((x) => x.sum === 'mo'),
    qtyCol = at((x) => x.sum === 'qty');
  let last = null;
  items.forEach((o, i) => {
    const r = R1 + i,
      group = g.name(o);
    cols.forEach((c, j) => {
      let v,
        o2 = { fmt: c.fmt };
      if (c.code) {
        o2.fill = EDIT;
        o2.fmt = '@';
        v = o[c.code];
        if (o.mapped && c.code === 'ce')
          v = f(`IFERROR(VLOOKUP($${colL(C.gl)}${r},Mapping!$A$6:$D$${5 + mapOf(T, file).length + 20},4,FALSE)&"","")`, o.ce);
        if (o.mapped && c.code === 'pkg') v = f(`IF(${colL(C.ce)}${r}="","","Indirect")`, o.pkg);
      } else if (c.status) {
        const [p, m, e] = [C.pkg, C.mnl, C.ce].map((x) => colL(x) + r);
        v = f(`IF(AND(${p}<>"",${m}<>"",${e}<>""),"Coded",IF(AND(${p}="",${m}="",${e}=""),"Not coded","Partly coded"))`, statusOf(o));
      } else if (c.sum) {
        const src = c.sum === 'qty' ? 'D_Qty' : 'D_Amt',
          crit = c.sum === 'mo' ? T.repKey : `"<="&${T.repKey}`;
        const sum = `SUMIFS(${src},D_No,${o.no},D_PK,${crit})`;
        v = f(c.sum === 'qty' ? `ROUND(${sum},6)` : sum, c.sum === 'qty' ? o.qty : c.sum === 'mo' ? o.mo : o.td);
        o2.fmt = c.sum === 'qty' ? NUM.qty : NUM.amt;
        if (c.sum === 'td') o2.font = { bold: true };
        if (c.sum === 'mo') o2.fill = CUR;
      } else if (c.rate) {
        v = f(`IF(${colL(qtyCol)}${r}=0,"",${colL(tdCol)}${r}/${colL(qtyCol)}${r})`, o.qty ? o.td / o.qty : '');
        o2.fmt = NUM.rate;
      } else v = c.v(o);
      if (j === 0) o2.fill = g.colour(group, true);
      else if (j <= 2 && !c.code) o2.fill = g.colour(group);
      const cell = put(ws, r, j + 1, v, o2);
      if (group !== last && i) cell.border = { ...box, top: medium };
    });
    last = group;
    [o.no, o.key, o.def.pkg, o.def.mnl, o.def.ce, o.def.div].forEach((v, j) => put(ws, r, H1 + j, v));
    const P = colL(C.pkg),
      Q = colL(H1 + 6),
      code = String(o.pkg).toLowerCase(),
      first = !!code && !seen.has(code);
    if (first) seen.set(code, o.pkg);
    put(
      ws,
      r,
      H1 + 6,
      f(`IF(OR(${P}${r}="",COUNTIF(${P}$${R1}:${P}${r},${P}${r})>1),"",MAX(${Q}$4:${Q}${r - 1})+1)`, first ? seen.size : '')
    );
  });
  widths(
    ws,
    cols.map((c) => c.w)
  );
  hidden.forEach((h, j) => (ws.getColumn(H1 + j).hidden = true));
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: RZ, column: cols.length } };

  // the band (rows 1–2) and the note (row 3)
  const st = rng(C.status),
    td = rng(tdCol),
    mo = rng(moCol),
    count = (s) => items.filter((o) => statusOf(o) === s).length,
    openOf = (k) => total(items.filter((o) => statusOf(o) !== 'Coded').map((o) => ({ amt: o[k] })));
  const open = (col) => `SUMIFS(${col},${st},"Partly coded")+SUMIFS(${col},${st},"Not coded")`;
  band(ws, 1, 'Rows still to code', `COUNTIF(${st},"Not coded")+COUNTIF(${st},"Partly coded")`, N - count('Coded'), NUM.int, true);
  band(ws, 2, 'Fully coded', `COUNTIF(${st},"Coded")&" of ${N} rows"`, `${count('Coded')} of ${N} rows`, null, false, 2);
  for (const [c, label] of [
    ['pkg', 'PKG missing'],
    ['mnl', 'MNL missing'],
    ['ce', 'Cost element missing'],
  ])
    band(ws, C[c], label, `COUNTIFS(${rng(C[c])},"",${st},"?*")`, items.filter((o) => !o[c]).length, NUM.int, true);
  band(
    ws,
    C.status,
    'Coded – share of To date',
    `IFERROR(SUMIFS(${td},${st},"Coded")/SUM(${td}),0)`,
    file.td ? 1 - openOf('td') / file.td : 0,
    NUM.pct
  );
  band(ws, tdCol, 'To date not fully coded', open(td), openOf('td'), NUM.amt, true);
  band(ws, moCol, 'This month not fully coded', open(mo), openOf('mo'), NUM.amt, true);
  ws.getRow(1).height = 30;
  ws.getRow(2).height = 24;
  ws.getCell('A3').value =
    'One row per item, grouped by colour, largest first. Type PKG, MNL and Cost element in the yellow cells; an orange cell is still empty.';
  ws.getCell('A3').font = font({ size: 9, italic: true, color: { argb: 'FF' + MUTED } });

  // pick lists (a new code can still be typed) and the colours of an empty code
  const dv = (ref) => ({ type: 'list', allowBlank: true, formulae: [ref], showErrorMessage: false });
  if (N) {
    for (const c of ['pkg', 'mnl', 'ce']) {
      const L = colL(C[c]);
      ws.dataValidations.add(`${L}${R1}:${L}${RZ}`, dv(lists[c]));
      ws.addConditionalFormatting({
        ref: `${L}${R1}:${L}${RZ}`,
        rules: [{ type: 'expression', priority: 1, formulae: [`LEN(${L}${R1})=0`], style: { fill: cfFill(EMPTY) } }],
      });
    }
    const L = colL(C.status);
    ws.addConditionalFormatting({
      ref: `${L}${R1}:${L}${RZ}`,
      rules: [
        ['Coded', THEIR.ok],
        ['Partly coded', THEIR.cur],
        ['Not coded', THEIR.warn],
      ].map(([s, c], i) => ({ type: 'expression', priority: 2 + i, formulae: [`${L}${R1}="${s}"`], style: { fill: cfFill(c) } })),
    });
  }
  return { ws, C, R1, RZ, H1, N, pkgs: [...seen.values()], groups: g };
}

// ------------------------------------------------------------------ Data: every line, by period; a typed code wins
function dataCols(T, file) {
  const t = (h, w, k, extra = {}) => ({ h, w, v: (l) => l[k], ...extra });
  const period = t('Period', 9, 'period', { period: true });
  const date = { h: 'Posting date', w: 11, v: (l) => day(l.date), fmt: NUM.date, period: true };
  const wbs = [t('WBS element', 17, 'wbs'), t('WBS name', 24, 'wbsText')];
  const codes = [
    { h: 'PKG', w: 11, code: 'pkg' },
    { h: 'MNL', w: 8, code: 'mnl' },
    { h: 'Cost element', w: 11, code: 'ce' },
  ];
  const nums = [
    { h: 'Qty', w: 11, v: (l) => l.qty || null, fmt: NUM.qty, qty: true },
    t('Unit', 6, 'unit'),
    { h: 'Rate', w: 11, v: (l) => (l.qty ? r2(l.amt / l.qty) : null), fmt: NUM.rate },
    { h: 'Amount', w: 13, v: (l) => l.amt, fmt: NUM.amt, amt: true, font: { bold: true } },
  ];
  const sapCe = [t('SAP cost element', 10, 'ce'), t('SAP cost element name', 22, 'cen')];
  if (file.id === 'orders')
    return [
      period,
      date,
      { h: 'Service month', w: 9, v: (l) => (l.svcYm ? ymLabel(l.svcYm) : '') },
      t('Order', 11, 'order'),
      t('Order name', 28, 'orderName'),
      { h: 'Order type', w: 20, v: (l) => l.zgrp || '' },
      t('Charge code', 8, 'zce'),
      t('Charge type (ZINTC1)', 26, 'zcen'),
      t('Business partner', 22, 'bpn'),
      t('Activity type', 9, 'act'),
      t('Activity name', 24, 'actDesc'),
      t('Functional location', 20, 'place'),
      ...wbs,
      t('Name', 20, 'lineName'),
      { h: 'Source', w: 15, v: (l) => l.source || 'CJI3' },
      ...codes,
      ...nums,
      ...sapCe,
      t('Document', 13, 'docNo'),
    ];
  return [
    period,
    date,
    { h: 'Group', w: 38, v: (l) => (l.bucket === 'G&A' ? l.sub || 'G&A' : GROUP[l.bucket]) },
    ...wbs,
    t('Header text', 20, 'headerText'),
    t('Name', 24, 'lineName'),
    t('Offsetting account', 22, 'offset'),
    ...sapCe,
    ...codes,
    ...nums,
    t('Document', 13, 'docNo'),
    t('Document type', 8, 'docType'),
    t('Reference document', 13, 'refDoc'),
    t('Purchasing document', 13, 'po'),
  ];
}
function dataSheet(wb, T, file, coding, lists) {
  const ws = sheet(wb, 'Data', 'work', 1),
    cols = [...dataCols(T, file), { h: 'Pending reason', w: 18, v: (l) => l.why || null }],
    H1 = cols.length + 1,
    hidden = ['No.', 'Line id', 'Period key'],
    R1 = 2,
    all = [...file.lines, ...file.out],
    N = all.length,
    RZ = R1 + Math.max(N, 1) - 1;
  head(
    ws,
    1,
    1,
    cols.map((c) => c.h),
    (x, i) => (cols[i].code ? GOLD : NAVY)
  );
  head(ws, 1, H1, hidden);
  ws.getRow(1).height = 30;
  const colOf = (pred) => cols.findIndex(pred) + 1;
  const periodFill = periodColours(all.map((l) => (l.counted ? l.period : 'Pending')));
  const slim = T.lean ? lean(wb, ws) : null;
  all.forEach((l, i) => {
    const r = R1 + i,
      pf = periodFill(l.counted ? l.period : 'Pending');
    cols.forEach((c, j) => {
      let v,
        o = { fmt: c.fmt, font: c.font, fill: pf };
      if (c.code) {
        o.fill = EDIT;
        o.fmt = '@';
        const typed = l.typed && l.typed[c.code === 'ce' ? 'cec' : c.code];
        if (typed) v = l.eff[c.code];
        else {
          const L = colL(coding.C[c.code]);
          v = f(
            `IFERROR(INDEX(Coding!$${L}$${coding.R1}:$${L}$${coding.RZ},MATCH($${colL(H1)}${r},Coding!$${colL(coding.H1)}$${coding.R1}:$${colL(coding.H1)}$${coding.RZ},0))&"","")`,
            l.eff[c.code]
          );
        }
      } else v = c.period && c.h === 'Period' && !l.counted ? 'Pending' : c.v(l);
      put(ws, r, j + 1, v, o);
    });
    [l.no, l.id, l.pk].forEach((v, j) => put(ws, r, H1 + j, v));
    if (slim) slim.row(r);
  });
  widths(
    ws,
    cols.map((c) => c.w)
  );
  hidden.forEach((h, j) => (ws.getColumn(H1 + j).hidden = true));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: RZ, column: cols.length } };
  ws.getCell(1, 1).note = 'Sorted by period, one colour per period. Pending = not in CJI3 yet or after the cut date (never in To date).';
  // the ranges every formula uses
  const name = (col, n) => col && wb.definedNames.add(`Data!$${colL(col)}$${R1}:$${colL(col)}$${RZ}`, n);
  name(
    colOf((c) => c.amt),
    'D_Amt'
  );
  name(
    colOf((c) => c.code === 'pkg'),
    'D_PKG'
  );
  name(
    colOf((c) => c.code === 'mnl'),
    'D_MNL'
  );
  name(
    colOf((c) => c.code === 'ce'),
    'D_CE'
  );
  name(H1, 'D_No');
  name(H1 + 2, 'D_PK');
  name(
    colOf((c) => c.qty),
    'D_Qty'
  );
  // typed over = orange
  for (const c of cols.map((x, j) => [x, j + 1]).filter(([x]) => x.code)) {
    const L = colL(c[1]);
    ws.getCell(1, c[1]).note = 'Comes from the Coding sheet. Type over a cell only for a line that differs: it turns orange and wins.';
    ws.addConditionalFormatting({
      ref: `${L}${R1}:${L}${RZ}`,
      rules: [
        {
          type: 'expression',
          priority: 1,
          formulae: [`AND(NOT(_xlfn.ISFORMULA(${L}${R1})),LEN(${L}${R1})>0,$${colL(H1)}${R1}<>"")`],
          style: { fill: cfFill('F4B183') },
        },
      ],
    });
    const list = lists[c[0].code];
    if (list) ws.dataValidations.add(`${L}${R1}:${L}${RZ}`, { type: 'list', allowBlank: true, formulae: [list], showErrorMessage: false });
  }
  return { ws };
}

// ------------------------------------------------------------------ Lists, Mapping
function listsSheet(wb, T) {
  const ws = sheet(wb, 'Lists', 'work');
  title(
    ws,
    'Code lists',
    'The pick lists of the code cells. Add a new code here (with its name) or just type it – it joins the list next month.'
  );
  const spare = 15;
  const block = (col, label, rows) => {
    head(ws, 4, col, [label, 'Name']);
    rows.forEach(([c, n], i) => {
      put(ws, 5 + i, col, c, { fill: EDIT });
      put(ws, 5 + i, col + 1, n, { fill: EDIT });
    });
    return `Lists!$${colL(col)}$5:$${colL(col)}$${4 + rows.length}`;
  };
  const pad = (a, name) => a.map((c) => [c, name(c)]).concat(Array.from({ length: spare }, () => ['', '']));
  const out = {
    pkg: block(
      1,
      'PKG',
      pad(T.lists.pkg, (c) => T.names.pkg[c] || '')
    ),
    mnl: block(4, 'MNL', MNL),
    ce: block(
      7,
      'Cost element',
      pad(T.lists.ce, (c) => T.names.ce[c] || CE_NAMES[c] || '')
    ),
  };
  widths(ws, [14, 30, 3, 9, 20, 3, 14, 40]);
  return out;
}
const mapOf = (T, file) => (file.id === 'orders' ? T.chargeMap : T.map);
function mappingSheet(wb, T, file) {
  const ws = sheet(wb, 'Mapping', 'work', 5),
    orders = file.id === 'orders',
    list = mapOf(T, file);
  title(
    ws,
    orders ? 'Mapping: ZINTC1 charge type → cost element code' : 'Mapping: SAP cost element → cost element code',
    orders
      ? 'Generator, loader … orders are pre-coded from this list. Change a code here: the Coding rows follow at once. Empty = by the SAP cost element.'
      : 'Indirect cost is pre-coded from this list. Change a code here: the G&A rows follow at once; Orders and Assets follow when the Tool reads this file.'
  );
  head(
    ws,
    5,
    1,
    [orders ? 'Charge code' : 'SAP cost element', orders ? 'Charge type (ZINTC1)' : 'SAP cost element name', 'To date', 'Cost element'],
    (t, i) => (i === 3 ? GOLD : NAVY)
  );
  ws.getRow(5).height = 28;
  list.forEach((m, i) => {
    put(ws, 6 + i, 1, m.gl);
    put(ws, 6 + i, 2, m.name);
    put(ws, 6 + i, 3, m.amt || null, { fmt: NUM.amt });
    put(ws, 6 + i, 4, m.ce, { fill: EDIT });
  });
  for (let i = list.length; i < list.length + 20; i++)
    [1, 2, 3, 4].forEach((c) => put(ws, 6 + i, c, '', { fill: c === 3 ? undefined : EDIT }));
  widths(ws, [16, 40, 18, 14]);
}

// ------------------------------------------------------------------ Summary
function summarySheet(wb, T, file, coding, made) {
  const ws = sheet(wb, 'Summary', 'sum');
  title(ws, `${file.title} – Summary`, `${T.project} · EGP · cut date ${dmy(T.cut)} · report month ${T.repLabel}`);
  ws.getCell('A3').value = `Made ${dmy(made)} by the Cost Register Tool. Type the codes on the Coding sheet – every figure here follows.`;
  ws.getCell('A3').font = font({ size: 9, color: { argb: 'FF' + MUTED } });
  const prev = r2(file.td - file.mo),
    rep = T.repKey;
  const cards = [
    ['Previous (last month)', f(`SUMIFS(D_Amt,D_PK,"<"&${rep})`, prev), NUM.amt],
    [`This month · ${T.repLabel}`, f(`SUMIFS(D_Amt,D_PK,${rep})`, file.mo), NUM.amt],
    ['To date', f(`SUMIFS(D_Amt,D_PK,"<="&${rep})`, file.td), NUM.amt],
    ['Pending – not counted', f(`SUMIFS(D_Amt,D_PK,999999)`, total(file.out)), NUM.amt],
    [
      'Rows to code',
      f(
        `COUNTIF(Coding!$${colL(coding.C.status)}$${coding.R1}:$${colL(coding.C.status)}$${coding.RZ},"* coded")`,
        file.items.filter((o) => statusOf(o) !== 'Coded').length
      ),
      NUM.int,
    ],
    [
      'Coded – share of To date',
      f(
        `IFERROR(SUMIFS(D_Amt,D_PKG,"?*",D_MNL,"?*",D_CE,"?*",D_PK,"<="&${rep})/SUMIFS(D_Amt,D_PK,"<="&${rep}),0)`,
        file.td ? total(file.lines.filter((l) => l.eff.pkg && l.eff.mnl && l.eff.ce)) / file.td : 0
      ),
      NUM.pct,
    ],
  ];
  cards.forEach(([label, v, fmt], i) => {
    head(ws, 5, i + 1, [label], () => (i === 1 ? GOLD : NAVY));
    put(ws, 6, i + 1, v, {
      fmt,
      fill: i === 1 ? CUR : undefined,
      font: { size: 14, bold: true, color: { argb: 'FF' + NAVY } },
      align: 'center',
    });
  });
  ws.getRow(5).height = 30;
  let r = 8;
  const section = (t, note) => {
    ws.getCell(r, 1).value = t;
    ws.getCell(r, 1).font = font({ size: 12, bold: true, color: { argb: 'FF' + NAVY } });
    if (note) {
      ws.getCell(r, 3).value = note;
      ws.getCell(r, 3).font = font({ size: 9, italic: true, color: { argb: 'FF' + MUTED } });
    }
    r++;
  };
  // 1. per month
  section('1. Cost per month');
  head(ws, r, 1, ['Month', 'Amount', 'Cumulative', 'Lines']);
  const m0 = r + 1;
  let cum = 0;
  const periods = periodsOf(file.lines, T.repKey, T.roll);
  for (const p of periods) {
    r++;
    const ls = file.lines.filter(p.has),
      a = total(ls);
    cum = r2(cum + a);
    const cur = p.pk === rep;
    put(ws, r, 1, p.py ? PREVIOUS : ls[0].period, { fill: cur ? CUR : undefined, font: { bold: cur } });
    put(ws, r, 2, f(`SUMIFS(D_Amt,D_PK,${p.crit})`, a), { fmt: NUM.amt, fill: cur ? CUR : undefined, font: { bold: cur } });
    put(ws, r, 3, f(`SUM($B$${m0}:B${r})`, cum), { fmt: NUM.amt });
    put(ws, r, 4, f(`COUNTIFS(D_PK,${p.crit})`, ls.length), { fmt: NUM.int });
  }
  if (periods.length) {
    r++;
    put(ws, r, 1, 'Total', { fill: LIGHT, font: { bold: true } });
    put(ws, r, 2, f(`SUM(B${m0}:B${r - 1})`, file.td), { fmt: NUM.amt, fill: LIGHT, font: { bold: true } });
    put(ws, r, 3, '', { fill: LIGHT });
    put(ws, r, 4, f(`SUM(D${m0}:D${r - 1})`, file.lines.length), { fmt: NUM.int, fill: LIGHT, font: { bold: true } });
  }
  r += 2;
  // 2. by PKG, live
  section('2. Cost by PKG', 'live – follows the codes on the Coding and Data sheets');
  head(ws, r, 1, ['PKG', 'Previous', 'This month', 'To date', '% of to date']);
  const d0 = r + 1,
    nList = Math.max(12, coding.pkgs.length + 8);
  const byPkg = (pred) => ({
    prev: total(file.lines.filter((l) => pred(l) && l.pk < rep)),
    mo: total(file.lines.filter((l) => pred(l) && l.pk === rep)),
    td: total(file.lines.filter(pred)),
  });
  const row3 = (label, vals, formulas, opt = {}) => {
    r++;
    put(ws, r, 1, label, { font: opt.font, fill: opt.fill });
    ['prev', 'mo', 'td'].forEach((k, i) => put(ws, r, 2 + i, f(formulas[i], vals[k]), { fmt: NUM.amt, fill: opt.fill, font: opt.font }));
    put(ws, r, 5, '', { fmt: NUM.pct, fill: opt.fill });
  };
  const crit = [`"<"&${rep}`, `${rep}`, `"<="&${rep}`];
  // one row per PKG typed on the Coding sheet, in the order they appear there – it fills itself while the team types
  const pCol = `Coding!$${colL(coding.C.pkg)}$${coding.R1}:$${colL(coding.C.pkg)}$${coding.RZ}`,
    qCol = `Coding!$${colL(coding.H1 + 6)}$${coding.R1}:$${colL(coding.H1 + 6)}$${coding.RZ}`;
  for (let i = 1; i <= nList; i++) {
    const code = coding.pkgs[i - 1] || '',
      at = `$A${r + 1}`;
    row3(
      f(`IFERROR(INDEX(${pCol},MATCH(${i},${qCol},0))&"","")`, code),
      code ? byPkg((l) => String(l.eff.pkg).toLowerCase() === String(code).toLowerCase()) : { prev: '', mo: '', td: '' },
      crit.map((c) => `IF(${at}="","",SUMIFS(D_Amt,D_PKG,${at},D_PK,${c}))`)
    );
    for (let k = 1; k <= 5; k++) {
      const cell = ws.getCell(r, k);
      cell.border = {};
    }
  }
  // the empty rows stay blank until a code arrives
  ws.addConditionalFormatting({
    ref: `A${d0}:E${r}`,
    rules: [{ type: 'expression', priority: 1, formulae: [`$A${d0}<>""`], style: { border: box } }],
  });
  const listed = new Set(coding.pkgs.map((c) => String(c).toLowerCase()));
  const col = (i) => colL(2 + i);
  const listEnd = r;
  row3(
    'Other codes (typed on Data lines only)',
    byPkg((l) => l.eff.pkg && !listed.has(String(l.eff.pkg).toLowerCase())),
    crit.map((c, i) => `SUMIFS(D_Amt,D_PKG,"?*",D_PK,${c})-SUM(${col(i)}${d0}:${col(i)}${listEnd})`),
    { font: { italic: true, color: { argb: 'FF' + MUTED } } }
  );
  row3(
    'Not coded',
    byPkg((l) => !l.eff.pkg),
    crit.map((c) => `SUMIFS(D_Amt,D_PK,${c})-SUMIFS(D_Amt,D_PKG,"?*",D_PK,${c})`),
    { font: { italic: true, color: { argb: 'FF9C3D00' } } }
  );
  row3(
    'Total',
    byPkg(() => true),
    crit.map((c) => `SUMIFS(D_Amt,D_PK,${c})`),
    { fill: LIGHT, font: { bold: true } }
  );
  for (let k = d0; k <= r; k++) {
    const c = ws.getCell(k, 5),
      td = ws.getCell(k, 4).value;
    c.value = f(`IFERROR(IF(D${k}="","",D${k}/$D$${r}),"")`, td && typeof td.result === 'number' && file.td ? td.result / file.td : '');
  }
  r += 2;
  // 3. by the file's own grouping, in the colours of the Coding sheet
  const label = file.id === 'orders' ? 'Order type' : 'Group',
    g = coding.groups;
  section(`3. Cost by ${label.toLowerCase()}`);
  const rows = g.list.map((k) => {
    const ls = file.items.filter((o) => g.name(o) === k),
      sum = (key) => total(ls.map((o) => ({ amt: o[key] })));
    return { k, td: sum('td'), mo: sum('mo'), prev: r2(sum('td') - sum('mo')) };
  });
  table(
    ws,
    r,
    [
      { h: label, v: (x) => x.k, fill: (x) => g.colour(x.k, true) },
      { h: 'Previous', v: (x) => x.prev, fmt: NUM.amt, total: true },
      { h: 'This month', v: (x) => x.mo, fmt: NUM.amt, total: true, fill: () => CUR },
      { h: 'To date', v: (x) => x.td, fmt: NUM.amt, total: true },
    ],
    rows,
    { total: true }
  );
  widths(ws, [34, 18, 18, 18, 18, 16]);
}

// ------------------------------------------------------------------ Summary by group and per Month: Qty · Rate · Amount blocks
function blockSheet(wb, T, file, coding, name, title1, blocks) {
  const ws = wb.addWorksheet(name, { properties: { tabColor: { argb: 'FF' + TAB.sum } }, views: [{ showGridLines: false }] });
  title(ws, title1, `${T.project} · cut date ${dmy(T.cut)} · EGP · CJI3 · + / − on the left folds a group`);
  const g = coding.groups;
  const ids = codingCols(T, file).filter((c) =>
    ['Group', 'Order type', 'SAP cost element', 'SAP cost element name', 'Order', 'Order name', 'Charge type (ZINTC1)', 'Name'].includes(
      c.h
    )
  );
  const rowOf = new Map(g.items.map((o, i) => [o.key, coding.R1 + i]));
  const cols = ids.map((c, i) => ({
    h: c.h,
    w: c.w,
    v: (o) => (i ? c.v(o) : g.name(o)),
    hv: i ? null : (d) => d.group,
    fill: i < 2 ? (o) => g.colour(g.name(o), i === 0) : null,
  }));
  for (const c of ['pkg', 'mnl', 'ce']) {
    const L = colL(coding.C[c]);
    cols.push({
      h: c === 'pkg' ? 'PKG' : c === 'mnl' ? 'MNL' : 'Cost element',
      w: c === 'ce' ? 12 : 9,
      hl: 'code',
      v: (o, n) => (n ? f(`Coding!$${L}$${rowOf.get(o.key)}&""`, o[c]) : o[c]),
    });
  }
  // the column letters are needed by the rate formulas
  let at = cols.length;
  const counted = new Map(file.items.map((o) => [o.key, o.lines.filter((l) => l.counted)]));
  for (const b of blocks) {
    const [q, rt, a] = [at + 1, at + 2, at + 3].map(colL);
    at += 3;
    const sum = (o, key) => r2(counted.get(o.key).reduce((s, l) => s + (b.has(l) ? l[key] || 0 : 0), 0));
    const live = (o, range) => `SUMIFS(${range},D_No,${o.no},D_PK,${b.crit})`;
    const hl = b.current ? 'cur' : null;
    // a closed month without a line of this item: its 0 is written as it is, not as a formula that can only give 0
    const quiet = (o) => b.closed && !counted.get(o.key).some((l) => b.has(l));
    cols.push(
      {
        group: b.label,
        h: 'Qty',
        w: 11,
        hl,
        bl: true,
        fmt: NUM.qty,
        v: (o, n) => (n && !quiet(o) ? f(live(o, 'D_Qty'), sum(o, 'qty')) : sum(o, 'qty')),
      },
      {
        group: b.label,
        h: 'Rate',
        w: 10,
        hl,
        fmt: NUM.rate,
        v: (o, n) => {
          const qty = sum(o, 'qty'),
            x = Math.abs(qty) > 1e-9 ? sum(o, 'amt') / qty : '';
          return n && !quiet(o) ? f(`IF(ABS(N(${q}${n}))<0.000001,"",${a}${n}/${q}${n})`, x) : x;
        },
      },
      {
        group: b.label,
        h: 'Amount',
        w: 14,
        hl,
        fmt: NUM.amt,
        sum: true,
        v: (o, n) => (n && !quiet(o) ? f(live(o, 'D_Amt'), sum(o, 'amt')) : sum(o, 'amt')),
      }
    );
  }
  const entries = [];
  for (const k of g.list) {
    const ls = g.items.filter((o) => g.name(o) === k);
    entries.push({ hdr: true, lvl: 0, d: { group: k } });
    for (const o of ls) entries.push({ lvl: 1, d: o });
  }
  theirTable(ws, cols, entries, {
    top: 3,
    freezeCol: 2,
    totalLabelCol: 2,
    totalLabel: `TOTAL · ${g.items.length.toLocaleString('en-US')} rows · follows the filter`,
    hdrStyle: (e) => ({ fill: g.colour(e.d.group, true) }),
  });
}
function summaryAndMonths(wb, T, file, coding) {
  const k = T.repKey,
    block = (label, crit, has, current) => ({ label, crit, has, current });
  const name = file.id === 'ga' ? 'G&A Summary' : file.id === 'orders' ? 'Order Summary' : 'Asset Summary';
  blockSheet(wb, T, file, coding, name, `${name} – cost by ${file.id === 'orders' ? 'order type' : 'group'}: qty · rate · amount`, [
    block('Previous (last month)', `"<"&${k}`, (l) => l.pk < k),
    block(`This month · ${T.repLabel}`, k, (l) => l.pk === k, true),
    block('To date', `"<="&${k}`, (l) => l.pk <= k),
  ]);
  const periods = periodsOf(file.lines, T.repKey, T.roll),
    label = new Map(file.lines.map((l) => [l.pk, l.period]));
  blockSheet(wb, T, file, coding, 'per Month', 'Per Month – qty · rate · amount', [
    ...periods.map((p) => {
      const name = p.py ? PREVIOUS : p.pk ? `${MON[(p.pk % 100) - 1]}-${String(Math.floor(p.pk / 100)).slice(2)}` : label.get(p.pk);
      return { ...block(name, p.crit, p.has, p.pk === k), closed: p.py || p.pk < k };
    }),
    block('To date', `"<="&${k}`, (l) => l.pk <= k),
  ]);
}

// ------------------------------------------------------------------ Checks, Changes, Notes
function checksSheet(wb, T, file, coding) {
  const ws = sheet(wb, 'Checks', 'check');
  title(ws, 'Checks', `${T.project} · cut date ${dmy(T.cut)}`);
  head(ws, 4, 1, ['Check', 'Value']);
  const L = colL(coding.C.status);
  const adj = r2(file.added - file.taken);
  const rows = [
    ['Lines counted (up to the report month)', f(`COUNTIF(D_PK,"<="&${T.repKey})`, file.lines.length), NUM.int],
    ['Their amount', f(`SUMIFS(D_Amt,D_PK,"<="&${T.repKey})`, file.td), NUM.amt],
    ['The same lines in CJI3', file.cji, NUM.amt],
    ...(adj ? [['Added (+) / taken out (−) on Adjust', adj, NUM.amt]] : []),
    ['Difference to CJI3 (must be 0)', f(adj ? 'ROUND(B6-B7-B8,2)' : 'ROUND(B6-B7,2)', r2(file.td - file.cji - adj)), NUM.chk],
    ['Rows on the Coding sheet', file.items.length, NUM.int],
    [
      'Rows still to code',
      f(`COUNTIF(Coding!$${L}$${coding.R1}:$${L}$${coding.RZ},"* coded")`, file.items.filter((o) => statusOf(o) !== 'Coded').length),
      NUM.int,
    ],
    ['Lines shown but not counted (pending)', file.out.length, NUM.int],
    ['Their amount', f('SUMIFS(D_Amt,D_PK,999999)', total(file.out)), NUM.amt],
  ];
  rows.forEach(([label, v, fmt], i) => {
    put(ws, 5 + i, 1, label);
    put(ws, 5 + i, 2, v, { fmt, font: { bold: true } });
  });
  widths(ws, [46, 18]);
}

// Summary and Data need the Lists and Coding layout first, so the sheets are written in that order and the tabs sorted after
function build(wb, T, file, made) {
  const lists = listsSheet(wb, T);
  const coding = codingSheet(wb, T, file, lists);
  dataSheet(wb, T, file, coding, lists);
  summarySheet(wb, T, file, coding, made);
  summaryAndMonths(wb, T, file, coding);
  if (file.id === 'ga' || file.id === 'orders') mappingSheet(wb, T, file);
  checksSheet(wb, T, file, coding);
  const info = wb.addWorksheet('_tool', { state: 'veryHidden' });
  [
    ['kind', 'team-file'],
    ['file', file.id],
    ['project', T.project],
    ['cut', T.cut],
    ['made', made],
    ['format', 2],
  ].forEach(([k, v]) => info.addRow([k, v]));
  const ORDER = [
    'Summary',
    'Coding',
    'Lists',
    'Mapping',
    'G&A Summary',
    'Order Summary',
    'Asset Summary',
    'per Month',
    'Checks',
    'Data',
    '_tool',
  ];
  wb.worksheets
    .slice()
    .sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
    .forEach((ws, i) => (ws.orderNo = i + 1));
  return wb;
}

function teamBooks(ExcelJS, P, opt = {}) {
  const T = teamData(P);
  T.lean = !!opt.lean; // Data sheets written as text: far less memory (src/lean.js)
  const made = opt.made || new Date().toISOString().slice(0, 10);
  return T.files
    .filter((file) => !opt.ids || opt.ids.includes(file.id))
    .map((file) => {
      // Material and Subcontractors: the owner's own report workbooks; the other three share their look
      const make = () => {
        const w =
          file.id === 'material'
            ? materialBook(ExcelJS, T, file, made)
            : file.id === 'subs'
              ? subsBook(ExcelJS, T, file, made)
              : build(Object.assign(new ExcelJS.Workbook(), { leanOn: T.lean }), T, file, made);
        w.creator = 'Cost Register Tool';
        return w;
      };
      // the workbook is made when asked for and can be let go once saved: five at once is too much for a big project
      let wb = null;
      return {
        id: file.id,
        name: file.name,
        fileName: `${T.project} ${file.name} ${T.repLabel}.xlsx`,
        data: file,
        get wb() {
          return wb || (wb = make());
        },
        free: () => (wb = null),
      };
    });
}

// the same look for the combined report (src/report.js)
const kit = { sheet, title, head, put, widths, font, NUM, day, dmy, f, NAVY, GOLD, LIGHT, CUR, MUTED, MNL };
module.exports = { FILES, teamData, teamBooks, kit };
