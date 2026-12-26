'use strict';
// Earlier years as one "Previous years" block, as in the owner's subcontractor tool (owner, 26 Dec 2026). The period key of
// that block is December of the year before the report year; the Opening balance (key 0) stays on its own.
const PREVIOUS = 'Previous years';
const pyEnd = (repKey) => (Math.floor(repKey / 100) - 1) * 100 + 12;
const isOld = (pk, repKey) => pk > 0 && pk <= pyEnd(repKey);

// the periods of a sheet: [{ pk, crit, has(line) }] – with roll-up, the months of earlier years are one entry
function periodsOf(lines, repKey, roll) {
  const all = [...new Set(lines.map((l) => l.pk))].sort((a, b) => a - b),
    old = roll ? all.filter((pk) => isOld(pk, repKey)) : [],
    one = (pk) => ({ pk, crit: `${pk}`, has: (l) => l.pk === pk });
  if (!old.length) return all.map(one);
  const py = { pk: pyEnd(repKey), py: true, crit: `">0",D_PK,"<="&${pyEnd(repKey)}`, has: (l) => isOld(l.pk, repKey) };
  return [...all.filter((pk) => pk === 0).map(one), py, ...all.filter((pk) => pk > pyEnd(repKey)).map(one)];
}

// the report's rows: the earlier years' lines that share item, codes, GL, WBS, PO and order become one row, the same totals
function rollRows(rows, repKey) {
  const out = [],
    m = new Map();
  for (const x of rows) {
    if (!isOld(x.pk, repKey)) {
      out.push(x);
      continue;
    }
    const l = x.l,
      k = JSON.stringify([x.fi, x.xk, x.pkg, x.mnl, x.ce, x.desc, l.ce, l.wbs, l.po, l.order, l.subName, l.unit]);
    let y = m.get(k);
    if (!y) {
      const keep = { date: '', period: PREVIOUS, docNo: '', docType: '', headerText: '', lineName: '', offset: '', source: '' };
      y = { ...x, pk: pyEnd(repKey), amt: 0, l: { ...l, ...keep, qty: 0 } };
      m.set(k, y);
      out.push(y);
    }
    y.amt = Math.round((y.amt + x.amt) * 100) / 100;
    y.l.qty = Math.round((y.l.qty + (l.qty || 0)) * 1e6) / 1e6;
  }
  return out.sort((a, b) => a.pk - b.pk || a.fi - b.fi);
}
module.exports = { PREVIOUS, pyEnd, isOld, periodsOf, rollRows };
