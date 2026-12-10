'use strict';
// Register Builder – the two reports laid out as the Tool's Expenses pages (owner, Builder 0.3):
//  Indirect report: Head › Indirect code › GL, PKG = Indirect only, live SUMIFS on Lines with a project picker.
//  Expenses:        Project › Bucket › Item + its codes, figures as at export (fast; build again to refresh).
// Columns (both): [Earlier years] · every month from the first month (each year folds to its total) · To date · Avg per month · Avg last 3 months.
const { S, colL } = require('./xlsxw');
const { NO_MAP, ymLong, monthsBetween, r2 } = require('./engine');
const IND = require('./indirect');

// the month columns: a year's months (outline level 1, folded for past years) followed by its total
function monthCols(months, c0, lastYm) {
  const cols = [],
    years = [...new Set(months.map((m) => m.slice(0, 4)))];
  let c = c0;
  for (const y of years) {
    const ms = months.filter((m) => m.slice(0, 4) === y),
      open = y === lastYm.slice(0, 4);
    const mc = ms.map((m) => ({ kind: 'm', ym: m, c: c++, label: ymLong(m), hidden: !open }));
    cols.push(...mc, { kind: 'y', y, c: c++, label: y + ' total', from: mc[0].c, to: mc[mc.length - 1].c, collapsed: !open });
  }
  return cols;
}
const colWidths = (n0, mc, early) => {
  const w = n0.slice();
  if (early) w.push(14);
  for (const x of mc) w[x.c - 1] = x.kind === 'm' ? { w: 12, lvl: 1, hidden: x.hidden } : { w: 14, collapsed: x.collapsed };
  w.push(15, 14, 14);
  return w;
};
// Item of a line, as the Tool's buckets: material · PO · order (equipment) · GL
const EQ_B = ['Equipment / fuel', 'Fleet / transportation', 'House rent'];
const itemOf = (l, eqName) => {
  if (l.bucket === 'Material') return [l.mat || '(no material)', l.matDesc || ''];
  if (/^Subcontractor/.test(l.bucket)) return [l.po || '(no PO)', l.name || l.text || ''];
  if (EQ_B.includes(l.bucket)) return [l.order || '(no order)', (l.order && eqName && eqName.get(l.order)) || l.cen || ''];
  return [l.ce || '(no GL)', l.cen || ''];
};

