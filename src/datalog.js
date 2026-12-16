'use strict';
// The data log of one build: every file read, what it covers, how its cut looks (cumulative / one month / fiscal year / snapshot),
// how it is merged, and which file gave each month. Stored with the build (META.dlog) and in the data file, so the next build can compare.
const { r2 } = require('./util');
const { baseName } = require('./io');

const ymOf = (d) => String(d || '').slice(0, 7);
// how a file is cut, from the months it covers
function cutType(first, last, earliest) {
  if (!first) return 'Snapshot';
  if (first === last) return 'One month';
  if (first.slice(0, 4) === last.slice(0, 4) && (first.endsWith('-01') || last.endsWith('-12'))) return 'Fiscal year ' + first.slice(0, 4);
  if (first === earliest) return 'Cumulative · project to date';
  return 'Period';
}
// overlaps: months that two or more files cover (the merge rule decides; the log shows it)
function overlapsOf(files) {
  const out = [];
  for (let i = 0; i < files.length; i++)
    for (let j = i + 1; j < files.length; j++) {
      const a = files[i],
        b = files[j];
      if (!a.first || !b.first) continue;
      const f = a.first > b.first ? a.first : b.first,
        l = a.last < b.last ? a.last : b.last;
      if (f <= l) out.push({ a: a.name, b: b.name, from: f, to: l });
    }
  return out;
}

// CJI3 cost (not revenue) per WBS element and month: { wbs: { 'yyyy-mm': amount } }
function cjiWbs(lines) {
  const w = {};
  for (const l of lines) {
    if (!l.ym || l.ce[0] === '4') continue;
    const m = w[l.wbs || '(no WBS)'] || (w[l.wbs || '(no WBS)'] = {});
    m[l.ym] = r2((m[l.ym] || 0) + l.amt);
  }
  return w;
}

// The CJI3 summary (steps preview › CJI3 summary, owner 16 Dec 2026): the CJI3 cost by bucket, cost element, WBS element, document type
// and posting month, and the lines worth a look – figured here so the page only shows them. Cost = every line whose GL does not start
// with 4 (revenue apart, as META.cost). Summed in cents: every list adds up to the CJI3 cost exactly (difference 0).
// Lists: [key, name, lines, amount], largest amount first · bk: the bucket of each line after the rules (Revenue's non-4 lines = Client
// deductions) · mon: [yyyy-mm, '', lines, amount] in month order.
function cjiSummary(P) {
  const ct = (v) => Math.round(v * 100),
    add = (m, k, nm, a) => {
      const e = m.get(k) || m.set(k, [k, nm || '', 0, 0]).get(k);
      e[2]++;
      e[3] += a;
    },
    bk = new Map(),
    ce = new Map(),
    wbs = new Map(),
    ty = new Map(),
    mon = new Map(),
    mb = new Map(); // month × bucket (the stacked month chart)
  let n = 0,
    a = 0,
    rn = 0,
    ra = 0,
    negN = 0,
    negA = 0,
    zero = 0,
    zy = 0;
  for (const l of P.cji.lines) {
    const c = ct(l.amt);
    if (l.ce[0] === '4') {
      rn++;
      ra += c;
      continue;
    }
    n++;
    a += c;
    add(bk, l.bucket === 'Revenue' ? 'Client deductions' : l.bucket, '', c);
    add(ce, l.ce, l.cen, c);
    add(wbs, l.wbs || '(no WBS)', l.wbsName, c);
    add(ty, l.type, '', c);
    add(mon, l.ym || '(no date)', '', c);
    {
      const b = l.bucket === 'Revenue' ? 'Client deductions' : l.bucket,
        k = l.ym || '(no date)',
        e = mb.get(k) || mb.set(k, {}).get(k);
      e[b] = (e[b] || 0) + c;
    }
    if (c < 0) {
      negN++;
      negA += c;
    } else if (c === 0) zero++;
    if (l.type === 'ZY') zy++;
  }
  const out = (m, byKey) =>
    [...m.values()]
      .map((e) => [e[0], e[1], e[2], e[3] / 100])
      .sort((x, y) => (byKey ? (x[0] < y[0] ? -1 : 1) : Math.abs(y[3]) - Math.abs(x[3]) || (x[0] < y[0] ? -1 : 1)));
  return {
    n,
    amt: a / 100,
    rev: [rn, ra / 100], // revenue (4xxxxxxx): kept out of the cost
    bk: out(bk),
    ce: out(ce),
    wbs: out(wbs),
    ty: out(ty),
    mon: out(mon, true),
    mb: Object.fromEntries([...mb].map(([k, e]) => [k, Object.fromEntries(Object.entries(e).map(([b, v]) => [b, v / 100]))])), // month → bucket → cost
    neg: [negN, negA / 100], // credit lines (amount below 0)
    zero, // lines with amount 0
    zy: [zy, P.zyPaired || 0], // ZY accrual reversals · paired with their equal-and-opposite line
  };
}

