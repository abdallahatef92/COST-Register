'use strict';
// The Cost Register when its codes come live from the source files (owner, 29 Dec 2026). A code typed later must show here,
// so no sheet may list only the codes there were on the day it was made:
//   PKG Summary  indirect: every cost element of the code list · direct: rows that appear as codes are typed
//   Indirect     every cost element of the code list, month by month
//   Expenses     source file › item, with the item's codes beside it
// Every figure stays a formula on the Data sheet. c is what src/report.js hands over.

const { r2, colL } = require('./util');
const { IND_HEADS } = require('./indirect');

const SLOTS = 400; // rows kept for direct codes typed later
const BIG = 100000000, // the sort number of a direct row: package × BIG + MNL × MID + cost element
  MID = 10000;

// the column of each source file's Data sheet (src/teamfiles.js, src/theirs/); test/run.js checks them against the files
const LAYOUT = {
  material: { pkg: 'M', mnl: 'N', ce: 'O', id: 'AF' },
  subs: { pkg: 'Q', mnl: 'R', ce: 'S', id: 'AP' },
  ga: { pkg: 'K', mnl: 'L', ce: 'M', id: 'X' },
  assets: { pkg: 'K', mnl: 'L', ce: 'M', id: 'X' },
  orders: { pkg: 'Q', mnl: 'R', ce: 'S', id: 'AC' },
};

// the colour of each source file, as in the app: strong for its row, light for the rows under it
const TINT = {
  Material: ['BDD7EE', 'DDEBF7'],
  Subcontractors: ['F8CBAD', 'FCE4D6'],
  'G&A': ['C6E0B4', 'E2EFDA'],
  Orders: ['FFE699', 'FFF2CC'],
  Assets: ['D9D9D9', 'EDEDED'],
};
const tint = (name, i = 0) => (TINT[name] || TINT.Assets)[i];

// every head with all its cost elements, those with no cost yet too; codes outside the list under "Not in a group"
function allHeads(c, list) {
  const got = new Map(c.groups(list, (x) => x.ce).map((g) => [String(g.code).toLowerCase(), g])),
    out = [];
  for (const h of (c.P.prev && c.P.prev.heads) || IND_HEADS) {
    const items = h.c.map((code) => {
      const k = String(code).toLowerCase(),
        g = got.get(k);
      got.delete(k);
      return g || { code, rows: [] };
    });
    if (items.length) out.push({ name: h.n, items });
  }
  if (got.size) out.push({ name: 'Not in a group', items: [...got.values()].sort((a, b) => c.natural(a.code, b.code)) });
  return out;
}

