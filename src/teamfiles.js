'use strict';
// The five team files (owner, 25 Dec 2026): Material, Subcontractors, G&A, Orders, Assets – one coding file per team, formatted
// like the owner's material and subcontractor reports. A team codes on the Coding sheet (one row per item); a Data line is coded
// on its own only when it differs. An untouched Data code cell is a formula to its item on Coding; a typed value has no formula,
// turns orange and wins. Hidden columns (item no., line id, period key, item key, defaults) are what the Tool reads back.
//   teamData(P)                  P = prepare() → the five files as plain rows (what the tests check)
//   teamBooks(ExcelJS, P, opt)   → [{ id, name, fileName, wb }]  (opt.ids: only these files)
const { r2, colL, ymLabel, MON } = require('./util');
const { applyCodes } = require('./codes');
const { grpLabel, divLabel, famLabel } = require('./groups');
const { IND_GL, EQ_GL, eqCode, glMap, CE_NAMES } = require('./indirect');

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

  const line = (l, bucket) => {
    const z = String(l.source || '').startsWith('ZINTC1'),
      cert = bucket === 'Subcontractor' && progBy.has(l.id),
      prog = cert ? progBy.get(l.id) : null,
      cji = cert && l.doc ? biggest(byRef.get(l.doc)) : z && !l.uns ? biggest(byOrder.get(l.order + '|' + l.ym)) : null,
      counted = !l.uns && l.per !== 'Pending';
    return {
      ...l,
      bucket,
      counted,
      why: l.uns ? l.source : counted ? '' : 'After cut date',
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
      item: z ? l.name : l.cen,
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
          ce = gl === EQ_GL ? eqCode(big.item + ' ' + (big.actDesc || '') + ' ' + (big.orderName || '')) : gl2ce.get(gl) || '';
        o.gl = gl;
        if (ce) {
          o.def.pkg = 'Indirect';
          o.def.ce = ce;
          o.mapped = bucket === 'G&A' && gl !== EQ_GL && !o.pkg && !o.ce;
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
  const map = [...gls]
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([gl, amt]) => ({ gl, name: glName.get(gl) || '', amt, ce: gl2ce.get(gl) || '' }));
  for (const [gl, ce] of gl2ce) if (!gls.has(gl)) map.push({ gl, name: glName.get(gl) || '', amt: 0, ce });

  return {
    project: (P.project || '').toString(),
    cut,
    repKey,
    repLabel: ymLabel(repMonth),
    months,
    files,
    lists: { pkg: used('pkg'), ce: used('ce') },
    names,
    map,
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
  TOCODE = 'FCE4D6',
  MUTED = '595959',
  GRID = 'BFBFBF';
const TAB = { sum: NAVY, work: 'FFC000', month: '2E7D6B', check: 'BFBFBF' };
const PERIOD = ['FFF2CC', 'DDEBF7', 'E2EFDA', 'FCE4D6', 'E4DFEC', 'D9F2F2', 'F8D7E3', 'EAF0D6'];
const NUM = {
  amt: '#,##0;[Red]-#,##0;"-"',
  qty: '#,##0.00;[Red]-#,##0.00;"-"',
  rate: '#,##0.00;[Red]-#,##0.00;""',
  int: '#,##0;-#,##0;"-"',
  date: 'dd-mmm-yy',
  pct: '0.0%;[Red]-0.0%;"-"',
  chk: '[Red]#,##0.00;[Red]-#,##0.00;"✔ 0"',
};
const font = (o) => ({ name: 'Arial', size: 10, ...o });
const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
const cfFill = (c) => ({ type: 'pattern', pattern: 'solid', bgColor: { argb: 'FF' + c } });
const thin = { style: 'thin', color: { argb: 'FF' + GRID } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const day = (iso) => (iso ? new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))) : null);
const f = (formula, result) => ({ formula, result });
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}-${MON[+iso.slice(5, 7) - 1]}-${iso.slice(0, 4)}` : '');

function sheet(wb, name, tab, freeze = 0) {
  const ws = wb.addWorksheet(name, {
    properties: { tabColor: { argb: 'FF' + TAB[tab] } },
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
    id('Status', 10, null, { status: true }),
  ];
  const qty = [id('Qty to date', 12, null, { sum: 'qty' }), id('Rate', 11, null, { rate: true })];
  const money = [
    id('To date', 13, null, { sum: 'td' }),
    id(`This month ${T.repLabel}`, 13, null, { sum: 'mo' }),
    id('New', 6, (o) => (o.isNew ? 'New' : '')),
  ];
  const texts = (a, b) => [id('Header text', 18, (o) => o.big[a]), id('Name', 22, (o) => o.big[b])];
  const count = id('Lines count', 7, (o) => o.lines.length, { fmt: NUM.int });
  if (file.id === 'material')
    return [
      id('Family', 15, (o) => famLabel(o.group)),
      id('Division', 18, (o) => divLabel(o.group)),
      id('Material group', 29, (o) => grpLabel(o.group)),
      id('Material', 11, (o) => o.k),
      id('Description', 36, (o) => o.vals[4]),
      id('Unit', 6, (o) => o.vals[5]),
      ...wbs,
      ...texts('headerText', 'lineName'),
      count,
      ...codes,
      ...qty,
      ...money,
    ];
  if (file.id === 'subs') {
    const ded = (o) => o.bucket === 'Subcontractor deductions';
    const sup = (o) => most(o.ref, (l) => l.subName);
    const dates = (o) =>
      o.ref
        .map((l) => l.cdate)
        .filter(Boolean)
        .sort();
    return [
      id('Type of works', 26, (o) => (ded(o) ? 'Sub. deductions' : String(o.vals[0]).replace(/^~ /, ''))),
      id('Service', 10, (o) => (ded(o) ? '' : o.vals[1])),
      id('Description', 38, (o) => (ded(o) ? o.vals[0] : o.vals[2])),
      id('Unit', 6, (o) => (ded(o) ? '' : o.vals[3])),
      id('Main subcontractor', 24, (o) => sup(o).v),
      id('Sub. count', 7, (o) => sup(o).n, { fmt: NUM.int }),
      ...wbs,
      id('PO count', 7, (o) => most(o.ref, (l) => l.po).n, { fmt: NUM.int }),
      id('Certificate text', 22, (o) => o.big.certText),
      id('DIV', 10, null, { code: 'div' }),
      ...codes,
      ...qty,
      ...money,
      id('First certified', 10, (o) => day(dates(o)[0]), { fmt: NUM.date }),
      id('Last certified', 10, (o) => day(dates(o).slice(-1)[0]), { fmt: NUM.date }),
    ];
  }
  if (file.id === 'orders')
    return [
      id('Order type', 22, (o) => o.headLabel),
      id('Order', 11, (o) => o.big.order),
      id('Order name', 30, (o) => o.big.orderName),
      id('Main item', 22, (o) => most(o.ref, (l) => l.item).v),
      id('Item count', 7, (o) => most(o.ref, (l) => l.item).n, { fmt: NUM.int }),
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
function codingSheet(wb, T, file, lists) {
  const ws = sheet(wb, 'Coding', 'work', 5),
    cols = codingCols(T, file),
    items = file.items,
    N = items.length,
    R1 = 6,
    RZ = R1 + Math.max(N, 1) - 1;
  const at = (pred) => cols.findIndex(pred) + 1;
  const C = {};
  for (const c of ['div', 'pkg', 'mnl', 'ce']) C[c] = at((x) => x.code === c);
  C.status = at((x) => x.status);
  C.gl = at((x) => x.gl);
  const hidden = ['No.', 'Key', 'Default PKG', 'Default MNL', 'Default CE', 'Default DIV', 'PKG seq'],
    H1 = cols.length + 1;
  title(
    ws,
    `${file.title} – Coding`,
    `One row per item: type the codes in the yellow cells. Orange = still empty. Every line of the item follows on Data.`
  );
  const rng = (col) => `$${colL(col)}$${R1}:$${colL(col)}$${RZ}`;
  const toCode = items.filter((o) => !(o.pkg && o.mnl && o.ce)).length;
  put(ws, 3, 1, 'To code', { fill: GOLD, font: { bold: true, color: { argb: 'FFFFFFFF' } } });
  put(ws, 3, 2, f(`COUNTIF(${rng(C.status)},"To code")`, toCode), {
    fmt: '#,##0',
    fill: TOCODE,
    font: { bold: true, size: 12, color: { argb: 'FF' + NAVY } },
  });
  put(ws, 3, 3, `of ${N.toLocaleString('en-US')} rows`, { font: { color: { argb: 'FF' + MUTED } } });
  head(
    ws,
    5,
    1,
    cols.map((c) => c.h),
    (t, i) => (cols[i].code ? GOLD : NAVY)
  );
  head(ws, 5, H1, hidden);
  ws.getRow(5).height = 30;
  const seen = new Map();
  const tdCol = at((x) => x.sum === 'td'),
    qtyCol = at((x) => x.sum === 'qty');
  items.forEach((o, i) => {
    const r = R1 + i;
    cols.forEach((c, j) => {
      let v,
        o2 = { fmt: c.fmt };
      if (c.code) {
        o2.fill = EDIT;
        o2.fmt = '@';
        v = o[c.code];
        if (o.mapped && c.code === 'ce')
          v = f(`IFERROR(VLOOKUP($${colL(C.gl)}${r},Mapping!$A$6:$D$${5 + T.map.length + 20},4,FALSE)&"","")`, o.ce);
        if (o.mapped && c.code === 'pkg') v = f(`IF(${colL(C.ce)}${r}="","","Indirect")`, o.pkg);
      } else if (c.status)
        v = f(
          `IF(AND(${colL(C.pkg)}${r}<>"",${colL(C.mnl)}${r}<>"",${colL(C.ce)}${r}<>""),"Coded","To code")`,
          o.pkg && o.mnl && o.ce ? 'Coded' : 'To code'
        );
      else if (c.sum) {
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
      put(ws, r, j + 1, v, o2);
    });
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
      f(`IF(OR(${P}${r}="",COUNTIF(${P}$${R1}:${P}${r},${P}${r})>1),"",MAX(${Q}$5:${Q}${r - 1})+1)`, first ? seen.size : '')
    );
  });
  widths(
    ws,
    cols.map((c) => c.w)
  );
  hidden.forEach((h, j) => (ws.getColumn(H1 + j).hidden = true));
  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: RZ, column: cols.length } };
  // pick lists (a new code can still be typed) and the colours of an empty code
  const dv = (ref) => ({ type: 'list', allowBlank: true, formulae: [ref], showErrorMessage: false });
  if (N) {
    ws.dataValidations.add(`${colL(C.pkg)}${R1}:${colL(C.pkg)}${RZ}`, dv(lists.pkg));
    ws.dataValidations.add(`${colL(C.mnl)}${R1}:${colL(C.mnl)}${RZ}`, dv(lists.mnl));
    ws.dataValidations.add(`${colL(C.ce)}${R1}:${colL(C.ce)}${RZ}`, dv(lists.ce));
    for (const col of [C.pkg, C.mnl, C.ce])
      ws.addConditionalFormatting({
        ref: `${colL(col)}${R1}:${colL(col)}${RZ}`,
        rules: [{ type: 'expression', priority: 1, formulae: [`LEN(${colL(col)}${R1})=0`], style: { fill: cfFill(EMPTY) } }],
      });
    ws.addConditionalFormatting({
      ref: `${colL(C.status)}${R1}:${colL(C.status)}${RZ}`,
      rules: [{ type: 'expression', priority: 2, formulae: [`${colL(C.status)}${R1}="To code"`], style: { fill: cfFill(TOCODE) } }],
    });
  }
  return { ws, C, R1, RZ, H1, N, pkgs: [...seen.values()] };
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
  if (file.id === 'material')
    return [
      period,
      date,
      t('Material', 11, 'mat'),
      t('Material description', 34, 'matDesc'),
      ...wbs,
      t('Header text', 16, 'headerText'),
      t('Name', 20, 'lineName'),
      t('Order', 11, 'order'),
      t('Order name', 22, 'orderName'),
      ...codes,
      ...nums,
      ...sapCe,
      t('Offsetting account', 22, 'offset'),
      t('Document', 13, 'docNo'),
      t('Document type', 8, 'docType'),
      t('Purchasing document', 13, 'po'),
    ];
  if (file.id === 'subs')
    return [
      period,
      date,
      { h: 'Certificate date', w: 11, v: (l) => day(l.cdate), fmt: NUM.date },
      t('Subcontractor', 24, 'subName'),
      t('PO', 11, 'po'),
      t('Certificate', 8, 'cert'),
      { h: 'Type of works', w: 24, v: (l) => (l.bucket === 'Subcontractor' ? l.tow : 'Sub. deductions') },
      { h: 'Service', w: 9, v: (l) => (String(l.svc || '').startsWith('(') ? '' : l.svc) },
      { h: 'Description', w: 34, v: (l) => (l.bucket === 'Subcontractor' ? l.desc : l.dedDesc || l.cen) },
      ...wbs,
      t('Certificate text', 20, 'certText'),
      t('Header text', 16, 'headerText'),
      t('Name', 20, 'lineName'),
      { h: 'Source', w: 15, v: (l) => l.source || (l.bucket === 'Subcontractor' ? 'CJI3' : 'Sub. deduction') },
      { h: 'DIV', w: 10, code: 'div' },
      ...codes,
      ...nums,
      ...sapCe,
      t('Document', 13, 'docNo'),
      t('Document type', 8, 'docType'),
      t('Entry sheet', 12, 'entry'),
      t('Contract type', 8, 'ctype'),
      t('Tax code', 7, 'tax'),
      { h: 'VAT', w: 11, v: (l) => l.vat || null, fmt: NUM.amt },
      t('Progress %', 9, 'progress'),
      t('Vendor code', 11, 'vendor'),
    ];
  if (file.id === 'orders')
    return [
      period,
      date,
      { h: 'Service month', w: 9, v: (l) => (l.svcYm ? ymLabel(l.svcYm) : '') },
      t('Order', 11, 'order'),
      t('Order name', 28, 'orderName'),
      { h: 'Order type', w: 20, v: (l) => l.zgrp || '' },
      t('Item', 20, 'item'),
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
    nums[3],
    t('Document', 13, 'docNo'),
    t('Document type', 8, 'docType'),
    t('Reference document', 13, 'refDoc'),
    t('Purchasing document', 13, 'po'),
  ];
}
function dataSheet(wb, T, file, coding, lists) {
  const ws = sheet(wb, 'Data', 'work', 4),
    cols = dataCols(T, file),
    H1 = cols.length + 1,
    hidden = ['No.', 'Line id', 'Period key'],
    R1 = 5,
    N = file.lines.length,
    RZ = R1 + Math.max(N, 1) - 1;
  title(
    ws,
    `${file.title} – Data`,
    'Every line, by period. Codes come from the Coding sheet; type over a cell only for a line that differs (it turns orange and wins).'
  );
  head(
    ws,
    4,
    1,
    cols.map((c) => c.h),
    (x, i) => (cols[i].code ? GOLD : NAVY)
  );
  head(ws, 4, H1, hidden);
  ws.getRow(4).height = 30;
  const colOf = (pred) => cols.findIndex(pred) + 1;
  const pks = [...new Set(file.lines.map((l) => l.pk))];
  const colour = (l) => (l.counted ? (l.pk ? PERIOD[pks.indexOf(l.pk) % PERIOD.length] : 'EDEDED') : 'EDEDED');
  const codeOf = (l, c) => (c === 'div' ? coding.items[l.no - 1].div : l.eff[c]);
  const lineRow = (l, r) => {
    cols.forEach((c, j) => {
      let v,
        o = { fmt: c.fmt, font: c.font };
      if (c.code) {
        o.fill = EDIT;
        o.fmt = '@';
        const typed = c.code !== 'div' && l.typed && l.typed[c.code === 'ce' ? 'cec' : c.code];
        if (typed) v = l.eff[c.code];
        else {
          const L = colL(coding.C[c.code]);
          v = f(
            `IFERROR(INDEX(Coding!$${L}$${coding.R1}:$${L}$${coding.RZ},MATCH($${colL(H1)}${r},Coding!$${colL(coding.H1)}$${coding.R1}:$${colL(coding.H1)}$${coding.RZ},0))&"","")`,
            codeOf(l, c.code)
          );
        }
      } else v = c.v(l);
      if (c.period) o.fill = colour(l);
      put(ws, r, j + 1, v, o);
    });
    [l.no, l.id, l.pk].forEach((v, j) => put(ws, r, H1 + j, v));
  };
  file.lines.forEach((l, i) => lineRow(l, R1 + i));
  let r = RZ + 1;
  const amt = colOf((c) => c.amt);
  cols.forEach((c, j) => {
    const L = colL(j + 1),
      v = j === 0 ? 'Total' : j + 1 === amt ? f(`SUM(${L}${R1}:${L}${RZ})`, file.td) : '';
    put(ws, r, j + 1, v, { fill: LIGHT, font: { bold: true }, fmt: j + 1 === amt ? NUM.amt : undefined });
  });
  const totalRow = r;
  if (file.out.length) {
    r += 2;
    ws.getCell(r, 1).value = 'Not in CJI3 yet – shown for follow-up, not counted in the total above';
    ws.getCell(r, 1).font = font({ bold: true, color: { argb: 'FF9C3D00' } });
    r++;
    const srcAt = colOf((c) => c.h === 'Source');
    file.out.forEach((l) => {
      r++;
      lineRow(l, r);
      ws.getCell(r, 1).value = l.why;
      if (srcAt) ws.getCell(r, srcAt).value = l.why;
    });
  }
  widths(
    ws,
    cols.map((c) => c.w)
  );
  hidden.forEach((h, j) => (ws.getColumn(H1 + j).hidden = true));
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: RZ, column: cols.length } };
  // the ranges every formula uses (the counted lines only)
  const name = (col, n) => wb.definedNames.add(`Data!$${colL(col)}$${R1}:$${colL(col)}$${RZ}`, n);
  name(amt, 'D_Amt');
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
  if (colOf((c) => c.qty))
    name(
      colOf((c) => c.qty),
      'D_Qty'
    );
  // typed over = orange
  const last = r;
  for (const c of cols.map((x, j) => [x, j + 1]).filter(([x]) => x.code)) {
    const L = colL(c[1]);
    ws.addConditionalFormatting({
      ref: `${L}${R1}:${L}${last}`,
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
    if (list)
      ws.dataValidations.add(`${L}${R1}:${L}${last}`, { type: 'list', allowBlank: true, formulae: [list], showErrorMessage: false });
  }
  return { ws, totalRow };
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
function mappingSheet(wb, T) {
  const ws = sheet(wb, 'Mapping', 'work', 5);
  title(
    ws,
    'Mapping: SAP cost element → cost element code',
    'Indirect cost is pre-coded from this list. Change a code here: the G&A rows follow at once; Orders and Assets follow when the Tool reads this file.'
  );
  head(ws, 5, 1, ['SAP cost element', 'SAP cost element name', 'To date (G&A, Orders, Assets)', 'Cost element'], (t, i) =>
    i === 3 ? GOLD : NAVY
  );
  ws.getRow(5).height = 28;
  T.map.forEach((m, i) => {
    put(ws, 6 + i, 1, m.gl);
    put(ws, 6 + i, 2, m.name);
    put(ws, 6 + i, 3, m.amt || null, { fmt: NUM.amt });
    put(ws, 6 + i, 4, m.ce, { fill: EDIT });
  });
  for (let i = T.map.length; i < T.map.length + 20; i++)
    [1, 2, 3, 4].forEach((c) => put(ws, 6 + i, c, '', { fill: c === 3 ? undefined : EDIT }));
  widths(ws, [14, 36, 18, 14]);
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
    ['Not counted (not in CJI3 yet)', total(file.out), NUM.amt],
    [
      'Rows to code',
      f(
        `COUNTIF(Coding!$${colL(coding.C.status)}$${coding.R1}:$${colL(coding.C.status)}$${coding.RZ},"To code")`,
        file.items.filter((o) => !(o.pkg && o.mnl && o.ce)).length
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
  const periods = [...new Set(file.lines.map((l) => l.pk))].sort((a, b) => a - b);
  for (const pk of periods) {
    r++;
    const ls = file.lines.filter((l) => l.pk === pk),
      a = total(ls);
    cum = r2(cum + a);
    const cur = pk === rep;
    put(ws, r, 1, ls[0].period, { fill: cur ? CUR : undefined, font: { bold: cur } });
    put(ws, r, 2, f(`SUMIFS(D_Amt,D_PK,${pk})`, a), { fmt: NUM.amt, fill: cur ? CUR : undefined, font: { bold: cur } });
    put(ws, r, 3, f(`SUM($B$${m0}:B${r})`, cum), { fmt: NUM.amt });
    put(ws, r, 4, f(`COUNTIF(D_PK,${pk})`, ls.length), { fmt: NUM.int });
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
  // 3. by the file's own grouping
  const [label, group] =
    file.id === 'material'
      ? ['Division', (o) => divLabel(o.group)]
      : file.id === 'subs'
        ? ['Type of works', (o) => (o.bucket === 'Subcontractor' ? String(o.vals[0]).replace(/^~ /, '') : 'Sub. deductions')]
        : file.id === 'orders'
          ? ['Order type', (o) => o.headLabel]
          : ['Group', (o) => (o.bucket === 'G&A' ? o.vals[0] : GROUP[o.bucket])];
  section(`3. Cost by ${label.toLowerCase()}`);
  const g = new Map();
  for (const o of file.items) {
    const k = group(o) || '–',
      x = g.get(k) || g.set(k, { k, prev: 0, mo: 0, td: 0 }).get(k);
    x.prev = r2(x.prev + o.td - o.mo);
    x.mo = r2(x.mo + o.mo);
    x.td = r2(x.td + o.td);
  }
  const rows = [...g.values()].filter((x) => x.td || x.mo).sort((a, b) => Math.abs(b.td) - Math.abs(a.td));
  table(
    ws,
    r,
    [
      { h: label, v: (x) => x.k },
      { h: 'Previous', v: (x) => x.prev, fmt: NUM.amt, total: true },
      { h: 'This month', v: (x) => x.mo, fmt: NUM.amt, total: true, fill: () => CUR },
      { h: 'To date', v: (x) => x.td, fmt: NUM.amt, total: true },
    ],
    rows,
    { total: true }
  );
  widths(ws, [34, 18, 18, 18, 14, 16]);
}

// ------------------------------------------------------------------ grouped summaries, month by month, registers
// outline table: groups › sub-groups › items with Previous / This month / To date (opens folded to the items)
function groupedSheet(wb, T, name, file, title1, levels, itemCols, items) {
  const ws = sheet(wb, name, 'sum', 4);
  title(ws, `${title1}`, `${T.project} · cut date ${dmy(T.cut)} · + / − on the left folds the groups`);
  const cols = [...itemCols, 'Previous', `This month ${T.repLabel}`, 'To date'];
  head(ws, 4, 1, cols);
  ws.getRow(4).height = 28;
  let r = 4;
  const n = itemCols.length;
  const amounts = (list) => [total(list, (o) => o.td - o.mo), total(list, (o) => o.mo), total(list, (o) => o.td)];
  const walk = (list, depth) => {
    if (depth === levels.length) {
      for (const o of list.slice().sort((a, b) => Math.abs(b.td) - Math.abs(a.td))) {
        r++;
        itemCols.forEach((h, i) => put(ws, r, i + 1, o.cells[i]));
        [r2(o.td - o.mo), o.mo, o.td].forEach((v, i) => put(ws, r, n + 1 + i, v, { fmt: NUM.amt, fill: i === 1 ? CUR : undefined }));
        ws.getRow(r).outlineLevel = depth;
      }
      return;
    }
    const g = new Map();
    for (const o of list) push(g, levels[depth](o), o);
    for (const [k, members] of [...g].sort((a, b) => Math.abs(amounts(b[1])[2]) - Math.abs(amounts(a[1])[2]))) {
      r++;
      const shade = depth === 0 ? 'BDD7EE' : LIGHT;
      for (let i = 0; i < n; i++) put(ws, r, i + 1, i === 0 ? '   '.repeat(depth) + k : '', { fill: shade, font: { bold: true } });
      amounts(members).forEach((v, i) => put(ws, r, n + 1 + i, v, { fmt: NUM.amt, fill: shade, font: { bold: true } }));
      if (depth) ws.getRow(r).outlineLevel = depth;
      walk(members, depth + 1);
    }
  };
  walk(items, 0);
  r++;
  for (let i = 0; i < n; i++) put(ws, r, i + 1, i ? '' : 'Total', { fill: LIGHT, font: { bold: true } });
  amounts(items).forEach((v, i) => put(ws, r, n + 1 + i, v, { fmt: NUM.amt, fill: LIGHT, font: { bold: true } }));
  ws.properties.outlineProperties = { summaryBelow: false };
  ws.properties.outlineLevelRow = levels.length;
  widths(ws, [...itemCols.map((c, i) => (i === 0 ? 34 : i === 1 ? 38 : 12)), 15, 15, 15]);
}
function monthSheet(wb, T, name, file, idCols, rows) {
  const ws = sheet(wb, name, 'month', 4);
  title(ws, name, `${T.project} · amount per month · cut date ${dmy(T.cut)}`);
  const periods = [...new Set(file.lines.map((l) => l.pk))].sort((a, b) => a - b);
  const label = new Map(file.lines.map((l) => [l.pk, l.period]));
  const per = new Map(rows.map((x) => [x, new Map()]));
  for (const x of rows) for (const l of x.lines) if (l.counted) per.get(x).set(l.pk, (per.get(x).get(l.pk) || 0) + l.amt);
  const cols = [
    ...idCols,
    ...periods.map((pk) => ({
      h: label.get(pk),
      w: 13,
      v: (x) => r2(per.get(x).get(pk) || 0),
      fmt: NUM.amt,
      total: true,
      fill: pk === T.repKey ? () => CUR : null,
    })),
    { h: 'To date', w: 14, v: (x) => x.td, fmt: NUM.amt, total: true, font: { bold: true } },
  ];
  table(
    ws,
    4,
    cols,
    rows.filter((x) => x.lines.some((l) => l.counted)),
    { total: true }
  );
  widths(
    ws,
    cols.map((c) => c.w)
  );
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
}
function perMonth(wb, T, file) {
  const c = (h, w, v) => ({ h, w, v });
  if (file.id === 'material')
    monthSheet(
      wb,
      T,
      'Material per Month',
      file,
      [c('Material', 11, (o) => o.k), c('Description', 38, (o) => o.vals[4]), c('Unit', 6, (o) => o.vals[5])],
      file.items
    );
  else if (file.id === 'subs') {
    const subs = file.items.filter((o) => o.bucket === 'Subcontractor');
    monthSheet(
      wb,
      T,
      'Service per Month',
      file,
      [c('Service', 10, (o) => o.vals[1]), c('Description', 40, (o) => o.vals[2]), c('Unit', 6, (o) => o.vals[3])],
      subs
    );
    monthSheet(
      wb,
      T,
      'PO per Month',
      file,
      [c('PO', 11, (x) => x.po), c('Subcontractor', 28, (x) => x.sup), c('Type of works', 26, (x) => x.tow)],
      posOf(T, file)
    );
  } else if (file.id === 'orders')
    monthSheet(
      wb,
      T,
      'per Month',
      file,
      [c('Order', 11, (o) => o.big.order), c('Order name', 34, (o) => o.big.orderName), c('Order type', 22, (o) => o.headLabel)],
      file.items
    );
  else
    monthSheet(
      wb,
      T,
      'per Month',
      file,
      [c('Group', 26, (o) => (o.bucket === 'G&A' ? o.vals[0] : GROUP[o.bucket])), c('SAP cost element name', 30, (o) => o.big.cen)],
      file.items
    );
}
function posOf(T, file) {
  const m = new Map();
  for (const o of file.items)
    for (const l of o.lines) {
      if (!l.po || l.po === '(no PO)') continue;
      const x = m.get(l.po) || m.set(l.po, { po: l.po, sup: '', tow: '', lines: [] }).get(l.po);
      x.lines.push(l);
      x.sup = x.sup || l.subName;
      x.tow = x.tow || l.tow || '';
    }
  return [...m.values()]
    .map((x) => ({ ...x, td: total(x.lines.filter((l) => l.counted)), mo: total(x.lines.filter((l) => l.counted && l.pk === T.repKey)) }))
    .sort((a, b) => Math.abs(b.td) - Math.abs(a.td));
}
function registers(wb, T, file) {
  const dedBy = (T.ded && T.ded.byPo) || null;
  const pos = posOf(T, file);
  const certs = (ls) => new Set(ls.filter((l) => l.bucket === 'Subcontractor' && l.cert).map((l) => l.cert));
  const dates = (ls) =>
    ls
      .map((l) => l.cdate)
      .filter(Boolean)
      .sort();
  const contract = new Map(T.prog ? T.prog.lines.map((x) => [x.po, x.ctype]) : []);
  // ZSCD04 per PO up to the cut month – byPo[po][yyyy-mm] = [retention, withholding tax, VAT, additional, other]
  const cutYm = String(T.cut).slice(0, 7);
  const dedTot = (po) => {
    const d = dedBy && dedBy[po];
    if (!d) return null;
    return r2(
      total(
        Object.entries(d).filter(([ym]) => !ym || ym <= cutYm),
        ([, v]) => v.reduce((t, x) => t + x, 0)
      )
    );
  };
  {
    const ws = sheet(wb, 'PO Register', 'month', 4);
    title(ws, 'PO Register', `${T.project} · cut date ${dmy(T.cut)}`);
    const cols = [
      { h: 'PO', w: 11, v: (x) => x.po },
      { h: 'Subcontractor', w: 28, v: (x) => x.sup },
      { h: 'Type of works', w: 26, v: (x) => x.tow },
      { h: 'Contract type', w: 9, v: (x) => contract.get(x.po) || '' },
      { h: 'Certificates', w: 11, v: (x) => certs(x.lines).size, fmt: NUM.int, total: true },
      { h: 'First certificate', w: 11, v: (x) => day(dates(x.lines)[0]), fmt: NUM.date },
      { h: 'Last certificate', w: 11, v: (x) => day(dates(x.lines).slice(-1)[0]), fmt: NUM.date },
      { h: 'Cost to date (CJI3)', w: 15, v: (x) => x.td, fmt: NUM.amt, total: true },
      { h: 'This month', w: 13, v: (x) => x.mo, fmt: NUM.amt, total: true },
      { h: 'Not in CJI3 yet', w: 14, v: (x) => total(x.lines.filter((l) => !l.counted)), fmt: NUM.amt, total: true },
      { h: 'Deductions (ZSCD04, information)', w: 16, v: (x) => dedTot(x.po), fmt: NUM.amt, total: true },
    ];
    table(ws, 4, cols, pos, { total: true });
    widths(
      ws,
      cols.map((c) => c.w)
    );
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
  }
  {
    const inv = new Map();
    for (const o of file.items)
      for (const l of o.lines) {
        if (l.bucket !== 'Subcontractor' || !l.cert) continue;
        const k = l.po + '|' + l.cert + '|' + (l.counted ? '' : l.why) + '|' + l.docNo,
          x =
            inv.get(k) ||
            inv
              .set(k, {
                po: l.po,
                cert: l.cert,
                sup: l.subName,
                cdate: l.cdate,
                date: l.counted ? l.date : '',
                doc: l.docNo,
                status: l.counted ? 'In CJI3' : l.why,
                amt: 0,
                vat: 0,
                n: 0,
              })
              .get(k);
        x.amt = r2(x.amt + l.amt);
        x.vat = r2(x.vat + (l.vat || 0));
        x.n++;
      }
    const ws = sheet(wb, 'Invoices Register', 'month', 4);
    title(ws, 'Invoices Register', `${T.project} · one row per certificate`);
    const cols = [
      { h: 'Subcontractor', w: 28, v: (x) => x.sup },
      { h: 'PO', w: 11, v: (x) => x.po },
      { h: 'Certificate', w: 10, v: (x) => x.cert },
      { h: 'Certificate date', w: 11, v: (x) => day(x.cdate), fmt: NUM.date },
      { h: 'Posting date', w: 11, v: (x) => day(x.date), fmt: NUM.date },
      { h: 'Document', w: 13, v: (x) => x.doc },
      { h: 'Status', w: 22, v: (x) => x.status },
      { h: 'Amount', w: 14, v: (x) => x.amt, fmt: NUM.amt, total: true },
      { h: 'VAT', w: 12, v: (x) => x.vat, fmt: NUM.amt, total: true },
      { h: 'Lines', w: 7, v: (x) => x.n, fmt: NUM.int, total: true },
    ];
    table(
      ws,
      4,
      cols,
      [...inv.values()].sort((a, b) => (a.cdate < b.cdate ? -1 : a.cdate > b.cdate ? 1 : a.po < b.po ? -1 : 1)),
      { total: true }
    );
    widths(
      ws,
      cols.map((c) => c.w)
    );
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
  }
}

// ------------------------------------------------------------------ Checks, Changes, Notes
function checksSheet(wb, T, file, coding) {
  const ws = sheet(wb, 'Checks', 'check');
  title(ws, 'Checks', `${T.project} · cut date ${dmy(T.cut)}`);
  head(ws, 4, 1, ['Check', 'Value']);
  const toCode = file.items.filter((o) => !(o.pkg && o.mnl && o.ce)).length;
  const L = colL(coding.C.status);
  const rows = [
    ['Lines on the Data sheet', f('COUNT(D_Amt)', file.lines.length), NUM.int],
    ['Amount on the Data sheet', f('SUM(D_Amt)', file.td), NUM.amt],
    ['The same lines in CJI3', file.cji, NUM.amt],
    ['Difference to CJI3 (must be 0)', f('ROUND(SUM(D_Amt)-B7,2)', r2(file.td - file.cji)), NUM.chk],
    ['Rows on the Coding sheet', file.items.length, NUM.int],
    ['Rows still to code', f(`COUNTIF(Coding!$${L}$${coding.R1}:$${L}$${coding.RZ},"To code")`, toCode), NUM.int],
    ['Lines shown but not counted (not in CJI3 yet)', file.out.length, NUM.int],
    ['Their amount', total(file.out), NUM.amt],
  ];
  rows.forEach(([label, v, fmt], i) => {
    put(ws, 5 + i, 1, label);
    put(ws, 5 + i, 2, v, { fmt, font: { bold: true } });
  });
  widths(ws, [46, 18]);
}
function textSheet(wb, name, lines) {
  const ws = sheet(wb, name, 'check');
  title(ws, name);
  lines.forEach((t, i) => {
    const c = ws.getCell(3 + i, 1);
    c.value = t;
    c.font = font();
    c.alignment = { wrapText: true, vertical: 'top' };
  });
  ws.getColumn(1).width = 100;
}
const NOTES = [
  '1. Code on the Coding sheet: one row per item. Yellow cells: PKG, MNL, Cost element. Orange = still empty.',
  '2. Only when one line of an item is different, type over its code on the Data sheet. The cell turns orange and wins.',
  '3. To undo a typed line code, copy the cell above or below it that was not typed, and paste.',
  '4. A code that is not in the pick list can be typed; it joins the list next month.',
  '5. Do not rename or delete sheets or columns, and do not delete rows: the Tool reads this file back.',
  '6. When the Status column shows no more "To code", send the file back.',
];

// Summary and Data need the Lists and Coding layout first, so the sheets are written in that order and the tabs sorted after
function build(wb, T, file, made) {
  const lists = listsSheet(wb, T);
  const coding = codingSheet(wb, T, file, lists);
  coding.items = file.items;
  dataSheet(wb, T, file, coding, lists);
  summarySheet(wb, T, file, coding, made);
  if (file.id === 'material') {
    const items = file.items.map((o) => ({ ...o, cells: [o.vals[3], o.vals[4], o.vals[5]] }));
    groupedSheet(
      wb,
      T,
      'Material Summary',
      file,
      'Material Summary – division › material group › material',
      [(o) => divLabel(o.group), (o) => grpLabel(o.group)],
      ['Material', 'Description', 'Unit'],
      items
    );
  }
  if (file.id === 'subs') {
    const svc = file.items.filter((o) => o.bucket === 'Subcontractor').map((o) => ({ ...o, cells: [o.vals[1], o.vals[2], o.vals[3]] }));
    groupedSheet(
      wb,
      T,
      'Service Summary',
      file,
      'Service Summary – type of works › service',
      [(o) => String(o.vals[0]).replace(/^~ /, '')],
      ['Service', 'Description', 'Unit'],
      svc
    );
    const pos = posOf(T, file).map((x) => ({ ...x, cells: [x.po, x.tow] }));
    groupedSheet(
      wb,
      T,
      'Subcontractor Summary',
      file,
      'Subcontractor Summary – subcontractor › PO',
      [(x) => x.sup || '(no name)'],
      ['PO', 'Type of works'],
      pos
    );
  }
  if (file.id === 'ga') mappingSheet(wb, T);
  perMonth(wb, T, file);
  if (file.id === 'subs') registers(wb, T, file);
  checksSheet(wb, T, file, coding);
  if (file.id === 'material' || file.id === 'subs') {
    textSheet(wb, 'Changes', [
      'First month of this file: nothing to compare yet. From next month this sheet lists what changed since last month.',
    ]);
    textSheet(wb, 'Notes', NOTES);
  }
  const info = wb.addWorksheet('_tool', { state: 'veryHidden' });
  [
    ['kind', 'team-file'],
    ['file', file.id],
    ['project', T.project],
    ['cut', T.cut],
    ['made', made],
    ['format', 1],
  ].forEach(([k, v]) => info.addRow([k, v]));
  const ORDER = [
    'Summary',
    'Material Summary',
    'Service Summary',
    'Subcontractor Summary',
    'Coding',
    'Data',
    'Lists',
    'Mapping',
    'Material per Month',
    'Service per Month',
    'PO per Month',
    'per Month',
    'PO Register',
    'Invoices Register',
    'Checks',
    'Changes',
    'Notes',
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
  const made = opt.made || new Date().toISOString().slice(0, 10);
  return T.files
    .filter((file) => !opt.ids || opt.ids.includes(file.id))
    .map((file) => {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Cost Register Tool';
      return {
        id: file.id,
        name: file.name,
        fileName: `${T.project} ${file.name} ${T.repLabel}.xlsx`,
        data: file,
        wb: build(wb, T, file, made),
      };
    });
}

// the same look for the combined report (src/report.js)
const kit = { sheet, title, head, put, widths, font, NUM, day, dmy, f, NAVY, GOLD, LIGHT, CUR, MUTED, MNL };
module.exports = { FILES, teamData, teamBooks, kit };
