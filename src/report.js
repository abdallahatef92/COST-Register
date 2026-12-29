'use strict';
// The combined report (owner, 25 Dec 2026): the five team files put together after their codes are read back. Read only – codes
// are changed in the team files. Summary, PKG Summary, Indirect (month by month), Expenses (PKG › file › item), GL, WBS, Data,
// Checks. Every figure is a formula on the Data sheet; client deductions stay outside cost.
//   reportBook(ExcelJS, T, P, { made, reads, link, only }) → { name, fileName, wb, links }
//     T = teamData(P), reads = the team files read back
//     link { hint: Map(line id → its row in its source file) }: the codes come live from the source files in the same folder
//     only: the CJI3 is the only SAP file – two sheets, Summary and Data (src/report-cji.js)
const { r2, colL, ymLabel } = require('./util');
const { kit } = require('./teamfiles');
const { checkTeamFiles } = require('./teamread');
const { rollRows } = require('./rollup');
const { lean } = require('./lean');
const { CE_NAMES, IND_HEADS } = require('./indirect');
const live = require('./report-live');
const cji = require('./report-cji');

const { sheet, title, head, put, widths, font, NUM, day, dmy, f, fill, cfFill, NAVY, GOLD, LIGHT, CUR, MUTED, MNL } = kit;

const DASH = '–'; // an empty code, so that a formula can ask for it
const SHADE = 'BDD7EE';
const { towHue, hslHex } = require('./theirs/material-engine');
// one colour per package or head, as on the team files
const hue = (i, strong) => hslHex(towHue(i), strong ? 62 : 70, strong ? 78 : 90);
const bold = { bold: true };
const sum = (rows, pred = () => true) => r2(rows.reduce((s, x) => (pred(x) ? s + x.amt : s), 0));
// a SUMIFS criterion that means "exactly this text"
const is = (v) => `"=${String(v).replace(/[~*?]/g, '~$&').replace(/"/g, '""')}"`;
const sumifs = (conds) => `SUMIFS(D_Amt${conds.map(([n, c]) => `,${n},${c}`).join('')})`;
const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
// rows grouped by a code, whatever its spelling (SUMIFS does not mind capitals either)
function groups(rows, get) {
  const m = new Map();
  for (const x of rows) {
    const k = String(get(x)).toLowerCase();
    (m.get(k) || m.set(k, { code: get(x), rows: [] }).get(k)).rows.push(x);
  }
  return [...m.values()];
}

// the engine's own lines that square a certificate with CJI3 to the piastre have no SAP cost element and no WBS
const nameless = (rows) => (rows.every((x) => x.l.source === 'Rounding') ? 'Rounding differences' : '');

function itemOf(fileId, o) {
  if (fileId === 'material') return { code: o.k, desc: o.vals[4], unit: o.vals[5] };
  if (fileId === 'subs')
    return o.bucket === 'Subcontractor' ? { code: o.vals[1], desc: o.vals[2], unit: o.vals[3] } : { code: '', desc: o.vals[0], unit: '' };
  if (fileId === 'orders') return { code: o.big.order, desc: o.big.orderName, unit: o.big.unit };
  return { code: o.gl || o.big.ce, desc: o.big.cen, unit: '' };
}

// every counted line of the five files, with the codes it ends up with. byItem: the item key leaves the codes out, as they
// can change after the file is made
function reportRows(T, byItem) {
  const rows = [],
    keys = new Map();
  T.files.forEach((file, fi) => {
    const items = new Map(file.items.map((o) => [o.no, o]));
    for (const l of file.lines) {
      const o = items.get(l.no),
        pkg = l.eff.pkg || DASH,
        mnl = l.eff.mnl || DASH,
        ce = l.eff.ce || DASH,
        type = pkg === DASH ? 'Not coded' : String(pkg).toLowerCase() === 'indirect' ? 'Indirect' : 'Direct',
        key = (byItem ? [fi, o.no] : [String(pkg).toLowerCase(), fi, o.no, String(mnl).toLowerCase(), String(ce).toLowerCase()]).join('¦');
      if (!keys.has(key)) keys.set(key, keys.size + 1);
      rows.push({ fi, file: file.name, ...itemOf(file.id, o), pkg, mnl, ce, type, xk: keys.get(key), pk: l.pk, amt: l.amt, l });
    }
  });
  return rows.sort((a, b) => a.pk - b.pk || a.fi - b.fi || (a.l.date < b.l.date ? -1 : a.l.date > b.l.date ? 1 : 0));
}