// ------------------------------------------------------------------ _Codes: the direct codes, one row per item
// Works out which package, MNL and cost element rows PKG Summary needs, in the order they first appear.
function codesSheet(c, wb) {
  const ws = wb.addWorksheet('_Codes', { state: 'hidden' });
  ws.addRow(['PKG', 'PKG|MNL', 'PKG|MNL|CE', 'n1', 'n2', 'n3', 'k1', 'k2', 'k3', 'MNL', 'CE']);
  // the first line of each item, one that follows its item (not typed on its own line) where there is one
  const first = new Map();
  c.rows.forEach((x, i) => {
    const had = first.get(x.xk);
    if (!had || (had.x.l.typed && !x.l.typed)) first.set(x.xk, { x, r: 5 + i });
  });
  const seen = [new Map(), new Map(), new Map()],
    keys = [];
  let r = 2;
  for (const { x, r: d } of first.values()) {
    const direct = x.type === 'Direct',
      lv = direct ? [x.pkg, `${x.pkg} | ${x.mnl}`, `${x.pkg} | ${x.mnl} | ${x.ce}`] : ['', '', ''],
      fresh = [false, false, false];
    lv.forEach((k, i) => {
      const low = k.toLowerCase();
      if (k && !seen[i].has(low)) {
        seen[i].set(low, seen[i].size + 1);
        fresh[i] = true;
      }
    });
    const no = lv.map((k, i) => (k ? seen[i].get(k.toLowerCase()) : 0)),
      count = seen.map((m) => m.size);
    const sort = [
      fresh[0] ? no[0] * BIG : '',
      fresh[1] ? no[0] * BIG + no[1] * MID : '',
      fresh[2] ? no[0] * BIG + no[1] * MID + no[2] : '',
    ];
    sort.forEach((k, i) => k !== '' && keys.push({ key: k, level: i + 1, row: r - 1, pkg: x.pkg, mnl: x.mnl, ce: x.ce }));
    const cell = (col, formula, result) => (ws.getCell(r, col).value = { formula, result });
    cell(1, `IF(Data!$M$${d}="Direct",Data!$J$${d}&"","")`, lv[0]);
    cell(2, `IF(A${r}="","",A${r}&" | "&Data!$K$${d})`, lv[1]);
    cell(3, `IF(B${r}="","",B${r}&" | "&Data!$L$${d})`, lv[2]);
    ['A', 'B', 'C'].forEach((L, i) => {
      const n = colL(4 + i);
      cell(4 + i, `N(${n}${r - 1})+IF(${L}${r}="",0,IF(MATCH(${L}${r},${L}$2:${L}${r},0)=ROW()-1,1,0))`, count[i]);
    });
    const p = `INDEX(D$2:D${r},MATCH(A${r},A$2:A${r},0))*${BIG}`;
    const own = (L) => `MATCH(${L}${r},${L}$2:${L}${r},0)=ROW()-1`;
    cell(7, `IF(A${r}="","",IF(${own('A')},D${r}*${BIG},""))`, sort[0]);
    cell(8, `IF(B${r}="","",IF(${own('B')},${p}+E${r}*${MID},""))`, sort[1]);
    cell(9, `IF(C${r}="","",IF(${own('C')},${p}+INDEX(E$2:E${r},MATCH(B${r},B$2:B${r},0))*${MID}+F${r},""))`, sort[2]);
    cell(10, `Data!$K$${d}&""`, x.mnl);
    cell(11, `Data!$L$${d}&""`, x.ce);
    r++;
  }
  // the names of the codes, a table per level
  const names = [Object.entries(c.names.pkg || {}), c.MNL, Object.entries({ ...c.CE_NAMES, ...(c.names.ce || {}) })];
  names.forEach((list, i) =>
    list.forEach(([code, name], j) => {
      ws.getCell(j + 2, 13 + 2 * i).value = String(code);
      ws.getCell(j + 2, 14 + 2 * i).value = name;
    })
  );
  const tables = names.map((list, i) => `_Codes!$${colL(13 + 2 * i)}$2:$${colL(14 + 2 * i)}$${1 + Math.max(list.length, 1)}`);
  keys.sort((a, b) => a.key - b.key);
  return { last: Math.max(r - 1, 2), keys, tables };
}

