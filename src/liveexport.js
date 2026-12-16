'use strict';
// The live Excel register (steps preview, owner 16 Dec 2026): one workbook where every figure is a formula on the Lines sheet.
// Change the cut date on Summary (B4) and every sheet follows; type a code on a <Bucket> Coding sheet and Lines, Expenses, GL,
// WBS, PKG summary and Summary follow. Each formula is stored WITH its result, so the file opens with numbers in any viewer.
// Plain SUMIFS / INDEX / MATCH / COUNTIF only (no UNIQUE, LET or pivots) – any Excel opens it, LibreOffice recalculates it.
//   liveBook(ExcelJS, D, { wb, noResult }) → the workbook (the app adds its value sheets – the trail – after these)
// D is plain data from the app (app/js/22-topbar-live-export.js): the lines with their amounts as the tool counts them, the
// items with their codes, the tool's decisions (VAT, orders not settled, depreciation, client deductions) as values per line.
const { colL } = require('./util');

const NAVY = 'FF1F3864',
  GOLD = 'FFBF8F00',
  CUTF = 'FFFFF2CC',
  BLUE = 'FFEEF3FB',
  GREY = 'FF7F7F7F',
  PEND = 999999,
  NUM = '#,##0;[Red]-#,##0;"-"',
  NUM2 = '#,##0.00;[Red]-#,##0.00;"-"',
  QTY = '#,##0.###;[Red]-#,##0.###;"-"',
  CHK = '[Red]#,##0.00;[Red]-#,##0.00;"✔ 0"',
  A = 'Arial';
const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }),
  cfFill = (c) => ({ type: 'pattern', pattern: 'solid', bgColor: { argb: c } }),
  thin = { style: 'thin', color: { argb: 'FFD9D9D9' } },
  box = { top: thin, bottom: thin, left: thin, right: thin };