function reportBook(ExcelJS, T, P, opt = {}) {
  const made = opt.made || new Date().toISOString().slice(0, 10),
    reads = opt.reads || [],
    checks = checkTeamFiles(T, reads),
    linked = !!opt.link && !opt.only,
    every = reportRows(T, linked),
    rows = opt.roll === true ? rollRows(every, T.repKey) : every,
    rolled = rows.length < every.length,
    rep = T.repKey,
    names = (P.prev && P.prev.names) || { pkg: {}, ce: {} },
    pkgName = (c) => names.pkg[c] || '',
    ceName = (c) => names.ce[c] || CE_NAMES[c] || '',
    mnlName = (c) => (MNL.find(([k]) => k === String(c).toUpperCase()) || [])[1] || '';
  // Previous | This month | To date
  const WHEN = [
    { crit: `"<"&${rep}`, has: (x) => x.pk < rep },
    { crit: `${rep}`, has: (x) => x.pk === rep },
    { crit: `"<="&${rep}`, has: (x) => x.pk <= rep },
  ];
  const three = (ws, r, col, list, conds, o = {}) =>
    WHEN.forEach((w, i) =>
      put(ws, r, col + i, f(sumifs([...conds, ['D_PK', w.crit]]), sum(list, w.has)), {
        ...o,
        fmt: NUM.amt,
        fill: o.fill || (i === 1 ? CUR : undefined),
      })
    );
  const HEAD3 = ['Previous', `This month ${T.repLabel}`, 'To date'];
  const sub = `${T.project} · EGP · cut date ${dmy(T.cut)} · report month ${T.repLabel}`;
  const to = sum(rows);
  const share = (ws, r, col, totalRow, value) =>
    put(ws, r, col, f(`IFERROR(${colL(col - 1)}${r}/${colL(col - 1)}$${totalRow},0)`, to ? value / to : 0), { fmt: NUM.pct });
  let linkRowCol = '';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cost Register Tool';
  // the source files the codes are read from, in the order the formulas count them
  const links = linked ? T.files.map((x, fi) => ({ ...x, fi })).filter((x) => rows.some((r) => r.fi === x.fi)) : [],
    linkName = (file) => `${T.project} ${file.name} ${T.repLabel}.xlsx`;
  const c = {
    kit,
    T,
    P,
    rows,
    rep,
    to,
    sub,
    names,
    WHEN,
    HEAD3,
    DASH,
    SHADE,
    MNL,
    CE_NAMES,
    bold,
    sum,
    sumifs,
    is,
    hue,
    groups,
    natural,
    nameless,
    share,
    ceName,
    cfFill,
    nameOf: (level, code) => (!code ? '' : [pkgName, mnlName, ceName][level - 1](code)),
  };
  const done = () => ({
    name: 'Cost Register',
    fileName: `${T.project} Cost Register ${T.repLabel}.xlsx`,
    wb,
    links: links.map(linkName),
  });
  if (opt.only) {
    cji.summary(c, wb);
    dataSheet(['Subcontractor']);
    return done();
  }

  // ---------------------------------------------------------------- Summary
  {
    const ws = sheet(wb, 'Summary', 'sum');
    title(ws, 'Cost Register – Summary', sub);
    ws.getCell('A3').value = linked
      ? `Made ${dmy(made)}. Codes come from the source files in the same folder: open this file, choose Update links, and it follows. Keep the file names.`
      : `Made ${dmy(made)} by the Cost Register Tool from CJI3 and the source files. Read only: codes are changed in the source files.`;
    ws.getCell('A3').font = font({ size: 9, color: { argb: 'FF' + MUTED } });
    const cd = sum((P.cji.lines || []).filter((l) => l.bucket === 'Revenue' && l.ce[0] !== '4' && l.date <= T.cut));
    const coded = rows.filter((x) => x.pkg !== DASH && x.mnl !== DASH && x.ce !== DASH);
    const cards = [
      ['Previous (last month)', f(sumifs([['D_PK', WHEN[0].crit]]), sum(rows, WHEN[0].has)), NUM.amt],
      [`This month · ${T.repLabel}`, f(sumifs([['D_PK', WHEN[1].crit]]), sum(rows, WHEN[1].has)), NUM.amt],
      ['To date', f(sumifs([['D_PK', WHEN[2].crit]]), to), NUM.amt],
      ['Client deductions (not in cost)', cd, NUM.amt],
      linked
        ? [
            'Not coded to date',
            f(
              sumifs([
                ['D_Type', is('Not coded')],
                ['D_PK', WHEN[2].crit],
              ]),
              sum(rows, (x) => x.type === 'Not coded' && x.pk <= rep)
            ),
            NUM.amt,
          ]
        : ['Rows to code', checks.reduce((s, c) => s + c.toCode, 0), NUM.int],
      [
        'Coded – share of To date',
        f(
          `IFERROR(${sumifs([
            ['D_PKG', `"<>${DASH}"`],
            ['D_MNL', `"<>${DASH}"`],
            ['D_CE', `"<>${DASH}"`],
            ['D_PK', WHEN[2].crit],
          ])}/${sumifs([['D_PK', WHEN[2].crit]])},0)`,
          to ? sum(coded) / to : 0
        ),
        NUM.pct,
      ],
    ];
    cards.forEach(([label, v, fmt], i) => {
      head(ws, 5, i + 1, [label], () => (i === 1 ? GOLD : NAVY));
      put(ws, 6, i + 1, v, { fmt, fill: i === 1 ? CUR : undefined, font: { size: 14, bold: true, color: { argb: 'FF' + NAVY } } });
    });
    ws.getRow(5).height = 28;
    let r = 8;
    const section = (text) => {
      const c = ws.getCell(r, 1);
      c.value = text;
      c.font = font({ size: 12, bold: true, color: { argb: 'FF' + NAVY } });
      r++;
    };

    section('1. By source file');
    head(ws, r, 1, ['Source file', ...HEAD3, ...(linked ? ['Not coded to date'] : ['Rows to code', 'Read back'])]);
    const t0 = ++r;
    const uncoded = (list) => sum(list, (x) => x.type === 'Not coded' && x.pk <= rep);
    T.files.forEach((file, i) => {
      const list = rows.filter((x) => x.fi === i),
        c = checks[i];
      put(ws, r, 1, file.name);
      three(ws, r, 2, list, [['D_File', is(file.name)]]);
      if (linked)
        put(
          ws,
          r,
          5,
          f(
            sumifs([
              ['D_File', is(file.name)],
              ['D_Type', is('Not coded')],
              ['D_PK', WHEN[2].crit],
            ]),
            uncoded(list)
          ),
          { fmt: NUM.amt }
        );
      else {
        put(ws, r, 5, c.toCode, { fmt: NUM.int });
        put(ws, r, 6, c.received ? '✔' : c.rows ? 'not yet' : 'nothing to code', { align: 'center' });
      }
      r++;
    });
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    ['B', 'C', 'D', 'E'].forEach((L, i) =>
      put(
        ws,
        r,
        2 + i,
        f(
          `SUM(${L}${t0}:${L}${r - 1})`,
          i < 3 ? sum(rows, WHEN[i].has) : linked ? uncoded(rows) : checks.reduce((s, c) => s + c.toCode, 0)
        ),
        { fmt: i < 3 || linked ? NUM.amt : NUM.int, fill: LIGHT, font: bold }
      )
    );
    if (!linked) put(ws, r, 6, '', { fill: LIGHT });
    r += 2;

    section('2. Direct and indirect');
    head(ws, r, 1, ['Cost', ...HEAD3, '% of to date']);
    r++;
    const totalRow = r + 3;
    for (const type of ['Direct', 'Indirect', 'Not coded']) {
      const list = rows.filter((x) => x.type === type);
      put(ws, r, 1, type);
      three(ws, r, 2, list, [['D_Type', is(type)]]);
      share(ws, r, 5, totalRow, sum(list, WHEN[2].has));
      r++;
    }
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    three(ws, r, 2, rows, [], { fill: LIGHT, font: bold });
    share(ws, r, 5, totalRow, to);
    r += 2;

    section('3. Cost per month');
    head(ws, r, 1, ['Month', ...T.files.map((x) => x.name), 'Total', 'Cumulative']);
    const m0 = ++r;
    let cum = 0;
    const months = [...new Set(rows.map((x) => x.pk))].sort((a, b) => a - b);
    const n = T.files.length;
    for (const pk of months) {
      const list = rows.filter((x) => x.pk === pk),
        cur = pk === rep,
        o = { fill: cur ? CUR : undefined };
      put(ws, r, 1, list[0].l.period, { ...o, font: { bold: cur } });
      T.files.forEach((file, i) =>
        put(
          ws,
          r,
          2 + i,
          f(
            sumifs([
              ['D_File', is(file.name)],
              ['D_PK', pk],
            ]),
            sum(list, (x) => x.fi === i)
          ),
          { ...o, fmt: NUM.amt }
        )
      );
      cum = r2(cum + sum(list));
      put(ws, r, n + 2, f(`SUM(B${r}:${colL(n + 1)}${r})`, sum(list)), { ...o, fmt: NUM.amt, font: bold });
      put(ws, r, n + 3, f(`SUM(${colL(n + 2)}$${m0}:${colL(n + 2)}${r})`, cum), { ...o, fmt: NUM.amt });
      r++;
    }
    widths(ws, [30, 16, 16, 16, 18, 16, 16, 16]);
  }

  // the heads that have a cost, each with its cost elements in the head's own order; the rest under "Not in a group"
  const headsOf = (ces) => {
    const left = new Map(ces.map((c) => [String(c.code).toLowerCase(), c])),
      out = [];
    for (const h of (P.prev && P.prev.heads) || IND_HEADS) {
      const items = [];
      for (const code of h.c) {
        const k = String(code).toLowerCase();
        if (left.has(k)) items.push(left.get(k));
        left.delete(k);
      }
      if (items.length) out.push({ name: h.n, items });
    }
    if (left.size) out.push({ name: 'Not in a group', items: [...left.values()].sort((a, b) => natural(a.code, b.code)) });
    return out;
  };

  if (linked) {
    live.pkgSummary(c, wb);
    live.indirect(c, wb);
    live.expenses(c, wb);
  }
  // ---------------------------------------------------------------- PKG Summary
  if (!linked) {
    const ws = sheet(wb, 'PKG Summary', 'sum', 4);
    title(ws, 'PKG Summary – Direct: PKG › MNL › cost element · Indirect: head › cost element › MNL', `${sub} · + / − folds the groups`);
    head(ws, 4, 1, ['Code', 'Name', ...HEAD3, '% of to date']);
    ws.getRow(4).height = 28;
    // the rows are listed first, so that the total row is known for the shares
    const out = [];
    const add = (level, code, name, list, conds) => out.push({ level, code, name, list, conds });
    const block = (type, order) => {
      const list = rows.filter((x) => x.type === type),
        base = [['D_Type', is(type)]];
      add(0, type === 'Not coded' ? 'Not coded' : type + ' cost', '', list, base);
      order(list, base);
    };
    block('Direct', (list, base) => {
      for (const p of groups(list, (x) => x.pkg).sort((a, b) => natural(a.code, b.code))) {
        const c1 = [...base, ['D_PKG', is(p.code)]];
        add(1, p.code, pkgName(p.code), p.rows, c1);
        for (const m of groups(p.rows, (x) => x.mnl).sort((a, b) => natural(a.code, b.code))) {
          const c2 = [...c1, ['D_MNL', is(m.code)]];
          add(2, m.code, mnlName(m.code), m.rows, c2);
          for (const c of groups(m.rows, (x) => x.ce).sort((a, b) => natural(a.code, b.code)))
            add(3, c.code, ceName(c.code), c.rows, [...c2, ['D_CE', is(c.code)]]);
        }
      }
    });
    block('Indirect', (list, base) => {
      for (const h of headsOf(groups(list, (x) => x.ce))) {
        add(
          1,
          h.name,
          '',
          h.items.flatMap((c) => c.rows),
          null
        );
        for (const c of h.items) {
          const c1 = [...base, ['D_CE', is(c.code)]];
          add(2, c.code, ceName(c.code), c.rows, c1);
          for (const m of groups(c.rows, (x) => x.mnl).sort((a, b) => natural(a.code, b.code)))
            add(3, m.code, mnlName(m.code), m.rows, [...c1, ['D_MNL', is(m.code)]]);
        }
      }
    });
    block('Not coded', (list, base) => {
      T.files.forEach((file, i) => {
        const l = list.filter((x) => x.fi === i);
        if (l.length) add(1, file.name, 'still to code', l, [...base, ['D_File', is(file.name)]]);
      });
    });
    const totalRow = 5 + out.length;
    let n = -1;
    out.forEach((o, i) => {
      if (o.level === 1) n++;
      const r = 5 + i,
        style = o.level === 0 ? { fill: SHADE, font: bold } : o.level === 1 ? { fill: hue(n, true), font: bold } : {},
        tint = o.level > 1 ? { fill: hue(n), font: o.level === 2 ? bold : undefined } : style;
      put(ws, r, 1, '   '.repeat(o.level) + o.code, tint);
      put(ws, r, 2, o.name, tint);
      if (o.conds) three(ws, r, 3, o.list, o.conds, style);
      else {
        // a head: the sum of its cost element rows (the level below it, up to the next head or block)
        const kids = [];
        for (let j = i + 1; j < out.length && out[j].level > o.level; j++) if (out[j].level === o.level + 1) kids.push(5 + j);
        WHEN.forEach((w, k) =>
          put(ws, r, 3 + k, f(`SUM(${kids.map((n) => colL(3 + k) + n).join(',')})`, sum(o.list, w.has)), {
            ...style,
            fmt: NUM.amt,
            fill: style.fill,
          })
        );
      }
      share(ws, r, 6, totalRow, sum(o.list, WHEN[2].has));
      if (o.level) ws.getRow(r).outlineLevel = o.level;
    });
    put(ws, totalRow, 1, 'Total', { fill: SHADE, font: bold });
    put(ws, totalRow, 2, '', { fill: SHADE });
    three(ws, totalRow, 3, rows, [], { fill: SHADE, font: bold });
    share(ws, totalRow, 6, totalRow, to);
    ws.properties.outlineProperties = { summaryBelow: false };
    ws.properties.outlineLevelRow = 3;
    widths(ws, [44, 66, 16, 18, 16, 12]);
  }

  // ---------------------------------------------------------------- Indirect, month by month
  if (!linked) {
    const ws = sheet(wb, 'Indirect', 'month', 4);
    title(ws, 'Indirect cost – head › cost element, month by month', `${sub} · + / − folds the heads`);
    const list = rows.filter((x) => x.type === 'Indirect'),
      months = [...new Set(rows.map((x) => x.pk))].sort((a, b) => a - b),
      label = (pk) => (rows.find((x) => x.pk === pk) || {}).l.period,
      ces = groups(list, (x) => x.ce);
    head(ws, 4, 1, ['Cost element', 'Name', ...months.map(label), 'To date']);
    ws.getRow(4).height = 28;
    const blocks = headsOf(ces);
    let r = 5;
    const last = 2 + months.length;
    const cols = [...months.map((pk) => (x) => x.pk === pk), () => true];
    const spanned = (row, from, to_, l, o) =>
      cols.forEach((has, i) => {
        const L = colL(3 + i);
        put(ws, row, 3 + i, f(`SUBTOTAL(9,${L}${from}:${L}${to_})`, sum(l, has)), { ...o, fmt: NUM.amt });
      });
    for (const [bi, b] of blocks.entries()) {
      const hr = r++,
        style = { fill: hue(bi, true), font: bold };
      put(ws, hr, 1, b.name, style);
      put(ws, hr, 2, '', style);
      for (const c of b.items) {
        put(ws, r, 1, '   ' + c.code, { fill: hue(bi) });
        put(ws, r, 2, ceName(c.code), { fill: hue(bi) });
        months.forEach((pk, i) =>
          put(
            ws,
            r,
            3 + i,
            f(
              sumifs([
                ['D_Type', is('Indirect')],
                ['D_CE', is(c.code)],
                ['D_PK', pk],
              ]),
              sum(c.rows, (x) => x.pk === pk)
            ),
            { fmt: NUM.amt, fill: pk === rep ? CUR : undefined }
          )
        );
        put(ws, r, last + 1, f(`SUM(C${r}:${colL(last)}${r})`, sum(c.rows)), { fmt: NUM.amt, font: bold });
        ws.getRow(r).outlineLevel = 1;
        r++;
      }
      spanned(
        hr,
        hr + 1,
        r - 1,
        b.items.flatMap((c) => c.rows),
        style
      );
    }
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    put(ws, r, 2, '', { fill: LIGHT });
    if (r > 5) spanned(r, 5, r - 1, list, { fill: LIGHT, font: bold });
    else cols.forEach((_, i) => put(ws, r, 3 + i, 0, { fmt: NUM.amt, fill: LIGHT, font: bold }));
    ws.properties.outlineProperties = { summaryBelow: false };
    ws.properties.outlineLevelRow = 1;
    widths(ws, [14, 52, ...months.map(() => 13), 15]);
  }

  // ---------------------------------------------------------------- Expenses: PKG › source file › item
  if (!linked) {
    const ws = sheet(wb, 'Expenses', 'month', 4);
    title(ws, 'Expenses – PKG › source file › item', `${sub} · + / − folds the groups`);
    head(ws, 4, 1, ['PKG / file / item', 'Description', 'Unit', 'MNL', 'Cost element', 'Qty', 'Rate', ...HEAD3]);
    ws.getRow(4).height = 28;
    let r = 5;
    const spanned = (row, from, to_, list, o) =>
      WHEN.forEach((w, i) => {
        const L = colL(8 + i);
        put(ws, row, 8 + i, f(`SUBTOTAL(9,${L}${from}:${L}${to_})`, sum(list, w.has)), { ...o, fmt: NUM.amt });
      });
    const rankPkg = (p) => (p.code === DASH ? 2 : String(p.code).toLowerCase() === 'indirect' ? 1 : 0);
    for (const [pi, p] of groups(rows, (x) => x.pkg)
      .sort((a, b) => rankPkg(a) - rankPkg(b) || natural(a.code, b.code))
      .entries()) {
      const pr = r++,
        style = { fill: hue(pi, true), font: bold };
      put(ws, pr, 1, p.code === DASH ? 'Not coded' : p.code, style);
      put(ws, pr, 2, pkgName(p.code), style);
      for (let c = 3; c <= 7; c++) put(ws, pr, c, '', style);
      for (const fileRows of groups(p.rows, (x) => x.file).sort((a, b) => a.rows[0].fi - b.rows[0].fi)) {
        const fr = r++,
          fs = { fill: hue(pi), font: bold };
        put(ws, fr, 1, '   ' + fileRows.code, fs);
        for (let c = 2; c <= 7; c++) put(ws, fr, c, '', fs);
        ws.getRow(fr).outlineLevel = 1;
        const items = groups(fileRows.rows, (x) => x.xk)
          .map((g) => ({ ...g, first: g.rows[0], td: sum(g.rows) }))
          .sort((a, b) => Math.abs(b.td) - Math.abs(a.td));
        for (const g of items) {
          const x = g.first,
            qty = Math.round(g.rows.reduce((s, y) => s + (y.pk <= rep ? y.l.qty || 0 : 0), 0) * 1e6) / 1e6;
          put(ws, r, 1, '      ' + x.code);
          put(ws, r, 2, x.desc);
          put(ws, r, 3, x.unit);
          put(ws, r, 4, x.mnl);
          put(ws, r, 5, x.ce);
          put(ws, r, 6, qty || null, { fmt: NUM.qty });
          put(ws, r, 7, f(`IF(N(F${r})=0,"",J${r}/F${r})`, qty ? g.td / qty : ''), { fmt: NUM.rate });
          three(ws, r, 8, g.rows, [['D_XK', g.code]]);
          ws.getRow(r).outlineLevel = 2;
          r++;
        }
        spanned(fr, fr + 1, r - 1, fileRows.rows, fs);
      }
      spanned(pr, pr + 1, r - 1, p.rows, style);
    }
    put(ws, r, 1, 'Total', { fill: SHADE, font: bold });
    for (let c = 2; c <= 7; c++) put(ws, r, c, '', { fill: SHADE });
    if (r > 5) spanned(r, 5, r - 1, rows, { fill: SHADE, font: bold });
    ws.properties.outlineProperties = { summaryBelow: false };
    ws.properties.outlineLevelRow = 2;
    widths(ws, [26, 50, 7, 8, 13, 12, 12, 15, 18, 15]);
  }

  // ---------------------------------------------------------------- GL (SAP cost element) and WBS
  {
    const ws = sheet(wb, 'GL', 'sum', 4);
    title(ws, 'By SAP cost element (GL)', `${sub} · the source file columns are to date`);
    head(ws, 4, 1, ['SAP cost element', 'Name', ...T.files.map((x) => x.name), ...HEAD3]);
    ws.getRow(4).height = 28;
    let r = 5;
    const n = T.files.length;
    const gls = groups(rows, (x) => x.l.ce || DASH).sort((a, b) => natural(a.code, b.code));
    for (const g of gls) {
      put(ws, r, 1, g.code);
      put(ws, r, 2, (g.rows.find((x) => x.l.cen) || { l: {} }).l.cen || nameless(g.rows));
      T.files.forEach((file, i) =>
        put(
          ws,
          r,
          3 + i,
          f(
            sumifs([
              ['D_GL', is(g.code)],
              ['D_File', is(file.name)],
              ['D_PK', WHEN[2].crit],
            ]),
            sum(g.rows, (x) => x.fi === i)
          ),
          { fmt: NUM.amt }
        )
      );
      three(ws, r, 3 + n, g.rows, [['D_GL', is(g.code)]]);
      r++;
    }
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    put(ws, r, 2, '', { fill: LIGHT });
    for (let i = 0; i < n + 3; i++) {
      const L = colL(3 + i),
        v = i < n ? sum(rows, (x) => x.fi === i) : sum(rows, WHEN[i - n].has);
      put(ws, r, 3 + i, gls.length ? f(`SUM(${L}5:${L}${r - 1})`, v) : 0, { fmt: NUM.amt, fill: LIGHT, font: bold });
    }
    widths(ws, [12, 34, ...T.files.map(() => 15), 15, 18, 15]);
  }
  {
    const ws = sheet(wb, 'WBS', 'sum', 4);
    title(ws, 'By WBS element', sub);
    head(ws, 4, 1, ['WBS element', 'Name', ...HEAD3]);
    ws.getRow(4).height = 28;
    let r = 5;
    const list = groups(rows, (x) => x.l.wbs || DASH).sort((a, b) => natural(a.code, b.code));
    for (const g of list) {
      put(ws, r, 1, g.code);
      put(ws, r, 2, (g.rows.find((x) => x.l.wbsText) || { l: {} }).l.wbsText || nameless(g.rows));
      three(ws, r, 3, g.rows, [['D_WBS', is(g.code)]]);
      r++;
    }
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    put(ws, r, 2, '', { fill: LIGHT });
    for (let i = 0; i < 3; i++) {
      const L = colL(3 + i);
      put(ws, r, 3 + i, list.length ? f(`SUM(${L}5:${L}${r - 1})`, sum(rows, WHEN[i].has)) : 0, {
        fmt: NUM.amt,
        fill: LIGHT,
        font: bold,
      });
    }
    widths(ws, [22, 44, 15, 18, 15]);
  }

  dataSheet();

  // ---------------------------------------------------------------- Data: every line behind the figures
  function dataSheet(without = []) {
    const ws = sheet(wb, 'Data', 'month', 4);
    title(
      ws,
      rolled
        ? 'Data – this year line by line, earlier years as “Previous years”'
        : opt.only
          ? 'Data – every line of the CJI3'
          : 'Data – every line of the five source files',
      `${sub} · every figure of this report is a sum of these lines`
    );
    const t = (h, w, v, fmt, name) => ({ h, w, v, fmt, name });
    const cols = [
      t('Source file', 15, (x) => x.file, null, 'D_File'),
      t('Period', 9, (x) => x.l.period),
      t('Posting date', 11, (x) => day(x.l.date), NUM.date),
      t('Item', 12, (x) => x.code),
      t('Description', 58, (x) => x.desc),
      t('SAP cost element', 11, (x) => x.l.ce || DASH, '@', 'D_GL'),
      t('SAP cost element name', 24, (x) => x.l.cen),
      t('WBS element', 18, (x) => x.l.wbs || DASH, null, 'D_WBS'),
      t('WBS name', 42, (x) => x.l.wbsText),
      t('PKG', 11, (x) => x.pkg, '@', 'D_PKG'),
      t('MNL', 8, (x) => x.mnl, '@', 'D_MNL'),
      t('Cost element', 12, (x) => x.ce, '@', 'D_CE'),
      t('Direct / Indirect', 11, (x) => x.type, null, 'D_Type'),
      t('Qty', 11, (x) => x.l.qty || null, NUM.qty),
      t('Unit', 6, (x) => x.l.unit),
      t('Amount', 14, (x) => x.amt, NUM.amt, 'D_Amt'),
      t('Subcontractor', 22, (x) => x.l.subName),
      t('PO', 11, (x) => x.l.po),
      t('Order', 11, (x) => x.l.order),
      t('Document', 13, (x) => x.l.docNo),
      t('Document type', 9, (x) => x.l.docType),
      t('Header text', 18, (x) => x.l.headerText),
      t('Name', 20, (x) => x.l.lineName),
      t('Offsetting account', 22, (x) => x.l.offset),
    ].filter((col) => !without.includes(col.h));
    const hidden = [t('Period key', 8, (x) => x.pk, null, 'D_PK'), t('Item key', 8, (x) => x.xk, null, 'D_XK')];
    if (linked)
      hidden.push(
        t('Line id', 26, (x) => x.l.id),
        t('Link row', 9, () => null)
      );
    const all = [...cols, ...hidden];
    // the codes of a line are read from its source file: the row there is kept in Link row, found again when rows move
    const linkNo = new Map(links.map((x, i) => [x.fi, i + 1])),
      idCol = colL(all.length - 1),
      rowCol = colL(all.length),
      text = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const linkCells = (x, r) => {
      const n = linkNo.get(x.fi);
      if (!n) return null;
      const layout = live.LAYOUT[T.files[x.fi].id],
        column = (L) => `'[${n}]Data'!$${L}:$${L}`,
        ids = column(layout.id),
        hint = opt.link.hint && opt.link.hint.get(x.l.id),
        found = `MATCH($${idCol}${r},${ids},0)`,
        row = `$${rowCol}${r}`;
      const code = (L, made) =>
        f(
          `IFERROR(IF(${row}=0,${text(made)},IF(INDEX(${column(L)},${row})&""="",${text(DASH)},INDEX(${column(L)},${row})&"")),${text(made)})`,
          made
        );
      const [p, m, e] = ['PKG', 'MNL', 'Cost element'].map((h) => colL(cols.findIndex((col) => col.h === h) + 1));
      return {
        PKG: code(layout.pkg, x.pkg),
        MNL: code(layout.mnl, x.mnl),
        'Cost element': code(layout.ce, x.ce),
        'Direct / Indirect': f(`IF(${p}${r}="${DASH}","Not coded",IF(${p}${r}="Indirect","Indirect","Direct"))`, x.type),
        'Link row': f(hint ? `IFERROR(IF(INDEX(${ids},${hint})=$${idCol}${r},${hint},${found}),0)` : `IFERROR(${found},0)`, hint || 0),
      };
    };
    head(
      ws,
      4,
      1,
      all.map((c) => c.h)
    );
    ws.getRow(4).height = 28;
    const slim = opt.lean ? lean(wb, ws) : null;
    rows.forEach((x, i) => {
      const lk = linked ? linkCells(x, 5 + i) : null;
      all.forEach((col, j) => {
        const live_ = lk && lk[col.h];
        put(ws, 5 + i, j + 1, live_ || col.v(x), {
          fmt: live_ ? undefined : col.fmt || undefined,
          fill: j === 1 && x.pk === rep ? CUR : undefined,
        });
      });
      if (slim) slim.row(5 + i);
    });
    const RZ = 4 + Math.max(rows.length, 1);
    all.forEach((c, j) => c.name && wb.definedNames.add(`Data!$${colL(j + 1)}$5:$${colL(j + 1)}$${RZ}`, c.name));
    hidden.forEach((c, j) => (ws.getColumn(cols.length + j + 1).hidden = true));
    if (linked) linkRowCol = rowCol;
    let r = RZ + 1;
    const amt = cols.findIndex((c) => c.h === 'Amount') + 1;
    cols.forEach((c, j) =>
      put(ws, r, j + 1, j === 0 ? 'Total' : j + 1 === amt ? f(`SUM(D_Amt)`, to) : '', {
        fill: LIGHT,
        font: bold,
        fmt: j + 1 === amt ? NUM.amt : undefined,
      })
    );
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: RZ, column: cols.length } };
    widths(
      ws,
      all.map((c) => c.w)
    );
  }

  // ---------------------------------------------------------------- Checks
  {
    const ws = sheet(wb, 'Checks', 'check');
    title(ws, 'Checks', sub);
    head(ws, 4, 1, [
      'Source file',
      ...(linked
        ? ['Codes read from', 'Lines', 'Lines found there']
        : ['Read back', 'Rows', 'Rows to code', 'Lines coded on Data', 'Rows missing in the file', 'File of another month']),
      'In this report',
      'In CJI3',
      'Difference (must be 0)',
    ]);
    ws.getRow(4).height = 28;
    let r = 5;
    const at = linked ? 5 : 8, // the column of "In this report"
      [inRep, inCji] = [colL(at), colL(at + 1)];
    T.files.forEach((file, i) => {
      const c = checks[i];
      put(ws, r, 1, file.name);
      if (linked) {
        const n = rows.filter((x) => x.fi === i).length;
        put(ws, r, 2, n ? linkName(file) : 'no lines');
        put(ws, r, 3, n, { fmt: NUM.int });
        // 0 here after Update links = the file is not in the folder, or was renamed
        put(ws, r, 4, f(`COUNTIFS(D_File,${is(file.name)},Data!$${linkRowCol}$5:$${linkRowCol}$${4 + rows.length},">0")`, n), {
          fmt: NUM.int,
        });
      } else {
        put(ws, r, 2, c.received ? '✔' : c.rows ? 'not yet' : 'nothing to code');
        put(ws, r, 3, c.rows, { fmt: NUM.int });
        put(ws, r, 4, c.toCode, { fmt: NUM.int });
        put(ws, r, 5, c.lineCodes, { fmt: NUM.int });
        put(ws, r, 6, c.missingRows, { fmt: NUM.int });
        put(ws, r, 7, c.wrongMonth ? 'yes – check' : '', {});
      }
      put(
        ws,
        r,
        at,
        f(
          sumifs([['D_File', is(file.name)]]),
          sum(rows, (x) => x.fi === i)
        ),
        { fmt: NUM.amt }
      );
      // CJI3, with what was added to it or taken out on Adjust
      const basis = r2(file.cji + file.added - file.taken);
      put(ws, r, at + 1, basis, { fmt: NUM.amt });
      put(ws, r, at + 2, f(`ROUND(${inRep}${r}-${inCji}${r},2)`, r2(sum(rows, (x) => x.fi === i) - basis)), { fmt: NUM.chk });
      r++;
    });
    r += 2;
    const cut = P.cji.lines.filter((l) => l.date <= T.cut),
      cd = sum(cut.filter((l) => l.bucket === 'Revenue' && l.ce[0] !== '4')),
      cost = sum(cut.filter((l) => l.bucket !== 'Revenue' || l.ce[0] !== '4')),
      out = T.files.flatMap((x) => x.out),
      b = r;
    const adj = r2(T.files.reduce((s, x) => s + x.added - x.taken, 0));
    const lines = [
      ['CJI3 up to the cut date (every cost line)', cost, NUM.amt],
      ['of which client deductions – shown apart, not in cost', cd, NUM.amt],
      ['Cost in this report', f('SUM(D_Amt)', to), NUM.amt],
      ...(adj ? [['Added (+) / taken out (−) on Adjust', adj, NUM.amt]] : []),
      ['Difference (must be 0)', f(`ROUND(B${b}-B${b + 1}${adj ? `+B${b + 3}` : ''}-B${b + 2},2)`, r2(cost - cd + adj - to)), NUM.chk],
      ['Shown in the source files, not counted (not in CJI3 yet, after the cut) – lines', out.length, NUM.int],
      ['Their amount', sum(out), NUM.amt],
    ];
    for (const [label, v, fmt] of lines) {
      put(ws, r, 1, label);
      put(ws, r, 2, v, { fmt, font: bold });
      r++;
    }
    widths(ws, linked ? [66, 34, 9, 18, 16, 16, 18] : [66, 18, 8, 12, 12, 14, 14, 16, 16, 16]);
  }

  return done();
}

module.exports = { reportBook, reportRows };