// ------------------------------------------------------------------ PKG Summary
function pkgSummary(c, wb) {
  const { sheet, title, head, put, widths, f, NUM, LIGHT } = c.kit,
    { rows, WHEN, sum, sumifs, is, hue, bold, SHADE, DASH } = c;
  const ws = sheet(wb, 'PKG Summary', 'sum', 4);
  const codes = codesSheet(c, wb);
  title(ws, 'PKG Summary – direct and indirect cost', `${c.sub} · codes come from the source files`);
  head(ws, 4, 1, ['Code', 'Name', ...c.HEAD3, '% of to date']);
  ws.getRow(4).height = 28;
  const totalRow = 8;
  const share = (r, value) => put(ws, r, 6, f(`IFERROR(E${r}/E$${totalRow},0)`, c.to ? value / c.to : 0), { fmt: NUM.pct });
  const three = (r, list, conds, o = {}) => {
    WHEN.forEach((w, i) => put(ws, r, 3 + i, f(sumifs([...conds, ['D_PK', w.crit]]), sum(list, w.has)), { ...o, fmt: NUM.amt }));
    share(r, sum(list, WHEN[2].has));
  };
  const label = (r, code, name, style) => {
    put(ws, r, 1, code, style);
    put(ws, r, 2, name, style);
  };

  // the three totals, then their sum
  ['Direct', 'Indirect', 'Not coded'].forEach((type, i) => {
    label(5 + i, type === 'Not coded' ? type : `${type} cost`, '', { fill: SHADE, font: bold });
    three(
      5 + i,
      rows.filter((x) => x.type === type),
      [['D_Type', is(type)]],
      { fill: SHADE, font: bold }
    );
  });
  label(totalRow, 'Total', '', { fill: LIGHT, font: bold });
  three(totalRow, rows, [], { fill: LIGHT, font: bold });

  const section = (r, text) => {
    head(ws, r, 1, [text, '', '', '', '', '']);
  };
  // ---- indirect: head › cost element, every code of the list
  let r = totalRow + 2;
  section(r++, 'Indirect – head › cost element');
  const indirect = rows.filter((x) => x.type === 'Indirect'),
    heads = allHeads(c, indirect),
    headRows = [];
  for (const [n, h] of heads.entries()) {
    const hr = r++,
      style = { fill: hue(n, true), font: bold },
      list = h.items.flatMap((x) => x.rows);
    headRows.push(hr);
    label(hr, `   ${h.name}`, '', style);
    const from = r;
    for (const item of h.items) {
      label(r, `      ${item.code}`, c.ceName(item.code), { fill: hue(n) });
      three(
        r,
        item.rows,
        [
          ['D_Type', is('Indirect')],
          ['D_CE', is(item.code)],
        ],
        {}
      );
      ws.getRow(r).outlineLevel = 1;
      r++;
    }
    WHEN.forEach((w, i) => {
      const L = colL(3 + i);
      put(ws, hr, 3 + i, f(`SUM(${L}${from}:${L}${r - 1})`, sum(list, w.has)), { ...style, fmt: NUM.amt });
    });
    share(hr, sum(list, WHEN[2].has));
  }
  label(r, '   Other cost elements', 'typed, not in the code list', {});
  WHEN.forEach((w, i) => {
    const L = colL(3 + i);
    put(ws, r, 3 + i, f(`ROUND(${L}6-SUM(${headRows.map((n) => L + n).join(',') || 0}),2)`, 0), { fmt: NUM.amt });
  });
  share(r, 0);
  r += 2;

  // ---- what is still to code, by source file
  section(r++, 'Not coded – by source file');
  c.T.files.forEach((file, i) => {
    const list = rows.filter((x) => x.type === 'Not coded' && x.fi === i);
    if (!rows.some((x) => x.fi === i)) return;
    label(r, `   ${file.name}`, 'still to code', {});
    three(
      r,
      list,
      [
        ['D_Type', is('Not coded')],
        ['D_File', is(file.name)],
      ],
      {}
    );
    r++;
  });
  r++;

  // ---- direct: rows made by formulas, so codes typed later appear. Last, because the empty rows below are kept for them.
  section(r++, 'Direct – PKG › MNL › cost element');
  const other = r++,
    from = r,
    Z = codes.last,
    keys = `_Codes!$G$2:$I$${Z}`,
    col = (L) => `_Codes!$${L}$2:$${L}$${Z}`;
  for (let k = 1; k <= SLOTS; k++, r++) {
    const at = codes.keys[k - 1],
      lv = at ? at.level : 0;
    const list = at
      ? rows.filter(
          (x) =>
            x.type === 'Direct' &&
            x.pkg.toLowerCase() === at.pkg.toLowerCase() &&
            (lv < 2 || x.mnl.toLowerCase() === at.mnl.toLowerCase()) &&
            (lv < 3 || x.ce.toLowerCase() === at.ce.toLowerCase())
        )
      : [];
    const cell = (column, formula, result, fmt) => put(ws, r, column, f(formula, result), fmt ? { fmt } : {});
    // hidden helpers: H sort number, I level, J row on _Codes, K L M the codes
    cell(8, `IFERROR(SMALL(${keys},${k}),"")`, at ? at.key : '');
    cell(9, `IF(H${r}="","",IF(MOD(H${r},${BIG})=0,1,IF(MOD(H${r},${MID})=0,2,3)))`, at ? lv : '');
    cell(10, `IF(H${r}="","",MATCH(H${r},INDEX(${keys},0,I${r}),0))`, at ? at.row : '');
    cell(11, `IF(H${r}="","",INDEX(${col('A')},J${r}))`, at ? at.pkg : '');
    cell(12, `IF(H${r}="","",INDEX(${col('J')},J${r}))`, at ? at.mnl : '');
    cell(13, `IF(H${r}="","",INDEX(${col('K')},J${r}))`, at ? at.ce : '');
    const code = at ? [at.pkg, at.mnl, at.ce][lv - 1] : '';
    cell(1, `IF(H${r}="","",REPT("   ",I${r})&CHOOSE(I${r},K${r},L${r},M${r}))`, at ? '   '.repeat(lv) + code : '');
    const table = c.nameOf(lv, code);
    cell(2, `IF(H${r}="","",IFERROR(VLOOKUP(TRIM(A${r}),CHOOSE(I${r},${codes.tables.join(',')}),2,FALSE),""))`, table);
    WHEN.forEach((w, i) =>
      cell(
        3 + i,
        `IF($H${r}="","",SUMIFS(D_Amt,D_Type,"=Direct",D_PKG,"="&$K${r},D_MNL,IF($I${r}>=2,"="&$L${r},"*"),D_CE,IF($I${r}>=3,"="&$M${r},"*"),D_PK,${w.crit}))`,
        at ? sum(list, w.has) : '',
        NUM.amt
      )
    );
    cell(6, `IF(H${r}="","",IFERROR(E${r}/E$${totalRow},0))`, at ? (c.to ? sum(list, WHEN[2].has) / c.to : 0) : '', NUM.pct);
  }
  const to = r - 1;
  // what the rows do not show: a code typed on single lines only, or more codes than the rows kept for them
  label(other, '   Other direct codes', 'typed on single lines only', {});
  const top = codes.keys.slice(0, SLOTS).filter((k) => k.level === 1);
  WHEN.forEach((w, i) => {
    const L = colL(3 + i);
    const shown = r2(
      rows
        .filter((x) => x.type === 'Direct' && top.some((k) => k.pkg.toLowerCase() === x.pkg.toLowerCase()))
        .reduce((s, x) => (w.has(x) ? s + x.amt : s), 0)
    );
    put(
      ws,
      other,
      3 + i,
      f(`ROUND(${L}5-SUMIF($I$${from}:$I$${to},1,${L}${from}:${L}${to}),2)`, r2(sum(rows, (x) => x.type === 'Direct' && w.has(x)) - shown)),
      { fmt: NUM.amt }
    );
  });
  ws.addConditionalFormatting({
    ref: `A${from}:F${to}`,
    rules: [
      { type: 'expression', priority: 1, formulae: [`$I${from}=1`], style: { fill: c.cfFill('BDD7EE'), font: bold } },
      { type: 'expression', priority: 2, formulae: [`$I${from}=2`], style: { fill: c.cfFill('DDEBF7'), font: bold } },
    ],
  });
  for (let i = 8; i <= 13; i++) ws.getColumn(i).hidden = true;
  ws.properties.outlineProperties = { summaryBelow: false };
  ws.properties.outlineLevelRow = 1;
  widths(ws, [44, 66, 16, 18, 16, 12]);
}