// a text in a formula; a criterion "=code" (exact, wildcards * ? ~ taken as text); a sheet name in a reference
const qt = (s) => '"' + String(s).replace(/"/g, '""') + '"',
  wild = (s) => String(s).replace(/[~*?]/g, '~$&'),
  shn = (n) => "'" + n.replace(/'/g, "''") + "'",
  lc = (x) => String(x).toLowerCase();
// criteria: what the formula says and the same test in JavaScript (Excel compares text without case)
const is = (v) => ({ crit: qt('=' + wild(v)), test: (x) => lc(x) === lc(v) }),
  isNot = (v) => ({ crit: qt('<>' + wild(v)), test: (x) => lc(x) !== lc(v) }),
  blank = () => ({ blank: true, test: (x) => x === '' }),
  filled = () => ({ crit: '"?*"', test: (x) => x !== '' }),
  key = (expr, k) => ({ crit: expr, test: (x) => x === k }),
  notKey = (k) => ({ crit: qt('<>' + k), test: (x) => x !== k });

function liveBook(ExcelJS, D, opt = {}) {
  const wb = opt.wb || new ExcelJS.Workbook(),
    setF = (cell, f, v) => {
      cell.value = opt.noResult ? { formula: f } : { formula: f, result: v };
    },
    fv = (f, v) => (opt.noResult ? { formula: f } : { formula: f, result: v });
  const P = D.periods,
    NPk = P.length,
    pIx = new Map(P.map((p, k) => [p.key, k])),
    cutN = +D.cut.replace(/-/g, ''),
    repKey = +D.cut.slice(0, 4) * 100 + +D.cut.slice(5, 7),
    toDate = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))),
    parts = D.parts,
    sheets = parts.filter((p) => p.sheet);
  const title = (ws, t, n) => {
    ws.getCell('A1').value = t;
    ws.getCell('A1').font = { name: A, bold: true, size: 14, color: { argb: NAVY } };
    ws.getCell('A2').value = n;
    ws.getCell('A2').font = { name: A, size: 9, color: { argb: GREY } };
  };
  const head = (ws, row, labels, col0 = 1, color = () => NAVY) =>
    labels.forEach((l, i) => {
      const c = ws.getCell(row, col0 + i);
      c.value = l;
      c.font = { name: A, bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      c.fill = fill(color(l, i));
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = box;
    });
  const note = (t) => `${D.project} · ${t} · exported ${D.exported} from the Cost Register Tool ${D.ver}`;

  // ------------------------------------------------------------------ the lines, sorted bucket › item › date (each item one block)
  const LN = D.lines
    .map((l, j) => ({ ...l, j }))
    .sort((a, b) => a.p - b.p || a.i - b.i || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.j - b.j);
  const N = LN.length,
    L1 = 5, // first line row on the Lines sheet (row 4 = headers)
    LZ = L1 + N - 1;
  const itemOf = (l) => (parts[l.p].sheet ? parts[l.p].items[l.i] : null),
    str = (v) => (v === undefined || v === null ? '' : String(v));
  // each line's codes as the Lines formulas give them: your line code › the WBS rule › the item's code on its Coding sheet
  const eff = (l, f) => {
    const o = l.ov && str(l.ov[f]);
    if (o) return o;
    const w = l.wc && str(l.wc[f]);
    if (w) return w;
    const it = itemOf(l);
    return it ? str(it[f]) : '';
  };
  const col = {
    L_Bkt: [],
    L_Amt: [],
    L_PKG: [],
    L_MNL: [],
    L_CE: [],
    L_IncCode: [],
    L_Inc: [],
    L_PK: [],
    L_Qty: [],
    L_GL: [],
    L_WBS: [],
    L_SAP: [],
    L_VAT: [],
    L_Add: [],
    L_Adj: [],
    L_Kind: [],
  };
  const block = parts.map((p) => p.items.map(() => null)); // [first, last] position on Lines (1 = its first line)
  LN.forEach((l, j) => {
    const inc = l.ov && str(l.ov.inc) ? str(l.ov.inc) : itemOf(l) ? str(itemOf(l).inc) : '',
      pk = l.mk === 0 || l.mk === PEND ? l.mk : !l.date || +l.date.replace(/-/g, '') > cutN ? PEND : l.mk;
    col.L_Bkt.push(parts[l.p].name);
    col.L_Amt.push(l.amt);
    col.L_PKG.push(eff(l, 'pkg'));
    col.L_MNL.push(eff(l, 'mnl'));
    col.L_CE.push(eff(l, 'ce'));
    col.L_IncCode.push(inc);
    col.L_Inc.push(l.adj !== 'In' ? 'No' : lc(inc) === 'no' ? 'No' : 'Yes');
    col.L_PK.push(pk);
    col.L_Qty.push(l.qty || 0);
    col.L_GL.push(str(l.gl));
    col.L_WBS.push(str(l.wbs));
    col.L_SAP.push(l.sap);
    col.L_VAT.push(l.vat || 0);
    col.L_Add.push(l.amt - l.sap - (l.vat || 0));
    col.L_Adj.push(l.adj);
    col.L_Kind.push(l.kind);
    const b = block[l.p][l.i];
    if (b) b[1] = j + 1;
    else block[l.p][l.i] = [j + 1, j + 1];
  });
  // the PKG list (Lists sheet): every PKG you named or use, every PKG on a line, then spare rows for a new one
  const SPARE = 10,
    pkName = new Map((D.lists.pkg || []).map(([c, n]) => [String(c), n || '']));
  col.L_PKG.forEach((c) => c && !pkName.has(c) && pkName.set(c, ''));
  const pkList = [...pkName.keys()].sort((a, b) => a.localeCompare(b)).concat(new Array(SPARE).fill(''));
  // a SUMIFS over Lines (the whole column, or one item's block a..z) – the formula and its value in one go.
  // A blank code is "no code": SUMIFS(all) − SUMIFS(code "?*") – Excel and LibreOffice agree on that, not on "" as a criterion.
  const rng = (nm, a, z) => (a ? `INDEX(${nm},${a}):INDEX(${nm},${z})` : nm);
  const fx = (target, conds, a, z) => {
    const bl = conds.filter((c) => c[1].blank),
      fix = conds.filter((c) => !c[1].blank),
      terms = [];
    for (let m = 0; m < 1 << bl.length; m++) {
      const cs = fix.map(([nm, c]) => rng(nm, a, z) + ',' + c.crit);
      let n = 0;
      bl.forEach(([nm], i) => {
        if ((m >> i) & 1) {
          cs.push(rng(nm, a, z) + ',"?*"');
          n++;
        }
      });
      terms.push(
        (n % 2 ? '-' : terms.length ? '+' : '') + (cs.length ? `SUMIFS(${rng(target, a, z)},${cs.join(',')})` : `SUM(${rng(target, a, z)})`)
      );
    }
    return terms.join('');
  };
  const scan = (target, conds, a, z, by) => {
    const T = col[target],
      ts = conds.map(([nm, c]) => [col[nm], c.test]),
      j0 = a ? a - 1 : 0,
      j1 = a ? z - 1 : N - 1,
      out = by ? new Array(NPk).fill(0) : [0];
    next: for (let j = j0; j <= j1; j++) {
      for (const [arr, t] of ts) if (!t(arr[j])) continue next;
      if (by) {
        const k = pIx.get(col.L_PK[j]);
        if (k !== undefined) out[k] += T[j];
      } else out[0] += T[j];
    }
    return by ? out : out[0];
  };
  const S = (target, conds, a, z) => ({ f: fx(target, conds, a, z), v: scan(target, conds, a, z) });
  const YES = ['L_Inc', is('Yes')],
    TD = ['L_PK', notKey(PEND)],
    TM = ['L_PK', key('RepKey', repKey)],
    PE = ['L_PK', key(String(PEND), PEND)];
  // one row of period columns (+ To date): the period key of each column is in row 3 of the sheet
  const perRow = (ws, row, c0, conds, a, z, o = {}) => {
    const vals = scan('L_Amt', [YES, ...conds], a, z, true);
    P.forEach((p, k) => {
      const c = ws.getCell(row, c0 + k);
      const f = fx('L_Amt', [YES, ...conds, ['L_PK', key(colL(c0 + k) + '$3', p.key)]], a, z);
      setF(c, o.wrap ? o.wrap(f) : f, vals[k]);
    });
    const t = ws.getCell(row, c0 + NPk),
      tv = vals.slice(0, NPk - 1).reduce((x, y) => x + y, 0);
    setF(t, `SUM(${colL(c0)}${row}:${colL(c0 + NPk - 2)}${row})`, tv);
    style(ws, row, c0, c0 + NPk, o);
    return vals.concat([tv]);
  };
  const style = (ws, row, c0, c1, o = {}) => {
    for (let c = c0; c <= c1; c++) {
      const x = ws.getCell(row, c);
      x.numFmt = o.n || NUM;
      x.border = box;
      x.font = { name: A, size: 10, bold: !!o.b };
      if (o.f) x.fill = fill(o.f);
    }
  };
  const txt = (ws, row, vals, o = {}) =>
    vals.forEach((v, i) => {
      const x = ws.getCell(row, i + 1);
      x.value = v === '' || v === undefined ? null : v;
      x.border = box;
      x.font = { name: A, size: 10, bold: !!o.b, color: o.fc ? { argb: o.fc } : undefined };
      if (o.f) x.fill = fill(o.f);
    });
  const periodKeys = (ws, c0, lastCol) => {
    ws.getCell(3, c0 - 1).value = 'period key ▸';
    ws.getCell(3, c0 - 1).font = { name: A, size: 8, color: { argb: GREY } };
    ws.getCell(3, c0 - 1).alignment = { horizontal: 'right' };
    P.forEach((p, k) => {
      const c = ws.getCell(3, c0 + k);
      c.value = p.key;
      c.font = { name: A, size: 8, color: { argb: GREY } };
      c.alignment = { horizontal: 'right' };
    });
    // the cut month: gold, wherever the cut date goes
    ws.addConditionalFormatting({
      ref: `${colL(c0)}4:${colL(c0 + NPk - 2)}${lastCol}`,
      rules: [{ type: 'expression', priority: 1, formulae: [`${colL(c0)}$3=RepKey`], style: { fill: cfFill(CUTF) } }],
    });
  };

  // ------------------------------------------------------------------ the sheets (in this order)
  const wsS = wb.addWorksheet('Summary', { properties: { tabColor: { argb: NAVY } } }),
    wsE = wb.addWorksheet('Expenses', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } }),
    wsG = wb.addWorksheet('GL', { properties: { tabColor: { argb: NAVY } } }),
    wsW = wb.addWorksheet('WBS', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } }),
    wsP = wb.addWorksheet('PKG summary', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } }),
    wsC = sheets.map((p) => wb.addWorksheet(p.sheet, { properties: { tabColor: { argb: GOLD } } })),
    wsLi = wb.addWorksheet('Lists', { properties: { tabColor: { argb: 'FFC55A11' } } }),
    wsL = wb.addWorksheet('Lines', { properties: { tabColor: { argb: GREY } } }),
    wsK = wb.addWorksheet('Checks', { properties: { tabColor: { argb: 'FF548235' } } });

  // ------------------------------------------------------------------ Lists: the cut dates, RepKey, the code lists
  title(wsLi, 'Lists – the cut dates and the codes', note('the drop-downs of Summary B4 and of the Coding sheets'));
  head(wsLi, 4, ['Cut dates (month ends)']);
  head(wsLi, 4, ['Report month key'], 3);
  D.cuts.forEach((c, i) => {
    const x = wsLi.getCell(5 + i, 1);
    x.value = toDate(c);
    x.numFmt = 'dd-mmm-yyyy';
  });
  wb.definedNames.add(`Lists!$A$5:$A$${4 + Math.max(1, D.cuts.length)}`, 'Cal');
  setF(wsLi.getCell('C5'), 'YEAR(CutDate)*100+MONTH(CutDate)', repKey);
  wsLi.getCell('C6').value = 'YYYYMM of the cut date on Summary (B4): This month = the lines with this period key';
  wsLi.getCell('C6').font = { name: A, size: 8, color: { argb: GREY } };
  wb.definedNames.add('Lists!$C$5', 'RepKey');
  const lists = [
    ['PKG', 'PKG name', pkList.map((c) => [c, pkName.get(c) || '']), 'List_PKG', 5],
    ['MNL', '', D.lists.mnl.map((c) => [c, '']), 'List_MNL', 8],
    ['Cost element code', '', D.lists.ce.map((c) => [c, '']), 'List_CE', 10],
  ];
  lists.forEach(([h1, h2, rows, nm, c0]) => {
    head(wsLi, 4, h2 ? [h1, h2] : [h1], c0);
    rows.forEach(([c, n], i) => {
      wsLi.getCell(5 + i, c0).value = c || null;
      if (h2) wsLi.getCell(5 + i, c0 + 1).value = n || null;
      if (h2) [0, 1].forEach((d) => (wsLi.getCell(5 + i, c0 + d).fill = fill(BLUE)));
    });
    wb.definedNames.add(`Lists!$${colL(c0)}$5:$${colL(c0)}$${4 + Math.max(1, rows.length)}`, nm);
  });
  [16, 3, 16, 3, 10, 34, 3, 10, 3, 16, 3].forEach((w, i) => (wsLi.getColumn(i + 1).width = w));

  // ------------------------------------------------------------------ Coding sheets: codes typed here (blue), the rest live
  const CODES = ['PKG', 'MNL', 'Cost element code', 'Include'],
    codingCols = []; // per sheet: where each column is
  sheets.forEach((p, si) => {
    const ws = wsC[si],
      nc = p.cols.length,
      C = {};
    const labs = [...p.cols, ...CODES, 'Status', ...(p.qty ? ['Qty to date', 'Rate'] : []), 'To date', 'This month', 'Pending', 'Lines'];
    if (p.names) labs.push('Names (CJI3)');
    labs.push('Item key', 'First line', 'Last line', ...CODES.map((l) => l + ' at export'));
    labs.forEach((l, i) => (C[l] = i + 1));
    const r1 = 6,
      rz = r1 + Math.max(1, p.items.length) - 1,
      R = (l) => `$${colL(C[l])}$${r1}:$${colL(C[l])}$${rz}`;
    codingCols.push({ C, r1, rz, R, ws });
    ws.getCell('A3').value =
      'Live – type PKG, MNL, Cost element code and Include in the blue cells (drop-down = Lists, a new code can be typed): Lines, Expenses, GL, WBS, PKG summary and Summary follow · the band above follows too';
    ws.getCell('A3').font = { name: A, size: 9, italic: true, color: { argb: GREY } };
    const grp = [
      [1, nc, (p.name || '') + ' – as in CJI3'],
      [nc + 1, nc + 4, 'Codes – type here'],
      [nc + 5, C['Item key'] - 1, 'Live – follows the codes and the cut date'],
      [C['Item key'], C['Last line'], 'Its lines on the Lines sheet'],
    ];
    grp.forEach(([a, z, t], gi) => {
      if (z > a) ws.mergeCells(4, a, 4, z);
      const c = ws.getCell(4, a);
      c.value = t;
      c.font = { name: A, bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      c.fill = fill(gi === 1 ? 'FF2F5597' : gi === 3 ? 'FF808080' : NAVY);
      c.alignment = { horizontal: 'center' };
    });
    head(ws, 5, labs, 1, (l) => (CODES.includes(l) ? 'FF2F5597' : l === 'This month' ? GOLD : NAVY));
    ws.getRow(5).height = 30;
    let coded = 0,
      tdAll = 0,
      tmAll = 0,
      tdNot = 0;
    p.items.forEach((it, ii) => {
      const r = r1 + ii,
        b = block[parts.indexOf(p)][ii] || null,
        a = b && b[0],
        z = b && b[1],
        g = (l) => `$${colL(C[l])}${r}`;
      const row = ws.getRow(r);
      it.vals.forEach((v, k) => (row.getCell(k + 1).value = v === '' ? null : v));
      ['pkg', 'mnl', 'ce', 'inc'].forEach((f, k) => {
        const x = row.getCell(nc + 1 + k);
        x.value = str(it[f]) || null;
        x.fill = fill(BLUE);
        x.font = { name: A, size: 10, bold: true };
        x.border = box;
      });
      const isC = !!(it.wbsAll || (str(it.pkg) && str(it.mnl) && str(it.ce)));
      if (isC) coded++;
      if (it.wbsAll) row.getCell(C.Status).value = 'Coded';
      else
        setF(
          row.getCell(C.Status),
          `IF(AND(${g('PKG')}<>"",${g('MNL')}<>"",${g('Cost element code')}<>""),"Coded","Not coded")`,
          isC ? 'Coded' : 'Not coded'
        );
      const sv = (target, conds) => (b ? S(target, conds, a, z) : { f: '0', v: 0 });
      const td = sv('L_Amt', [YES, TD]),
        tm = sv('L_Amt', [YES, TM]),
        pe = sv('L_Amt', [YES, PE]);
      setF(row.getCell(C['To date']), td.f, td.v);
      setF(row.getCell(C['This month']), tm.f, tm.v);
      setF(row.getCell(C.Pending), pe.f, pe.v);
      tdAll += td.v;
      tmAll += tm.v;
      if (!isC) tdNot += td.v;
      if (p.qty) {
        const qt2 = sv('L_Qty', [YES, TD]);
        setF(row.getCell(C['Qty to date']), qt2.f, qt2.v);
        setF(
          row.getCell(C.Rate),
          `IF(ABS(${g('Qty to date')})<0.000000001,"",${g('To date')}/${g('Qty to date')})`,
          Math.abs(qt2.v) < 1e-9 ? '' : td.v / qt2.v
        );
        row.getCell(C['Qty to date']).numFmt = QTY;
        row.getCell(C.Rate).numFmt = NUM2;
      }
      row.getCell(C.Lines).value = b ? z - a + 1 : 0;
      if (p.names) row.getCell(C['Names (CJI3)']).value = it.names || null;
      row.getCell(C['Item key']).value = String(it.k);
      row.getCell(C['First line']).value = a || null;
      row.getCell(C['Last line']).value = z || null;
      ['To date', 'This month', 'Pending'].forEach((l) => (row.getCell(C[l]).numFmt = NUM));
      for (const l of ['Item key', 'First line', 'Last line']) row.getCell(C[l]).font = { name: A, size: 8, color: { argb: GREY } };
      ['pkg', 'mnl', 'ce', 'inc'].forEach((f, k) => (row.getCell(C[CODES[k] + ' at export']).value = str(it[f]) || null));
    });
    // the band on top: follows the codes typed below and the cut date
    const band = [
      ['Items', `COUNTA(${R('Item key')})`, p.items.length, '0'],
      ['Coded', `COUNTIF(${R('Status')},"Coded")`, coded, '0'],
      ['To code', 'A2-B2', p.items.length - coded, '0'],
      ['To date', `SUM(${R('To date')})`, tdAll, NUM],
      ['This month', `SUM(${R('This month')})`, tmAll, NUM],
      ['To date not fully coded', `SUMIFS(${R('To date')},${R('Status')},"Not coded")`, tdNot, NUM],
      ['Coded % of to date', 'IF(D2=0,0,(D2-F2)/D2)', tdAll ? (tdAll - tdNot) / tdAll : 0, '0.0%'],
    ];
    band.forEach(([l, f, v, n], i) => {
      const h = ws.getCell(1, i + 1),
        x = ws.getCell(2, i + 1);
      h.value = l;
      h.font = { name: A, bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      h.fill = fill(l === 'To code' || l === 'To date not fully coded' ? 'FFC00000' : l === 'This month' ? GOLD : NAVY);
      h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      setF(x, f, v);
      x.numFmt = n;
      x.font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
      x.alignment = { horizontal: 'center' };
      x.border = box;
    });
    ws.getRow(1).height = 30;
    // the drop-downs: the Lists (a new code can still be typed) and Include Yes / No
    p.items.forEach((it, ii) => {
      const r = r1 + ii;
      [
        ['PKG', 'List_PKG'],
        ['MNL', 'List_MNL'],
        ['Cost element code', 'List_CE'],
      ].forEach(([l, nm]) =>
        ws.dataValidations.add(colL(C[l]) + r, { type: 'list', allowBlank: true, showErrorMessage: false, formulae: [nm] })
      );
      ws.dataValidations.add(colL(C.Include) + r, { type: 'list', allowBlank: true, formulae: ['"Yes,No"'] });
    });
    ws.addConditionalFormatting({
      ref: `${colL(C.Status)}${r1}:${colL(C.Status)}${rz}`,
      rules: [
        { type: 'cellIs', operator: 'equal', priority: 1, formulae: ['"Coded"'], style: { fill: cfFill('FFE2EFDA') } },
        { type: 'cellIs', operator: 'equal', priority: 2, formulae: ['"Not coded"'], style: { fill: cfFill('FFFCE4D6') } },
      ],
    });
    labs.forEach((l, i) => {
      ws.getColumn(i + 1).width = /Description|name|Name/.test(l) ? 36 : l === 'Type of works' ? 22 : l === 'Item key' ? 22 : 12;
    });
    CODES.forEach((l) => (ws.getColumn(C[l + ' at export']).hidden = true));
    ws.views = [{ state: 'frozen', ySplit: 5, showGridLines: false }];
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: rz, column: C['Last line'] } };
  });

  // ------------------------------------------------------------------ Lines: every CJI3 line; your line codes typed (blue)
  title(
    wsL,
    'Lines — every CJI3 line with its live codes',
    note(
      'type a line code in the blue Line columns (it wins over the item code) · keep the order bucket › item: each Coding row reads its own block of lines (Checks shows a re-sort)'
    )
  );
  const LH = [
    'Bucket',
    'Item',
    'Description',
    'Name (CJI3)',
    'Posting date',
    'Amount',
    'PKG',
    'MNL',
    'Cost element code',
    'Include',
    'Line PKG',
    'Line MNL',
    'Line cost element code',
    'Line Include',
    'Counted',
    'Period key',
    'Month key',
    'Qty',
    'PO',
    'Subcontractor',
    'Document',
    'Type',
    'Cost element',
    'Cost element name',
    'WBS element',
    'Line ID',
    'Item key',
    'Item row',
    'WBS rule PKG',
    'WBS rule MNL',
    'WBS rule cost element code',
    'SAP amount',
    'VAT in',
    'Added (not in CJI3)',
    'Data adjustment',
    'Kind',
    'Line PKG at export',
    'Line MNL at export',
    'Line cost element code at export',
    'Line Include at export',
  ];
  const LC = Object.fromEntries(LH.map((h, i) => [h, i + 1])),
    lr = (h, r) => `$${colL(LC[h])}${r}`;
  head(wsL, 4, LH, 1, (l) => (/^Line (PKG|MNL|cost|Include)/.test(l) ? 'FF2F5597' : NAVY));
  wsL.getRow(4).height = 30;
  const codRange = sheets.map((p, si) => {
    const { R } = codingCols[si],
      s = shn(p.sheet);
    return {
      key: s + '!' + R('Item key'),
      pkg: s + '!' + R('PKG'),
      mnl: s + '!' + R('MNL'),
      ce: s + '!' + R('Cost element code'),
      inc: s + '!' + R('Include'),
    };
  });
  LN.forEach((l, j) => {
    const r = L1 + j,
      pt = parts[l.p],
      si = sheets.indexOf(pt),
      cr = si >= 0 ? codRange[si] : null,
      it = pt.items[l.i] || {},
      ir = lr('Item row', r),
      codeF = (lineH, wbsH, rg) =>
        `IF(${lr(lineH, r)}<>"",${lr(lineH, r)}&"",` +
        (wbsH ? `IF(${lr(wbsH, r)}<>"",${lr(wbsH, r)}&"",` : '') +
        `IF(ISNUMBER(${ir}),INDEX(${rg},${ir})&"",""))` +
        (wbsH ? ')' : '');
    const o = l.ov || {},
      w = l.wc || {};
    wsL.addRow([
      pt.name,
      str(it.code || it.k),
      l.desc || '',
      l.name || '',
      l.date ? toDate(l.date) : null,
      l.amt,
      cr ? fv(codeF('Line PKG', 'WBS rule PKG', cr.pkg), col.L_PKG[j]) : null,
      cr ? fv(codeF('Line MNL', 'WBS rule MNL', cr.mnl), col.L_MNL[j]) : null,
      cr ? fv(codeF('Line cost element code', 'WBS rule cost element code', cr.ce), col.L_CE[j]) : null,
      cr ? fv(codeF('Line Include', '', cr.inc), col.L_IncCode[j]) : null,
      str(o.pkg) || null,
      str(o.mnl) || null,
      str(o.ce) || null,
      str(o.inc) || null,
      fv(`IF(${lr('Data adjustment', r)}<>"In","No",IF(${lr('Include', r)}="No","No","Yes"))`, col.L_Inc[j]),
      fv(
        `IF(OR(${lr('Month key', r)}=0,${lr('Month key', r)}=${PEND}),${lr('Month key', r)},IF(OR(${lr('Posting date', r)}="",${lr('Posting date', r)}>CutDate),${PEND},${lr('Month key', r)}))`,
        col.L_PK[j]
      ),
      l.mk,
      l.qty || null,
      l.po || null,
      l.sup || null,
      l.doc || null,
      l.ty || null,
      l.gl || null,
      l.gln || null,
      l.wbs || null,
      String(l.id),
      String(it.k === undefined ? '' : it.k),
      cr ? fv(`IFERROR(MATCH(${lr('Item key', r)},${cr.key},0),"")`, l.i + 1) : null,
      str(w.pkg) || null,
      str(w.mnl) || null,
      str(w.ce) || null,
      l.sap,
      l.vat || 0,
      fv(`${lr('Amount', r)}-${lr('SAP amount', r)}-${lr('VAT in', r)}`, col.L_Add[j]),
      l.adj,
      l.kind,
      str(o.pkg) || null,
      str(o.mnl) || null,
      str(o.ce) || null,
      str(o.inc) || null,
    ]);
  });
  // named ranges: the Lines columns the report sheets read
  [
    ['L_Bkt', 'Bucket'],
    ['L_Amt', 'Amount'],
    ['L_PKG', 'PKG'],
    ['L_MNL', 'MNL'],
    ['L_CE', 'Cost element code'],
    ['L_IncCode', 'Include'],
    ['L_Inc', 'Counted'],
    ['L_PK', 'Period key'],
    ['L_Qty', 'Qty'],
    ['L_GL', 'Cost element'],
    ['L_WBS', 'WBS element'],
    ['L_Key', 'Item key'],
    ['L_SAP', 'SAP amount'],
    ['L_VAT', 'VAT in'],
    ['L_Add', 'Added (not in CJI3)'],
    ['L_Adj', 'Data adjustment'],
    ['L_Kind', 'Kind'],
  ].forEach(([nm, h]) => wb.definedNames.add(`Lines!$${colL(LC[h])}$${L1}:$${colL(LC[h])}$${Math.max(L1, LZ)}`, nm));
  wsL.getColumn(LC['Posting date']).numFmt = 'dd-mmm-yy';
  ['Amount', 'SAP amount', 'VAT in', 'Added (not in CJI3)'].forEach((h) => (wsL.getColumn(LC[h]).numFmt = NUM2));
  wsL.getColumn(LC.Qty).numFmt = '#,##0.###';
  ['Line PKG', 'Line MNL', 'Line cost element code', 'Line Include'].forEach((h) => (wsL.getColumn(LC[h]).fill = fill(BLUE)));
  ['Counted', 'Period key', 'Month key', 'Item key', 'Item row', 'WBS rule PKG', 'WBS rule MNL', 'WBS rule cost element code'].forEach(
    (h) => (wsL.getColumn(LC[h]).font = { name: A, size: 8, color: { argb: 'FF8C8C8C' } })
  );
  LH.filter((h) => / at export$/.test(h)).forEach((h) => (wsL.getColumn(LC[h]).hidden = true));
  LH.forEach((h, i) => {
    wsL.getColumn(i + 1).width = /Description|name|Name/.test(h) ? 30 : /Line ID|Item key|Subcontractor/.test(h) ? 22 : 11;
  });
  wsL.views = [{ state: 'frozen', ySplit: 4, xSplit: 2, showGridLines: false }];
  wsL.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(5, LZ), column: LH.length } };

  // ------------------------------------------------------------------ Summary: B4 the cut date, the KPIs, by bucket, by month, the tie
  const lineTD = scan('L_Amt', [YES, TD]);
  title(
    wsS,
    'Project Cost Register — ' + D.project,
    note('every figure on this workbook is live: it follows the cut date in B4 and the codes on the Coding sheets')
  );
  {
    const a4 = wsS.getCell('A4'),
      b4 = wsS.getCell('B4');
    a4.value = 'Cut date ▸';
    a4.font = { name: A, bold: true };
    a4.alignment = { horizontal: 'right' };
    b4.value = toDate(D.cut);
    b4.numFmt = 'dd-mmm-yyyy';
    b4.font = { name: A, bold: true, size: 11 };
    b4.fill = fill('FFFFFFCC');
    b4.border = {
      top: { style: 'medium', color: { argb: GOLD } },
      bottom: { style: 'medium', color: { argb: GOLD } },
      left: { style: 'medium', color: { argb: GOLD } },
      right: { style: 'medium', color: { argb: GOLD } },
    };
    b4.alignment = { horizontal: 'center' };
    b4.dataValidation = {
      type: 'list',
      allowBlank: false,
      showErrorMessage: true,
      errorTitle: 'Cut date',
      error: 'Pick a month end from the list',
      formulae: ['Cal'],
    };
    wb.definedNames.add('Summary!$B$4', 'CutDate');
    wsS.getCell('C4').value = 'Report month';
    wsS.getCell('C4').alignment = { horizontal: 'right' };
    setF(wsS.getCell('D4'), 'DATE(YEAR(CutDate),MONTH(CutDate),1)', toDate(D.cut.slice(0, 8) + '01'));
    wsS.getCell('D4').numFmt = 'mmm-yy';
    wsS.getCell('D4').font = { name: A, bold: true };
    wsS.getCell('E4').value = 'Pick a month end from the list (▾) – every sheet follows. Named CutDate.';
    wsS.getCell('E4').font = { name: A, size: 9, italic: true, color: { argb: GREY } };
    wsS.getCell('A5').value = 'VAT';
    wsS.getCell('A5').alignment = { horizontal: 'right' };
    wsS.getCell('B5').value = D.vat;
    wsS.getCell('B5').alignment = { horizontal: 'center' };
    wsS.getCell('C5').value = 'as set in the tool – the amounts on Lines carry it';
    wsS.getCell('C5').font = { name: A, size: 9, italic: true, color: { argb: GREY } };
  }
  const tm = S('L_Amt', [YES, TM]),
    pe = S('L_Amt', [YES, PE]),
    ex = S('L_Amt', [
      ['L_Inc', is('No')],
      ['L_Adj', is('In')],
      ['L_Kind', isNot('Not in CJI3')],
    ]),
    td = { f: fx('L_Amt', [YES, TD]), v: lineTD };
  // the reconciliation first (its difference is the KPI)
  const notIn = S('L_Amt', [
      ['L_Inc', is('No')],
      ['L_Kind', is('Not in CJI3')],
    ]),
    dep = S('L_Amt', [['L_Adj', is('Depreciation out')]]),
    cdw = S('L_Amt', [['L_Adj', is('With revenue')]]),
    vat = { f: 'SUM(L_VAT)', v: col.L_VAT.reduce((x, y) => x + y, 0) },
    add = { f: 'SUM(L_Add)', v: col.L_Add.reduce((x, y) => x + y, 0) },
    diffV = D.cost - td.v - pe.v - ex.v - dep.v - cdw.v - notIn.v + vat.v + add.v;
  head(wsS, 6, ['Previous', 'This month', 'To date', 'Pending', 'Excluded', 'Difference to CJI3'], 1, (l) =>
    l === 'This month' ? GOLD : l === 'Difference to CJI3' ? 'FFC00000' : NAVY
  );
  wsS.getRow(6).height = 30;
  [
    ['C7-B7', td.v - tm.v],
    [tm.f, tm.v],
    [td.f, td.v],
    [pe.f, pe.v],
    [ex.f, ex.v],
    ['Checks!C6', Math.round(diffV * 100) / 100],
  ].forEach(([f, v], i) => {
    const x = wsS.getCell(7, i + 1);
    setF(x, f, v);
    x.numFmt = i === 5 ? CHK : NUM;
    x.font = { name: A, bold: true, size: 13, color: { argb: NAVY } };
    x.alignment = { horizontal: 'center' };
    x.border = box;
    if (i === 1) x.fill = fill(CUTF);
  });
  let r = 9;
  wsS.getCell(r, 1).value = 'Cost by bucket';
  wsS.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
  r++;
  head(wsS, r, ['Bucket', 'Opening', 'Previous', 'This month', 'To date', '% of to date', 'Pending', 'Excluded'], 1, (l) =>
    l === 'This month' ? GOLD : NAVY
  );
  r++;
  const bk1 = r,
    bkTot = { o: 0, tm: 0, td: 0, pe: 0, ex: 0 };
  sheets.forEach((p) => {
    const bc = ['L_Bkt', is(p.name)],
      o = S('L_Amt', [bc, YES, ['L_PK', key('0', 0)]]),
      m = S('L_Amt', [bc, YES, TM]),
      t = S('L_Amt', [bc, YES, TD]),
      q = S('L_Amt', [bc, YES, PE]),
      e = S('L_Amt', [bc, ['L_Inc', is('No')], ['L_Adj', is('In')], ['L_Kind', isNot('Not in CJI3')]]);
    txt(wsS, r, [p.name]);
    setF(wsS.getCell(r, 2), o.f, o.v);
    setF(wsS.getCell(r, 3), `E${r}-D${r}`, t.v - m.v);
    setF(wsS.getCell(r, 4), m.f, m.v);
    setF(wsS.getCell(r, 5), t.f, t.v);
    setF(wsS.getCell(r, 6), `IF($C$7=0,0,E${r}/$C$7)`, td.v ? t.v / td.v : 0);
    setF(wsS.getCell(r, 7), q.f, q.v);
    setF(wsS.getCell(r, 8), e.f, e.v);
    style(wsS, r, 2, 8);
    wsS.getCell(r, 6).numFmt = '0.0%';
    wsS.getCell(r, 4).fill = fill(CUTF);
    bkTot.o += o.v;
    bkTot.tm += m.v;
    bkTot.td += t.v;
    bkTot.pe += q.v;
    bkTot.ex += e.v;
    r++;
  });
  txt(wsS, r, ['Total'], { b: 1, f: 'FFDDEBF7' });
  [
    [2, bkTot.o],
    [3, bkTot.td - bkTot.tm],
    [4, bkTot.tm],
    [5, bkTot.td],
    [6, td.v ? bkTot.td / td.v : 0],
    [7, bkTot.pe],
    [8, bkTot.ex],
  ].forEach(([c, v]) => setF(wsS.getCell(r, c), c === 6 ? `IF($C$7=0,0,E${r}/$C$7)` : `SUM(${colL(c)}${bk1}:${colL(c)}${r - 1})`, v));
  style(wsS, r, 2, 8, { b: 1, f: 'FFDDEBF7' });
  wsS.getCell(r, 6).numFmt = '0.0%';
  r += 2;
  wsS.getCell(r, 1).value = 'Cost per month';
  wsS.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
  r++;
  const KC = sheets.length + 3; // the period key column (grey) after Total
  head(wsS, r, ['Month', ...sheets.map((p) => p.name), 'Total', 'Period key']);
  r++;
  const mo1 = r;
  P.slice(0, NPk - 1).forEach((p) => {
    txt(wsS, r, [p.lab]);
    wsS.getCell(r, KC).value = p.key;
    wsS.getCell(r, KC).font = { name: A, size: 8, color: { argb: GREY } };
    let tot = 0;
    sheets.forEach((pt, si) => {
      const s = S('L_Amt', [['L_Bkt', is(pt.name)], YES, ['L_PK', key(`$${colL(KC)}${r}`, p.key)]]);
      setF(wsS.getCell(r, 2 + si), s.f, s.v);
      tot += s.v;
    });
    setF(wsS.getCell(r, KC - 1), `SUM(B${r}:${colL(KC - 2)}${r})`, tot);
    style(wsS, r, 2, KC - 1);
    r++;
  });
  wsS.addConditionalFormatting({
    ref: `A${mo1}:${colL(KC - 1)}${r - 1}`,
    rules: [
      { type: 'expression', priority: 1, formulae: [`$${colL(KC)}${mo1}=RepKey`], style: { fill: cfFill(CUTF), font: { bold: true } } },
    ],
  });
  r++;
  wsS.getCell(r, 1).value = 'Reconciliation to CJI3';
  wsS.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
  r++;
  const rc1 = r,
    recon = [
      ['CJI3 cost', 'CJI3_total', D.cost],
      ['– To date (counted up to the cut date)', 'C7', td.v],
      ['– Pending (posted after the cut date)', 'D7', pe.v],
      ['– Excluded (Include = No)', 'E7', ex.v],
      ['– Depreciation taken out', dep.f, dep.v],
      ['– Client deductions kept with revenue', cdw.f, cdw.v],
      ['– Not yet in CJI3, not counted', notIn.f, notIn.v],
      ['+ VAT in the amounts', vat.f, vat.v],
      ['+ Added: not yet in CJI3 / owner material at your rate', add.f, add.v],
    ];
  recon.forEach(([l, f, v]) => {
    txt(wsS, r, [l]);
    setF(wsS.getCell(r, 2), f, v);
    style(wsS, r, 2, 2, { n: NUM2 });
    r++;
  });
  txt(wsS, r, ['Difference (must be 0)'], { b: 1 });
  setF(wsS.getCell(r, 2), `ROUND(B${rc1}-SUM(B${rc1 + 1}:B${rc1 + 6})+B${rc1 + 7}+B${rc1 + 8},2)`, Math.round(diffV * 100) / 100);
  style(wsS, r, 2, 2, { n: CHK, b: 1 });
  const diffCell = `Summary!$B$${r}`;
  wsS.getColumn(1).width = 44;
  for (let c = 2; c <= Math.max(8, KC); c++) wsS.getColumn(c).width = 16;
  wsS.views = [{ showGridLines: false }];

  // ------------------------------------------------------------------ Expenses: PKG › Bucket › Item, a column per period
  const EC = 5, // first period column
    ET = EC + NPk, // To date
    EH = ET + 1; // helper columns: Row · PKG · Bucket · Item key
  title(
    wsE,
    'Expenses — PKG › Bucket › Item',
    note(
      'live: every amount is a SUMIFS on the Lines sheet – it follows the cut date (Summary B4) and the codes · the gold column is the cut month'
    )
  );
  head(wsE, 4, [
    'PKG / Bucket / Item',
    'Description',
    'MNL',
    'Cost element code',
    ...P.map((p) => p.lab),
    'To date',
    'Row',
    'PKG',
    'Bucket',
    'Item key',
  ]);
  const combos = new Map(); // pkg › part › item › amount (counted lines, any period)
  LN.forEach((l, j) => {
    if (col.L_Inc[j] !== 'Yes') return;
    const pk = col.L_PKG[j],
      k = pk + '\u0001' + l.p + '\u0001' + l.i;
    combos.set(k, (combos.get(k) || 0) + l.amt);
  });
  const pkgs = new Map();
  combos.forEach((v, k) => {
    if (Math.abs(v) < 0.005) return;
    const [pk, p, i] = k.split('\u0001');
    const m = pkgs.get(pk) || pkgs.set(pk, new Map()).get(pk),
      s = m.get(+p) || m.set(+p, []).get(+p);
    s.push(+i);
  });
  r = 5;
  const helper = (row, kind, pk, bn, ik) => {
    [kind, pk, bn, ik].forEach((v, i) => {
      const x = wsE.getCell(row, EH + i);
      x.value = v === '' || v === undefined ? null : v;
      x.font = { name: A, size: 8, color: { argb: GREY } };
    });
  };
  // a row ready for every PKG on the Lists sheet (owner, 16 Dec 2026) and for the spare rows there: a PKG typed on Lists gets
  // its row here at once. Each row reads its code from Lists; the lines with no PKG last.
  const E1 = 5;
  const itemRows = (m, pc, pkV, pkRef) =>
    [...m.keys()]
      .sort((a, b) => a - b)
      .forEach((pi) => {
        const pt = parts[pi],
          its = m.get(pi).sort((a, b) => a - b);
        txt(wsE, r, ['   ' + pt.name, its.length + (its.length === 1 ? ' item' : ' items')], { b: 1 });
        perRow(wsE, r, EC, [pc, ['L_Bkt', is(pt.name)]], 0, 0, { b: 1 });
        helper(r, 'Bucket', '', pt.name, '');
        if (pkRef) setF(wsE.getCell(r, EH + 1), pkRef, pkV);
        wsE.getRow(r).outlineLevel = 1;
        r++;
        const si = sheets.indexOf(pt);
        its.forEach((ii) => {
          const it = pt.items[ii],
            b = block[pi][ii];
          txt(wsE, r, ['      ' + (it.code || it.k), it.desc || '']);
          if (si >= 0) {
            const cr = codRange[si],
              mt = `MATCH($${colL(EH + 3)}${r},${cr.key},0)`;
            setF(wsE.getCell(r, 3), `IFERROR(INDEX(${cr.mnl},${mt})&"","")`, str(it.mnl));
            setF(wsE.getCell(r, 4), `IFERROR(INDEX(${cr.ce},${mt})&"","")`, str(it.ce));
          }
          perRow(wsE, r, EC, [pc], b[0], b[1]);
          helper(r, 'Item', '', pt.name, String(it.k));
          if (pkRef) setF(wsE.getCell(r, EH + 1), pkRef, pkV);
          wsE.getRow(r).outlineLevel = 2;
          r++;
        });
      });
  pkList.forEach((pk, li) => {
    const lref = `Lists!$E$${5 + li}`,
      href = `$${colL(EH + 1)}$${r}`,
      pc = ['L_PKG', { crit: `"="&${href}`, test: (x) => pk !== '' && lc(x) === lc(pk) }],
      o = { b: 1, f: pk ? 'FFDCE6F2' : 'FFF7F9FC' };
    txt(wsE, r, ['', pk ? '' : 'ready for a new PKG – type it on Lists, row ' + (5 + li)], o);
    setF(wsE.getCell(r, 1), `IF(${lref}="","(spare)",${lref}&"")`, pk || '(spare)');
    perRow(wsE, r, EC, [pc], 0, 0, { ...o, wrap: (f) => `IF(${href}="",0,${f})` });
    helper(r, 'PKG', '', '', '');
    setF(wsE.getCell(r, EH + 1), `${lref}&""`, pk);
    r++;
    if (pk && pkgs.get(pk)) itemRows(pkgs.get(pk), pc, pk, href);
  });
  // the lines with no PKG yet, by bucket and item
  {
    const pc = ['L_PKG', blank()],
      o = { b: 1, f: 'FFFCE4D6' };
    txt(wsE, r, ['(no PKG yet)', 'the lines with no PKG – type one on a Coding sheet'], o);
    perRow(wsE, r, EC, [pc], 0, 0, o);
    helper(r, 'PKG none', '', '', '');
    r++;
    if (pkgs.get('')) itemRows(pkgs.get(''), pc, '', '');
  }
  const rTot = r;
  txt(wsE, r, ['TOTAL counted'], { b: 1, f: 'FFDDEBF7' });
  let eTotTD = 0;
  for (let c = EC; c <= ET; c++) {
    let v = 0;
    for (let rr = E1; rr < rTot; rr++) if (/^PKG/.test(String(wsE.getCell(rr, EH).value || ''))) v += wsE.getCell(rr, c).value.result || 0;
    setF(wsE.getCell(r, c), `SUMIFS(${colL(c)}$${E1}:${colL(c)}$${rTot - 1},$${colL(EH)}$${E1}:$${colL(EH)}$${rTot - 1},"PKG*")`, v);
    if (c === ET) eTotTD = v;
  }
  style(wsE, r, EC, ET, { b: 1, f: 'FFDDEBF7' });
  r += 2;
  txt(wsE, r, ['Check: TOTAL counted − Lines up to the cut date'], { b: 1 });
  setF(wsE.getCell(r, ET), `ROUND(${colL(ET)}${rTot}-${td.f},2)`, Math.round((eTotTD - lineTD) * 100) / 100);
  style(wsE, r, ET, ET, { n: CHK, b: 1 });
  periodKeys(wsE, EC, rTot);
  [30, 40, 8, 12].forEach((w, i) => (wsE.getColumn(i + 1).width = w));
  for (let c = EC; c <= ET; c++) wsE.getColumn(c).width = 13;
  for (let c = EH; c < EH + 4; c++) wsE.getColumn(c).width = 9;
  wsE.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];
  const eTD = `Expenses!$${colL(ET)}$${rTot}`;

  // ------------------------------------------------------------------ GL: cost by cost element
  title(wsG, 'GL overview – cost by cost element', note('live: SUMIFS on the Lines sheet'));
  const GC = 4,
    GT = GC + NPk;
  head(wsG, 4, ['Cost element', 'Cost element name', 'Bucket(s)', ...P.map((p) => p.lab), 'To date']);
  const gls = new Map();
  LN.forEach((l) => {
    const k = str(l.gl),
      g = gls.get(k) || gls.set(k, { name: str(l.gln), bk: new Set() }).get(k);
    g.bk.add(parts[l.p].name);
  });
  r = 5;
  const gTot = new Array(NPk + 1).fill(0);
  [...gls]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .forEach(([k, g]) => {
      txt(wsG, r, [k || '(no cost element)', g.name, [...g.bk].join(', ')]);
      perRow(wsG, r, GC, [['L_GL', k ? is(k) : blank()]]).forEach((v, i) => (gTot[i] += v));
      r++;
    });
  txt(wsG, r, ['TOTAL cost'], { b: 1, f: 'FFDDEBF7' });
  for (let c = GC; c <= GT; c++) setF(wsG.getCell(r, c), `SUM(${colL(c)}5:${colL(c)}${r - 1})`, gTot[c - GC]);
  style(wsG, r, GC, GT, { b: 1, f: 'FFDDEBF7' });
  const gTD = `GL!$${colL(GT)}$${r}`,
    gTDv = gTot[NPk];
  periodKeys(wsG, GC, r);
  [14, 30, 26].forEach((w, i) => (wsG.getColumn(i + 1).width = w));
  for (let c = GC; c <= GT; c++) wsG.getColumn(c).width = 13;
  wsG.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: false }];

  // ------------------------------------------------------------------ WBS: each level includes everything below it
  title(wsW, 'WBS overview – cost by WBS element (each level includes everything below it)', note('live: SUMIFS on the Lines sheet'));
  const WC = 3,
    WT = WC + NPk;
  head(wsW, 4, ['WBS element', 'Name', ...P.map((p) => p.lab), 'To date', 'WBS']);
  const anc = (code) => {
    const i = code.indexOf('.');
    if (i < 0) return [code];
    const out = [code.slice(0, i)],
      re = /[.-]/g;
    re.lastIndex = i + 1;
    let mm;
    while ((mm = re.exec(code))) out.push(code.slice(0, mm.index));
    out.push(code);
    return [...new Set(out)];
  };
  const nodes = new Map(),
    leaf = new Set();
  LN.forEach((l) => {
    const w = str(l.wbs) || '(no WBS)';
    leaf.add(w);
    const a = w === '(no WBS)' ? [w] : anc(w);
    a.forEach((c, d) => {
      if (!nodes.has(c)) nodes.set(c, { d: d + 1, kids: new Set() });
      if (d) nodes.get(a[d - 1]).kids.add(c);
    });
  });
  r = 5;
  const wRow = new Map(),
    wVal = new Map(),
    order = [];
  const walk = (c) => {
    const x = nodes.get(c);
    order.push(c);
    wRow.set(c, r++);
    [...x.kids].sort().forEach(walk);
  };
  [...nodes]
    .filter(([, x]) => x.d === 1)
    .map(([c]) => c)
    .sort()
    .forEach(walk);
  // bottom-up: a node = its own lines (when lines carry exactly this code) + its children
  [...order].reverse().forEach((c) => {
    const x = nodes.get(c),
      rr = wRow.get(c),
      own = leaf.has(c) ? scan('L_Amt', [YES, ['L_WBS', c === '(no WBS)' ? blank() : is(c)]], 0, 0, true) : new Array(NPk).fill(0),
      kids = [...x.kids].sort();
    const v = own.slice();
    kids.forEach((k) => wVal.get(k).forEach((y, i) => i < NPk && (v[i] += y)));
    P.forEach((p, k) => {
      const cl = colL(WC + k),
        parts2 = [];
      if (leaf.has(c)) parts2.push(fx('L_Amt', [YES, ['L_WBS', c === '(no WBS)' ? blank() : is(c)], ['L_PK', key(cl + '$3', p.key)]]));
      kids.forEach((kd) => parts2.push(cl + wRow.get(kd)));
      setF(wsW.getCell(rr, WC + k), parts2.join('+') || '0', v[k]);
    });
    const tdv = v.slice(0, NPk - 1).reduce((a, b) => a + b, 0);
    setF(wsW.getCell(rr, WT), `SUM(${colL(WC)}${rr}:${colL(WT - 2)}${rr})`, tdv);
    wVal.set(c, v.concat([tdv]));
    txt(
      wsW,
      rr,
      ['   '.repeat(x.d - 1) + c, c === '(no WBS)' ? '' : (D.wbsNames || {})[c] || ''],
      x.d <= 2 ? { b: 1, f: x.d === 1 ? 'FFDCE6F2' : 'FFE9EFF7' } : {}
    );
    style(wsW, rr, WC, WT, x.d <= 2 ? { b: 1, f: x.d === 1 ? 'FFDCE6F2' : 'FFE9EFF7' } : {});
    wsW.getCell(rr, WT + 1).value = c;
    wsW.getCell(rr, WT + 1).font = { name: A, size: 8, color: { argb: GREY } };
    wsW.getRow(rr).outlineLevel = Math.min(7, x.d - 1);
  });
  txt(wsW, r, ['TOTAL cost'], { b: 1, f: 'FFDDEBF7' });
  const tops = order.filter((c) => nodes.get(c).d === 1);
  let wTDv = 0;
  for (let c = WC; c <= WT; c++) {
    const v = tops.reduce((s, t) => s + wVal.get(t)[c - WC], 0);
    setF(wsW.getCell(r, c), tops.map((t) => colL(c) + wRow.get(t)).join('+') || '0', v);
    if (c === WT) wTDv = v;
  }
  style(wsW, r, WC, WT, { b: 1, f: 'FFDDEBF7' });
  const wTD = `WBS!$${colL(WT)}$${r}`;
  periodKeys(wsW, WC, r);
  [34, 40].forEach((w, i) => (wsW.getColumn(i + 1).width = w));
  for (let c = WC; c <= WT; c++) wsW.getColumn(c).width = 13;
  wsW.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];

  // ------------------------------------------------------------------ PKG summary: Direct (PKG › MNL › cost element) and Indirect (cost element › MNL)
  title(
    wsP,
    'Cost Report Grand Summary — ' + D.project,
    note('live: AC = actual cost to the cut date (Summary B4), SUMIFS on the Lines sheet')
  );
  head(wsP, 4, ['Package', 'Name', 'AC to date', 'Share']);
  r = 5;
  const PS = D.ps || { direct: [], dirOther: [], indirect: [], indOther: [] },
    pLine = (a, b, f, v, o = {}, lvl = 0) => {
      txt(wsP, r, [a, b], o);
      setF(wsP.getCell(r, 3), f, v);
      setF(wsP.getCell(r, 4), `IF($C$TOT=0,0,C${r}/$C$TOT)`, lineTD ? v / lineTD : 0);
      style(wsP, r, 3, 4, o);
      wsP.getCell(r, 4).numFmt = '0.0%;[Red]-0.0%;"-"';
      if (lvl) wsP.getRow(r).outlineLevel = lvl;
      return r++;
    };
  const IND = ['L_PKG', is('Indirect')];
  const codeRow = (row, sec) => {
    if (row.li !== undefined) {
      // a PKG of the Lists sheet with no row above (or a spare row there): it reads its code from Lists
      const lref = `Lists!$E$${5 + row.li}`,
        pk = row.code,
        s = S('L_Amt', [YES, TD, ['L_PKG', { crit: `"="&${lref}`, test: (x) => pk !== '' && lc(x) === lc(pk) }]]),
        me = pLine('', '', `IF(${lref}="",0,${s.f})`, s.v, { b: 1, f: 'FFDCEBD5' }, 2);
      setF(wsP.getCell(me, 1), `IF(${lref}="","(spare)",${lref}&"")`, pk || '(spare)');
      setF(
        wsP.getCell(me, 2),
        `IF(${lref}="","ready for a new PKG on Lists, row ${5 + row.li}",Lists!$F$${5 + row.li}&"")`,
        pk ? pkName.get(pk) || '' : `ready for a new PKG on Lists, row ${5 + row.li}`
      );
      return { row: me, v: s.v };
    }
    // Direct: PKG › MNL › cost element · Indirect: cost element › MNL
    const base = sec === 'D' ? [YES, TD, ['L_PKG', is(row.code)]] : [YES, TD, IND, ['L_CE', row.ce ? is(row.ce) : blank()]];
    const s = S('L_Amt', base),
      me = pLine(sec === 'D' ? row.code : row.ce || '(no cost element)', row.name || '', s.f, s.v, { b: 1, f: 'FFDCEBD5' }, 2);
    (row.mnl || []).forEach((m) => {
      const mk = typeof m === 'string' ? m : m.k,
        mc = [...base, ['L_MNL', mk ? is(mk) : blank()]],
        sm = S('L_Amt', mc);
      pLine('   ' + (mk || '(no MNL)'), '', sm.f, sm.v, { fc: 'FF595959', f: 'FFF1F7EE' }, 3);
      if (sec === 'D')
        (m.ces || []).forEach((ce) => {
          const sc = S('L_Amt', [...mc, ['L_CE', ce.k ? is(ce.k) : blank()]]);
          pLine('      ' + (ce.k || '(no cost element)'), ce.name || '', sc.f, sc.v, { fc: GREY, f: 'FFF1F7EE' }, 4);
        });
    });
    return { row: me, v: s.v };
  };
  const section = (label, groups, other, sec) => {
    const sr = r;
    pLine(label, label, '0', 0, { b: 1, f: NAVY, fc: 'FFFFFFFF' });
    const gRows = [];
    let sv = 0;
    const grp = (name, rows, fc) => {
      if (!rows.length) return;
      const gr = r;
      pLine('', name, '0', 0, { b: 1, f: fc }, 1);
      const kids = rows.map((x) => codeRow(x, sec)),
        gv = kids.reduce((a, k) => a + k.v, 0);
      setF(wsP.getCell(gr, 3), kids.map((k) => 'C' + k.row).join('+'), gv);
      wsP.getCell(gr, 4).value = { formula: `IF($C$TOT=0,0,C${gr}/$C$TOT)`, result: lineTD ? gv / lineTD : 0 };
      gRows.push(gr);
      sv += gv;
    };
    groups.forEach((g) => grp(g.n, g.rows, 'FFD5D9E0'));
    grp(sec === 'D' ? 'PKGs not in a group' : 'Indirect cost elements not in a group', other, 'FFFFF1D6');
    if (sec === 'D') {
      // every other PKG on Lists, and its spare rows: a PKG typed there gets its row here at once
      const seen = new Set([...groups.flatMap((g) => g.rows), ...other].map((x) => lc(x.code)));
      grp(
        'Other PKGs on Lists',
        pkList.map((code, li) => ({ code, li })).filter((x) => !x.code || (!seen.has(lc(x.code)) && lc(x.code).trim() !== 'indirect')),
        'FFF1F1F1'
      );
    }
    setF(wsP.getCell(sr, 3), gRows.map((x) => 'C' + x).join('+') || '0', sv);
    wsP.getCell(sr, 4).value = { formula: `IF($C$TOT=0,0,C${sr}/$C$TOT)`, result: lineTD ? sv / lineTD : 0 };
    return { row: sr, v: sv };
  };
  const dS = section('Direct', PS.direct, PS.dirOther, 'D'),
    iS = section('Indirect', PS.indirect, PS.indOther, 'I'),
    na = S('L_Amt', [YES, TD, ['L_PKG', blank()]]),
    naR = pLine('', 'Not allocated – no PKG yet', na.f, na.v, { b: 1, f: 'FFFCE4D6', fc: 'FF9B2C2C' }),
    rest = lineTD - dS.v - iS.v - na.v,
    otR = r + 0,
    totR = r + 1;
  pLine(
    '',
    'PKG not on Lists – type it in a spare row on the Lists sheet',
    `C${totR}-C${dS.row}-C${iS.row}-C${naR}`,
    Math.abs(rest) < 0.005 ? 0 : rest,
    { b: 1, fc: 'FF9B2C2C' }
  );
  pLine('', 'Total', td.f, lineTD, { b: 1, f: 'FFFFE9A8', fc: 'FF9B2C2C' });
  for (let rr = 5; rr <= totR; rr++) {
    const x = wsP.getCell(rr, 4);
    if (x.value && x.value.formula) x.value = { ...x.value, formula: x.value.formula.replace(/\$C\$TOT/g, '$C$' + totR) };
  }
  const pOther = `'PKG summary'!$C$${otR}`;
  [16, 70, 18, 10].forEach((w, i) => (wsP.getColumn(i + 1).width = w));
  wsP.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];

  // ------------------------------------------------------------------ Checks: the tie to CJI3 inside Excel – each "✔ 0", red otherwise
  title(wsK, 'Checks – the tie to CJI3', note('each check is a formula: ✔ 0 when it ties, red otherwise'));
  wsK.getCell('A3').value = 'CJI3 cost (SAP total of the CJI3 files read)';
  wsK.getCell('C3').value = D.cost;
  wsK.getCell('C3').numFmt = NUM2;
  wsK.getCell('C3').font = { name: A, bold: true };
  wb.definedNames.add('Checks!$C$3', 'CJI3_total');
  head(wsK, 4, ['Check', 'What it compares', 'Difference']);
  const sapV = col.L_SAP.reduce((a, b) => a + b, 0),
    codV = codingCols.reduce((s, c, si) => s + (c.ws.getCell('D2').value.result || 0) * 1, 0) || 0;
  const cutY = +D.cut.slice(0, 4),
    cutM = +D.cut.slice(5, 7),
    cutDd = +D.cut.slice(8, 10),
    sameCut = `CutDate=DATE(${cutY},${cutM},${cutDd})`;
  const checks = [
    ['Every CJI3 line is on the Lines sheet', 'SAP amount of all lines − CJI3 cost', 'ROUND(SUM(L_SAP)-CJI3_total,2)', sapV - D.cost],
    ['Difference to CJI3', 'the reconciliation on Summary (shown on Summary F7)', `ROUND(${diffCell},2)`, diffV],
    [
      'Expenses',
      'TOTAL counted, To date − Lines up to the cut date: not 0 = a PKG that is not on Lists (type it in a spare row there)',
      `ROUND(${eTD}-Summary!$C$7,2)`,
      eTotTD - lineTD,
    ],
    ['GL', 'TOTAL cost, To date − Lines up to the cut date', `ROUND(${gTD}-Summary!$C$7,2)`, gTDv - lineTD],
    ['WBS', 'TOTAL cost, To date − Lines up to the cut date', `ROUND(${wTD}-Summary!$C$7,2)`, wTDv - lineTD],
    [
      'Coding sheets',
      'To date of every Coding sheet (each item reads its own block of Lines) − Lines up to the cut date: not 0 = the Lines sheet was re-sorted',
      `ROUND(${codingCols.map((c) => shn(c.ws.name) + '!$D$2').join('+') || '0'}-Summary!$C$7,2)`,
      codV - lineTD,
    ],
    [
      'PKG summary',
      'a PKG that is not on the Lists sheet has no row here: not 0 = type it in a spare row on Lists',
      `ROUND(${pOther},2)`,
      rest,
    ],
    [
      'Cut date = the tool’s cut',
      `not 0 = B4 is another month than the export (${D.cut}): the tool’s decisions (VAT, orders not settled, depreciation, client deductions) are as at the export – set the month in the tool`,
      `IF(${sameCut},0,1)`,
      0,
    ],
  ];
  checks.forEach(([a, b, f, v], i) => {
    const rr = 5 + i;
    txt(wsK, rr, [a, b]);
    setF(wsK.getCell(rr, 3), f, Math.abs(v) < 0.005 ? 0 : Math.round(v * 100) / 100);
    style(wsK, rr, 3, 3, { n: CHK, b: 1 });
    wsK.getCell(rr, 2).alignment = { wrapText: true, vertical: 'top' };
  });
  const kz = 4 + checks.length;
  wsK.addConditionalFormatting({
    ref: `C5:C${kz}`,
    rules: [
      { type: 'cellIs', operator: 'equal', priority: 1, formulae: ['0'], style: { fill: cfFill('FFE2EFDA') } },
      { type: 'cellIs', operator: 'notEqual', priority: 2, formulae: ['0'], style: { fill: cfFill('FFFCE4D6') } },
    ],
  });
  // information: the tool at the export (values)
  let ir = kz + 2;
  wsK.getCell(ir, 1).value = 'The tool at the export (values, for reference)';
  wsK.getCell(ir, 1).font = { name: A, bold: true, color: { argb: NAVY } };
  ir++;
  [
    ['Cut date', D.cut],
    ['To date', D.tool.toDate],
    ['This month', D.tool.thisM],
    ['Pending', D.tool.pend],
    ['Excluded', D.tool.excl],
    ['Difference to CJI3', D.tool.diff],
    ['Duplicate line keys', D.tool.dupes || 0],
    ['Lines with no bucket', D.tool.unclassified || 0],
    ['Lines with a code typed over', D.tool.typed || 0],
  ].forEach(([l, v]) => {
    txt(wsK, ir, [l, '', v]);
    if (typeof v === 'number') wsK.getCell(ir, 3).numFmt = NUM2;
    ir++;
  });
  wsK.getColumn(1).width = 34;
  wsK.getColumn(2).width = 70;
  wsK.getColumn(3).width = 18;
  wsK.views = [{ showGridLines: false }];
  wb.calcProperties = { ...(wb.calcProperties || {}), fullCalcOnLoad: true };
  return wb;
}
module.exports = { liveBook };
