'use strict';
// The Summary when the CJI3 is the only SAP file (owner, 29 Dec 2026): only what the CJI3 gives – no quantity, rate,
// subcontractor or codes. Cost group › SAP cost element, then by WBS element. c is what src/report.js hands over.

const { r2 } = require('./util');
const { tint } = require('./report-live');

function summary(c, wb) {
  const { sheet, title, head, put, widths, font, f, NUM, NAVY, GOLD, LIGHT, CUR } = c.kit,
    { rows, WHEN, sum, sumifs, is, share, bold, DASH } = c;
  const ws = sheet(wb, 'Summary', 'sum');
  title(ws, 'Cost Register – Summary from the CJI3', c.sub);
  const cut = c.P.cji.lines.filter((l) => l.date <= c.T.cut),
    cd = sum(cut.filter((l) => l.bucket === 'Revenue' && l.ce[0] !== '4')),
    cost = sum(cut.filter((l) => l.bucket !== 'Revenue' || l.ce[0] !== '4')),
    adj = r2(c.T.files.reduce((s, x) => s + x.added - x.taken, 0)),
    this_ = sum(rows, WHEN[1].has);
  // CJI3 cost − client deductions (+ Adjust) = cost to date, the difference must be 0
  const cards = [
    ['CJI3 cost', r2(cost)],
    ['Client deductions (not in cost)', cd],
    ...(adj ? [['Added (+) / taken out (−) on Adjust', adj]] : []),
    ['Cost to date', f('SUM(D_Amt)', c.to)],
    [`This month ${c.T.repLabel}`, f(sumifs([['D_PK', WHEN[1].crit]]), this_)],
  ];
  cards.push([
    'Difference to CJI3 (must be 0)',
    f(`ROUND(A5-B5${adj ? '+C5' : ''}-${adj ? 'D' : 'C'}5,2)`, r2(cost - cd + adj - c.to)),
    NUM.chk,
  ]);
  cards.forEach(([label, v, fmt], i) => {
    head(ws, 4, i + 1, [label], () => (label.startsWith('This month') ? GOLD : NAVY));
    put(ws, 5, i + 1, v, { fmt: fmt || NUM.amt, font: { size: 13, bold: true, color: { argb: 'FF' + NAVY } } });
    ws.getCell(5, i + 1).alignment = { horizontal: 'center', vertical: 'middle' };
  });
  ws.getRow(4).height = 28;

  let r = 7;
  const three = (list, conds, o = {}) => {
    WHEN.forEach((w, i) =>
      put(ws, r, 3 + i, f(sumifs([...conds, ['D_PK', w.crit]]), sum(list, w.has)), {
        ...o,
        fmt: NUM.amt,
        fill: o.fill || (i === 1 ? CUR : undefined),
      })
    );
    share(ws, r, 6, totalRow, sum(list, WHEN[2].has));
  };
  const total = () => {
    put(ws, r, 1, 'Total', { fill: LIGHT, font: bold });
    put(ws, r, 2, '', { fill: LIGHT });
    three(rows, [], { fill: LIGHT, font: bold });
    r++;
  };

  // ---- cost group › SAP cost element
  head(ws, r, 1, ['Cost group  ›  SAP cost element', 'SAP cost element name', ...c.HEAD3, '% of to date']);
  ws.getRow(r++).height = 22;
  const size = (list) => Math.abs(sum(list, WHEN[2].has));
  const groups = c.groups(rows, (x) => x.file).sort((a, b) => size(b.rows) - size(a.rows));
  const byGroup = groups.map((g) => ({
    ...g,
    ces: c.groups(g.rows, (x) => x.l.ce || DASH).sort((a, b) => size(b.rows) - size(a.rows)),
  }));
  let totalRow = r + byGroup.reduce((n, g) => n + 1 + g.ces.length, 0);
  for (const g of byGroup) {
    const style = { fill: tint(g.code), font: bold };
    put(ws, r, 1, g.code, style);
    put(ws, r, 2, '', style);
    three(g.rows, [['D_File', is(g.code)]], style);
    r++;
    for (const x of g.ces) {
      put(ws, r, 1, `   ${x.code}`);
      put(ws, r, 2, (x.rows.find((y) => y.l.cen) || { l: {} }).l.cen || c.nameless(x.rows));
      three(x.rows, [
        ['D_File', is(g.code)],
        ['D_GL', is(x.code)],
      ]);
      ws.getRow(r).outlineLevel = 1;
      r++;
    }
  }
  total();

  // ---- by WBS element
  r++;
  head(ws, r, 1, ['WBS element', 'WBS name', ...c.HEAD3, '% of to date']);
  ws.getRow(r++).height = 22;
  const wbs = c.groups(rows, (x) => x.l.wbs || DASH).sort((a, b) => size(b.rows) - size(a.rows));
  totalRow = r + wbs.length;
  for (const g of wbs) {
    put(ws, r, 1, g.code);
    put(ws, r, 2, (g.rows.find((x) => x.l.wbsText) || { l: {} }).l.wbsText || c.nameless(g.rows));
    three(g.rows, [['D_WBS', is(g.code)]]);
    r++;
  }
  total();
  ws.properties.outlineProperties = { summaryBelow: false };
  ws.properties.outlineLevelRow = 1;
  widths(ws, [42, 46, 17, 19, 22, 24]);
}

module.exports = { summary };