// ------------------------------------------------------------------ Indirect, month by month
function indirect(c, wb) {
  const { sheet, title, head, put, widths, f, NUM, LIGHT, CUR } = c.kit,
    { rows, sum, sumifs, is, hue, bold } = c;
  const ws = sheet(wb, 'Indirect', 'month', 4);
  title(ws, 'Indirect cost – head › cost element, month by month', `${c.sub} · + / − folds the heads`);
  const list = rows.filter((x) => x.type === 'Indirect'),
    months = [...new Set(rows.map((x) => x.pk))].sort((a, b) => a - b),
    label = (pk) => (rows.find((x) => x.pk === pk) || {}).l.period;
  head(ws, 4, 1, ['Cost element', 'Name', ...months.map(label), 'To date']);
  ws.getRow(4).height = 28;
  const last = 2 + months.length,
    cols = [...months.map((pk) => (x) => x.pk === pk), () => true];
  let r = 5;
  const headRows = [];
  for (const [bi, b] of allHeads(c, list).entries()) {
    const hr = r++,
      style = { fill: hue(bi, true), font: bold },
      own = b.items.flatMap((x) => x.rows);
    headRows.push(hr);
    put(ws, hr, 1, b.name, style);
    put(ws, hr, 2, '', style);
    const from = r;
    for (const item of b.items) {
      put(ws, r, 1, `   ${item.code}`, { fill: hue(bi) });
      put(ws, r, 2, c.ceName(item.code), { fill: hue(bi) });
      months.forEach((pk, i) =>
        put(
          ws,
          r,
          3 + i,
          f(
            sumifs([
              ['D_Type', is('Indirect')],
              ['D_CE', is(item.code)],
              ['D_PK', pk],
            ]),
            sum(item.rows, (x) => x.pk === pk)
          ),
          { fmt: NUM.amt, fill: pk === c.rep ? CUR : undefined }
        )
      );
      put(ws, r, last + 1, f(`SUM(C${r}:${colL(last)}${r})`, sum(item.rows)), { fmt: NUM.amt, font: bold });
      ws.getRow(r).outlineLevel = 1;
      r++;
    }
    cols.forEach((has, i) => {
      const L = colL(3 + i);
      put(ws, hr, 3 + i, f(`SUM(${L}${from}:${L}${r - 1})`, sum(own, has)), { ...style, fmt: NUM.amt });
    });
  }
  const totals = (i, has) => {
    const conds = [['D_Type', is('Indirect')]];
    if (i < months.length) conds.push(['D_PK', months[i]]);
    return f(sumifs(conds), sum(list, has));
  };
  const other = r++;
  put(ws, other, 1, 'Other', {});
  put(ws, other, 2, 'typed, not in the code list', {});
  put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
  put(ws, r, 2, '', { fill: LIGHT });
  cols.forEach((has, i) => {
    const L = colL(3 + i);
    put(ws, r, 3 + i, totals(i, has), { fmt: NUM.amt, fill: LIGHT, font: bold });
    put(ws, other, 3 + i, f(`ROUND(${L}${r}-SUM(${headRows.map((n) => L + n).join(',') || 0}),2)`, 0), { fmt: NUM.amt });
  });
  ws.properties.outlineProperties = { summaryBelow: false };
  ws.properties.outlineLevelRow = 1;
  widths(ws, [14, 52, ...months.map(() => 13), 15]);
}