function dataLog(P, o) {
  const files = [],
    cov = {},
    ovl = [];
  // CJI3
  const cf = P.cji.files.map((f) => ({ ...f, fm: ymOf(f.first), lm: ymOf(f.last) })),
    ce =
      cf
        .map((f) => f.fm)
        .filter(Boolean)
        .sort()[0] || '';
  cf.forEach((f) =>
    files.push({
      src: 'cji3',
      name: f.name,
      first: f.fm,
      last: f.lm,
      lastDate: String(f.last || '').slice(0, 10),
      cut: cutType(f.fm, f.lm, ce),
      rows: f.lines,
      used: f.lines - f.dropped,
      amt: f.cost,
      merge: 'Document + posting row + fiscal year',
      note: f.conflicts ? f.conflicts + ' lines differ from another file (later file kept)' : '',
    })
  );
  cov.cji3 = P.cji.cov || {};
  overlapsOf(cf.map((f) => ({ name: f.name, first: f.fm, last: f.lm }))).forEach((x) =>
    ovl.push({ src: 'cji3', ...x, rule: 'counted once (same document + row + year)' })
  );
  // ZSCPRG01 + ZSCSRV1
  if (P.prog) {
    (P.prog.files || []).forEach((f) =>
      files.push({
        src: 'zscprg01',
        name: f.name,
        first: ymOf(f.first),
        last: ymOf(f.last),
        lastDate: String(f.last || '').slice(0, 10),
        cut: 'Cumulative · by invoice serial',
        rows: f.rows,
        used: f.used,
        certs: f.certs,
        pos: f.pos,
        merge: 'PO + serial + item + line · latest file wins',
        note: '',
      })
    );
    const c = {};
    for (const x of P.prog.certs || []) {
      const ym = ymOf(x.date);
      if (!ym) continue;
      const e = c[ym] || (c[ym] = { n: 0, amt: 0 });
      e.n++;
      e.amt += x.amt;
    }
    Object.values(c).forEach((e) => {
      e.amt = r2(e.amt);
    });
    cov.zscprg01 = c;
  }
  if (P.serv)
    (P.serv.files || []).forEach((f) =>
      files.push({
        src: 'zscsrv1',
        name: f.name,
        first: '',
        last: '',
        cut: 'Snapshot · PO services',
        rows: f.rows,
        used: f.rows,
        pos: f.pos,
        merge: 'Titles, units and types of works per PO',
        note: '',
      })
    );
  // ZSCD04 – subcontractor deductions (information on the PO register)
  if (P.ded) {
    P.ded.files.forEach((f) =>
      files.push({
        src: 'zscd04',
        name: f.name,
        first: ymOf(f.first),
        last: ymOf(f.last),
        lastDate: f.last,
        cut: 'Deductions per invoice · not in cost',
        rows: f.rows,
        used: f.used,
        amt: f.amt,
        merge: 'Entry sheet + PO + serial + type · latest file wins',
        note: f.badDate ? f.badDate + ' rows with a mistyped year (left out of the dates)' : '',
      })
    );
    cov.zscd04 = P.ded.cov;
  }
  // ZINTC1
  if (P.Z) {
    P.Z.files.forEach((f) =>
      files.push({
        src: 'zintc1',
        name: f.name,
        first: f.first,
        last: f.last,
        cut: cutType(f.first, f.last, ''),
        rows: f.rows,
        used: f.used,
        amt: f.amt,
        merge: 'Order + month · newest file wins',
        note: f.dropped ? f.dropped + ' rows dropped (a newer file has that order and month)' : '',
      })
    );
    cov.zintc1 = P.Z.cov || {};
    (P.Z.overlaps || []).forEach((x) =>
      ovl.push({
        src: 'zintc1',
        from: x.ym,
        to: x.ym,
        a: x.kept,
        b: x.dropped.map((d) => d.name).join(', '),
        rule: 'newest file kept · ' + x.dropped.reduce((t, d) => t + d.n, 0) + ' rows dropped',
      })
    );
  }
  // material groups
  ((P.groups && P.groups.files) || []).forEach((f) =>
    files.push({
      src: f.kind,
      name: f.name,
      first: '',
      last: '',
      cut: f.kind === 'mb52' ? 'Snapshot · stock' : 'Snapshot · purchase orders',
      rows: f.rows,
      used: f.rows,
      merge: 'Material group per material (lookup)',
      note: '',
    })
  );
  // last report (codes)
  if (P.prev)
    files.push({
      src: 'prev',
      name: baseName(o.prev) || (o.prevObj ? 'codes file' : P.prev.file || ''),
      first: '',
      last: '',
      cut: 'Your codes · last month',
      rows: P.prev.items,
      used: P.prev.items,
      merge: 'Codes carried to this build',
      note: P.prev.typed ? P.prev.typed + ' typed-over lines' : '',
    });
  // per month of each source, the CJI3 cost (to compare closed months with the next build)
  const certs = P.prog ? (P.prog.certs || []).map((c) => [c.po, c.serial, c.date, c.amt]) : [];
  // CJI3 cost per WBS and month (to tell which WBS a later, smaller CJI3 is missing)
  const wbs = cjiWbs(P.cji.lines);
  return { files, cov, ovl, certs, wbs, c3: cjiSummary(P) };
}
module.exports = { dataLog, cutType, cjiWbs, cjiSummary };