// ---------------------------------------------------------------------------- Indirect report (live)
function indirectReport(ws, P, o) {
  const { T, pickN, lastYm, months, early, nMonths } = o;
  const LIVE = P.lines.filter((l) => !l.early && IND.isIndPkg(l.pkg));
  const E0 = early ? 3 : 0, // Earlier years column
    mc = monthCols(months, early ? 4 : 3, lastYm),
    cTD = mc[mc.length - 1].c + 1,
    cAv = cTD + 1,
    cA3 = cTD + 2;
  ws.o.cols = colWidths([18, 58], mc, early);
  ws.row(1, [{ v: 'Indirect per month', s: S.title }]);
  ws.row(2, [
    { v: 'Project', s: S.bold },
    { v: 'All', s: S.pick },
    { v: '◀ pick a project or All · PKG = Indirect only, as the Tool (Expenses › Indirect per month) · + / − folds', s: S.note },
  ]);
  ws.validation('B2', `Lists!$A$2:$A$${pickN + 1}`);
  // hidden helpers: B3 the project the formulas read, C3 the number of months for Avg per month
  const nArr = (o.projects || []).map((p) => nMonths(p));
  ws.row(
    3,
    [
      { v: 'helper (hidden)', s: S.note },
      { f: 'IF(B2="All","*",B2)', v: '*' },
      {
        f: `IF(B2="All",${nMonths('All')},_xlfn.XLOOKUP(B2,{${o.projects.map((p) => '"' + p.replace(/"/g, '""') + '"').join(',')}},{${nArr.join(',')}},${nMonths('All')}))`,
        v: nMonths('All'),
      },
    ],
    { hidden: true }
  );
  const HR = 5;
  const head = [
    { v: 'Head › Indirect code › GL', s: S.head },
    { v: 'Name', s: S.head },
  ];
  if (early) head.push({ v: 'Earlier years', s: S.head });
  for (const x of mc) head[x.c - 1] = x.kind === 'm' ? { v: x.ym + '-01', t: 'd', s: S.headM } : { v: x.label, s: S.head };
  head.push({ v: 'To date', s: S.head }, { v: 'Avg per month', s: S.head }, { v: 'Avg last 3 months', s: S.head });
  ws.row(HR, head, { ht: 30 });
  const last3 = mc.filter((x) => x.kind === 'm').slice(-3);
  const sumL = (fn) => r2(LIVE.filter(fn).reduce((a, l) => a + l.amt, 0));
  const sumE = (fn) => r2(P.lines.filter((l) => l.early && IND.isIndPkg(l.pkg) && fn(l)).reduce((a, l) => a + l.amt, 0));
  // one row of figures: crit = extra SUMIFS criteria (text), fn = the same test in JS (cached values), eCrit for EarlierYears
  const figRow = (r, label, name, crit, fn, eCrit, st) => {
    const cells = [label, name];
    if (early)
      cells.push(
        eCrit === null ? { v: '' } : { f: `SUMIFS(EarlierYears[Amount],EarlierYears[Project],$B$3${eCrit})`, v: sumE(fn), s: st.n }
      );
    let td = early && eCrit !== null ? sumE(fn) : 0,
      mSum = 0,
      l3 = 0;
    for (const x of mc) {
      if (x.kind === 'm') {
        const v = sumL((l) => fn(l) && l.ym === x.ym);
        mSum += v;
        if (last3.includes(x)) l3 += v;
        cells[x.c - 1] = { f: `SUMIFS(${T('amt')},${T('proj')},$B$3${crit},${T('ym')},${colL(x.c)}$${HR})`, v, s: st.n };
      } else {
        const v = r2(mc.filter((m) => m.kind === 'm' && m.c >= x.from && m.c <= x.to).reduce((a, m) => a + (cells[m.c - 1].v || 0), 0));
        td += v;
        cells[x.c - 1] = { f: `SUM(${colL(x.from)}${r}:${colL(x.to)}${r})`, v, s: st.y };
      }
    }
    const ys = mc.filter((x) => x.kind === 'y').map((x) => colL(x.c) + r);
    cells.push(
      { f: (early ? `${colL(E0)}${r}+` : '') + `SUM(${ys.join(',')})`, v: r2(td), s: st.y },
      { f: `IFERROR(${ys.length > 1 ? `SUM(${ys.join(',')})` : ys[0]}/$C$3,0)`, v: r2(mSum / nMonths('All')), s: st.n },
      {
        f: last3.length ? `SUM(${last3.map((x) => colL(x.c) + r).join(',')})/${last3.length}` : '0',
        v: last3.length ? r2(l3 / last3.length) : 0,
        s: st.n,
      }
    );
    cells[0] = { v: label, s: st.t };
    cells[1] = { v: name, s: st.t2 || st.t };
    return cells;
  };
  const ST_H = { t: S.sub, n: S.subAmt, y: S.subAmt },
    ST_C = { t: S.def, n: S.int, y: S.intB },
    ST_G = { t: S.note, n: S.int, y: S.int },
    ST_W = { t: S.warn, n: S.warnAmt, y: S.warnAmt },
    ST_T = { t: S.totTxt, n: S.totAmt, y: S.totAmt };
  const fq = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const PK = `,${T('pkg')},"Indirect"`;
  // heads (groups of the Indirect sheet) › codes with an amount › GLs
  const groups = [];
  const used = new Set(LIVE.filter((l) => l.ind).map((l) => l.ind));
  for (const l of P.lines.filter((l) => l.early && l.ind)) used.add(l.ind);
  for (const x of P.indRows) {
    if (!used.has(x.code)) continue;
    let g = groups.find((y) => y.n === (x.group || 'Other'));
    if (!g) groups.push((g = { n: x.group || 'Other', c: [] }));
    g.c.push(x);
  }
  let r = HR + 1;
  const headRows = [];
  const listed = new Set();
  for (const g of groups) {
    const hr = r++,
      codeRows = [];
    for (const x of g.c) {
      listed.add(x.code);
      const cr = r++;
      codeRows.push(cr);
      const gls = [...new Set(LIVE.filter((l) => l.ind === x.code).map((l) => l.ce))].sort();
      ws.row(
        cr,
        figRow(
          cr,
          x.code,
          x.name || '',
          `${PK},${T('ind')},$A${cr}`,
          (l) => l.ind === x.code,
          `,EarlierYears[PKG],"Indirect",EarlierYears[Indirect code],$A${cr}`,
          ST_C
        ),
        {
          lvl: 1,
          collapsed: gls.length > 0,
        }
      );
      for (const gl of gls) {
        const gr = r++,
          nm = (LIVE.find((l) => l.ce === gl) || {}).cen || '';
        ws.row(
          gr,
          figRow(gr, 'GL ' + gl, nm, `${PK},${T('ind')},$A${cr},${T('ce')},${fq(gl)}`, (l) => l.ind === x.code && l.ce === gl, null, ST_G),
          {
            lvl: 2,
            hidden: true,
          }
        );
      }
    }
    // head row: the sum of its codes
    const cells = figRow(
      hr,
      g.n,
      g.c.length + ' code' + (g.c.length === 1 ? '' : 's'),
      '',
      (l) => g.c.some((x) => x.code === l.ind),
      '',
      ST_H
    );
    for (let k = 2; k < cells.length; k++) {
      const c = colL(k + 1);
      if (cells[k] && cells[k].f !== undefined) cells[k] = { f: codeRows.map((x) => c + x).join('+'), v: cells[k].v, s: ST_H.n };
    }
    ws.row(hr, cells);
    headRows.push(hr);
  }
  // codes typed that are not on the list above (live: total of coded indirect minus the listed codes)
  const orow = r++;
  const lst = [...listed];
  const oc = figRow(
    orow,
    'Other codes',
    'Indirect code not on the Indirect codes list (or typed since this export)',
    `${PK},${T('ind')},"<>"`,
    (l) => !!l.ind && !listed.has(l.ind),
    `,EarlierYears[PKG],"Indirect",EarlierYears[Indirect code],"<>"`,
    ST_C
  );
  for (let k = 2; k < oc.length; k++) {
    if (!oc[k] || !oc[k].f || !/^SUMIFS/.test(oc[k].f)) continue;
    const c = colL(k + 1);
    oc[k] = { f: `${oc[k].f}-SUM(${headRows.length ? headRows.map((x) => c + x).join(',') : 0})`, v: oc[k].v, s: oc[k].s };
  }
  ws.row(orow, oc);
  void lst;
  const nrow = r++;
  ws.row(
    nrow,
    figRow(
      nrow,
      '⚠ No code',
      'PKG Indirect, Indirect code blank – type the code on Lines',
      `${PK},${T('ind')},""`,
      (l) => !l.ind,
      `,EarlierYears[PKG],"Indirect",EarlierYears[Indirect code],""`,
      ST_W
    )
  );
  const trow = r++;
  ws.row(
    trow,
    figRow(trow, 'Total indirect', '', PK, () => true, `,EarlierYears[PKG],"Indirect"`, ST_T)
  );
  r++;
  ws.row(r++, [
    {
      v: 'Heads = the Head column of the Indirect codes sheet. + opens a code (its GLs); + above a year total opens its months.',
      s: S.note,
    },
  ]);
  ws.row(r++, [
    {
      v: 'Live: the figures follow the PKG and Indirect code you type on Lines. Total indirect = every line with PKG Indirect.',
      s: S.note,
    },
  ]);
  ws.row(r++, [
    {
      v: "Avg per month = the month columns ÷ the project's months from its first month to the cut (All: from the first month). Avg last 3 months = the last 3 month columns ÷ 3.",
      s: S.note,
    },
  ]);
  ws.o.freeze = { x: 2, y: HR };
}