// ------------------------------------------------------------------ Expenses: source file › item
function expenses(c, wb) {
  const { sheet, title, head, put, widths, f, NUM } = c.kit,
    { rows, WHEN, sum, sumifs, hue, bold, SHADE, rep } = c;
  const ws = sheet(wb, 'Expenses', 'month', 4);
  title(ws, 'Expenses – source file › item', `${c.sub} · + / − folds the files · codes come from the source files`);
  head(ws, 4, 1, ['File / item', 'Description', 'Unit', 'PKG', 'MNL', 'Cost element', 'Qty', 'Rate', ...c.HEAD3]);
  ws.getRow(4).height = 28;
  const at = new Map(); // the first Data row of each item
  rows.forEach((x, i) => {
    const had = at.get(x.xk);
    if (!had || (had.x.l.typed && !x.l.typed)) at.set(x.xk, { x, r: 5 + i });
  });
  let r = 5;
  const spanned = (row, from, to, list, o) =>
    WHEN.forEach((w, i) => {
      const L = colL(9 + i);
      put(ws, row, 9 + i, f(`SUBTOTAL(9,${L}${from}:${L}${to})`, sum(list, w.has)), { ...o, fmt: NUM.amt });
    });
  for (const [fi, fileRows] of c
    .groups(rows, (x) => x.file)
    .sort((a, b) => a.rows[0].fi - b.rows[0].fi)
    .entries()) {
    const fr = r++,
      style = { fill: tint(fileRows.code), font: bold };
    put(ws, fr, 1, fileRows.code, style);
    for (let col = 2; col <= 8; col++) put(ws, fr, col, '', style);
    const items = c
      .groups(fileRows.rows, (x) => x.xk)
      .map((g) => ({ ...g, first: at.get(g.code), td: sum(g.rows) }))
      .sort((a, b) => Math.abs(b.td) - Math.abs(a.td));
    for (const g of items) {
      const x = g.first.x,
        d = g.first.r,
        qty = Math.round(g.rows.reduce((s, y) => s + (y.pk <= rep ? y.l.qty || 0 : 0), 0) * 1e6) / 1e6;
      put(ws, r, 1, `   ${x.code}`);
      put(ws, r, 2, x.desc);
      put(ws, r, 3, x.unit);
      put(ws, r, 4, f(`Data!$J$${d}&""`, x.pkg));
      put(ws, r, 5, f(`Data!$K$${d}&""`, x.mnl));
      put(ws, r, 6, f(`Data!$L$${d}&""`, x.ce));
      put(ws, r, 7, qty || null, { fmt: NUM.qty });
      put(ws, r, 8, f(`IF(N(G${r})=0,"",K${r}/G${r})`, qty ? g.td / qty : ''), { fmt: NUM.rate });
      WHEN.forEach((w, i) =>
        put(
          ws,
          r,
          9 + i,
          f(
            sumifs([
              ['D_XK', g.code],
              ['D_PK', w.crit],
            ]),
            sum(g.rows, w.has)
          ),
          { fmt: NUM.amt, fill: i === 1 ? c.kit.CUR : undefined }
        )
      );
      ws.getRow(r).outlineLevel = 1;
      r++;
    }
    spanned(fr, fr + 1, r - 1, fileRows.rows, style);
  }
  put(ws, r, 1, 'Total', { fill: SHADE, font: bold });
  for (let col = 2; col <= 8; col++) put(ws, r, col, '', { fill: SHADE });
  if (r > 5) spanned(r, 5, r - 1, rows, { fill: SHADE, font: bold });
  ws.properties.outlineProperties = { summaryBelow: false };
  ws.properties.outlineLevelRow = 1;
  widths(ws, [26, 56, 7, 12, 8, 13, 12, 12, 15, 18, 15]);
}

module.exports = { LAYOUT, tint, pkgSummary, indirect, expenses };