// ---------------------------------------------------------------------------- Expenses (as at export)
function expensesReport(ws, P, o) {
  const { lastYm, months, early, nMonths, COST } = o;
  const E0 = early ? 6 : 0,
    mc = monthCols(months, early ? 7 : 6, lastYm),
    last3 = mc.filter((x) => x.kind === 'm').slice(-3);
  ws.o.cols = colWidths([24, 55, 13, 9, 13], mc, early);
  ws.row(1, [{ v: 'Expenses per month', s: S.title }]);
  ws.row(2, [
    {
      v: `⚠ Figures as at this export (${P.now ? String(P.now).slice(0, 16).replace('T', ' ') : P.today}) – NOT live: a code you type on Lines shows here after the next build (drop this file in the Builder and export).`,
      s: S.warn,
    },
  ]);
  ws.row(3, [
    {
      v: 'Project › Bucket › Item, as the Tool (Expenses › Per month). + / − on the left opens a bucket; + above a year total opens its months.',
      s: S.note,
    },
  ]);
  const HR = 4;
  const head = ['Project › Bucket › Item', 'Description', 'PKG', 'MNL', 'Indirect code'].map((v) => ({ v, s: S.head }));
  if (early) head.push({ v: 'Earlier years', s: S.head });
  for (const x of mc) head[x.c - 1] = x.kind === 'm' ? { v: x.ym + '-01', t: 'd', s: S.headM } : { v: x.label, s: S.head };
  head.push({ v: 'To date', s: S.head }, { v: 'Avg per month', s: S.head }, { v: 'Avg last 3 months', s: S.head });
  ws.row(HR, head, { ht: 30 });
  // figures of a set of lines: [earlier, per month column…, to date, avg, avg3]
  const figs = (ls, n) => {
    const byM = new Map();
    let e = 0;
    for (const l of ls) {
      if (l.early) e += l.amt;
      else byM.set(l.ym, (byM.get(l.ym) || 0) + l.amt);
    }
    const cells = [];
    if (early) cells[E0 - 1] = r2(e);
    let td = e,
      ms = 0;
    for (const x of mc) {
      if (x.kind === 'm') {
        const v = r2(byM.get(x.ym) || 0);
        cells[x.c - 1] = v;
        ms += v;
      } else {
        const v = r2(mc.filter((m) => m.kind === 'm' && m.c >= x.from && m.c <= x.to).reduce((a, m) => a + cells[m.c - 1], 0));
        cells[x.c - 1] = v;
        td += v;
      }
    }
    const L = mc[mc.length - 1].c;
    cells[L] = r2(td);
    cells[L + 1] = r2(ms / n);
    cells[L + 2] = last3.length ? r2(last3.reduce((a, x) => a + cells[x.c - 1], 0) / last3.length) : 0;
    return cells;
  };
  const put = (r, lead, ls, n, st, ro) => {
    const f = figs(ls, n);
    const cells = lead.map((v, i) => ({ v, s: i === 0 ? st.t : st.t2 || st.t }));
    for (let k = 5; k < f.length; k++)
      if (f[k] !== undefined)
        cells[k] = { v: f[k], s: mc.some((x) => x.kind === 'y' && x.c === k + 1) || k === mc[mc.length - 1].c ? st.y : st.n };
    for (let k = lead.length; k < 5; k++) cells[k] = { v: '', s: st.t2 || st.t };
    ws.row(r, cells, ro);
  };
  const ST_P = { t: S.totTxt, n: S.totAmt, y: S.totAmt },
    ST_B = { t: S.sub, n: S.subAmt, y: S.subAmt },
    ST_I = { t: S.def, n: S.int, y: S.intB },
    ST_R = { t: S.note, n: S.int, y: S.int };
  let r = HR + 1;
  const projs = o.projects;
  const all = P.lines.filter((l) => l.bucket !== 'Revenue');
  for (const p of projs) {
    const pl = P.lines.filter((l) => l.proj === p),
      cost = pl.filter((l) => l.bucket !== 'Revenue'),
      n = nMonths(p);
    if (!pl.length) continue;
    put(r++, [p + ' – total expenses'], cost, n, ST_P);
    for (const b of [...COST, NO_MAP]) {
      const bl = cost.filter((l) => l.bucket === b);
      if (!bl.length || bl.every((l) => Math.abs(l.amt) < 0.005)) continue;
      // items + codes (a coded line makes its own row, as the Tool)
      const rows = new Map();
      for (const l of bl) {
        const [it, desc] = itemOf(l, P.eqName);
        const k = [it, l.pkg || '', l.mnl || '', l.ind || ''].join('\u0001');
        let x = rows.get(k);
        if (!x) rows.set(k, (x = { it, desc, pkg: l.pkg || '', mnl: l.mnl || '', ind: l.ind || '', ls: [], a: 0 }));
        x.ls.push(l);
        x.a += l.amt;
        if (!x.desc && desc) x.desc = desc;
      }
      const items = [...rows.values()].filter((x) => x.ls.some((l) => Math.abs(l.amt) >= 0.005) && Math.abs(x.a) >= 0.005);
      // the item with the largest amount first; its code rows together
      const itA = new Map();
      for (const x of items) itA.set(x.it, (itA.get(x.it) || 0) + Math.abs(x.a));
      items.sort((a, c) => itA.get(c.it) - itA.get(a.it) || String(a.it).localeCompare(String(c.it)) || Math.abs(c.a) - Math.abs(a.a));
      put(
        r++,
        [b, items.length + ' row' + (items.length === 1 ? '' : 's')],
        bl,
        n,
        b === NO_MAP ? { t: S.warn, n: S.warnAmt, y: S.warnAmt } : ST_B,
        { lvl: 1, collapsed: true }
      );
      for (const x of items) put(r++, [x.it, x.desc, x.pkg || '(no PKG yet)', x.mnl, x.ind], x.ls, n, ST_I, { lvl: 2, hidden: true });
    }
    const rv = pl.filter((l) => l.bucket === 'Revenue');
    if (rv.length) put(r++, ['Revenue', 'shown apart – not in the total'], rv, n, ST_R, { lvl: 1 });
    put(r++, ['Net = CJI3 total', 'total expenses + revenue – the same as Check (Amount now) and CJI3'], pl, n, ST_R, { lvl: 1 });
    r++;
  }
  if (projs.length > 1) {
    put(r++, ['Total expenses – all projects'], all, nMonths('All'), ST_P);
    const rv = P.lines.filter((l) => l.bucket === 'Revenue');
    if (rv.length) put(r++, ['Revenue – all projects', 'shown apart – not in the total'], rv, nMonths('All'), ST_R);
  }
  r++;
  ws.row(r++, [
    {
      v: 'Item = material (Material) · PO (Subcontractor) · order (Equipment, Fleet, House rent) · GL (the other buckets). One row per item and its codes.',
      s: S.note,
    },
  ]);
  ws.row(r++, [
    {
      v: 'Total expenses = every cost bucket (Revenue shown apart). It ties to Reports › Total cost; Net ties to Check and CJI3.',
      s: S.note,
    },
  ]);
  ws.row(r++, [
    {
      v: "Avg per month = the month columns ÷ the project's months from its first month to the cut. Avg last 3 months = the last 3 month columns ÷ 3.",
      s: S.note,
    },
  ]);
  ws.o.freeze = { x: 1, y: HR };
}

// the months shown and Avg per month's divisor (months from the project's first month to the cut)
function monthsOf(P) {
  const lastYm = (P.cut || P.today).slice(0, 7);
  const live = P.lines.filter((l) => !l.early && l.ym && l.ym <= lastYm).map((l) => l.ym);
  const first = live.length ? live.reduce((a, b) => (b < a ? b : a)) : lastYm;
  const months = monthsBetween(first, lastYm);
  const firstOf = new Map();
  for (const l of P.lines) if (!l.early && l.ym && (!firstOf.has(l.proj) || l.ym < firstOf.get(l.proj))) firstOf.set(l.proj, l.ym);
  const nMonths = (p) => Math.max(1, monthsBetween(p === 'All' ? first : firstOf.get(p) || first, lastYm).length);
  return { lastYm, months, nMonths };
}
module.exports = { indirectReport, expensesReport, monthsOf, itemOf };
