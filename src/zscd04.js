'use strict';
// ZSCD04 (layout SUBDED) – subcontractor deductions per invoice: retention, withholding tax, VAT and additional deductions.
// Information only (owner, 5.38): the cost does not change. The additional deductions are already in CJI3 (GL credits);
// retention, withholding tax and VAT sit on balance-sheet / P&L accounts. The PO register shows them per PO.
const { readBook, XLSX } = require('./io');
const { r2, str, num, isoDate } = require('./util');

const COL = {
  type: 'Deduction Type',
  desc: 'Deduction Description',
  amt: 'This Period Deduction (ZTOTAL)',
  po: 'Purchasing Document',
  sheet: 'Entry Sheet',
  serial: 'Invoice Serial (new)',
  date: 'Date',
  gl: 'G/L Account',
  fi: 'FI Document',
  text: 'Description',
  sup: 'Supplier Name',
};
const KINDS = ['ret', 'wht', 'vat', 'add', 'oth'];
// the groups the PO register shows: retention, withholding tax, VAT, additional deductions (ADD_DEDUCT…) and the rest
// (down / advance payment, backcharges, insurances, hold amount …)
function kindOf(type, desc) {
  const t = (type + ' ' + desc).toUpperCase();
  if (/RETEN|DSIBTR/.test(t)) return 'ret';
  if (/WITHHOLD|NUM31/.test(t)) return 'wht';
  if (/VAT/.test(t)) return 'vat';
  if (/ADD_DEDUCT|ADDITIONAL DEDUCTION/.test(t)) return 'add';
  return 'oth';
}
// an Excel date number, a Date or a yyyy-mm-dd text; a year SAP mistyped (2202, 2206 …) is left out
function dateOf(v) {
  let d = '';
  if (typeof v === 'number' && v > 20000 && v < 80000) d = new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  else d = isoDate(v);
  const y = +d.slice(0, 4);
  return y >= 2000 && y <= new Date().getUTCFullYear() + 1 ? d : '';
}

function readOne(file) {
  const wb = readBook(file, { cellDates: true, dense: true }),
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r && r.some((c) => str(c) === COL.type));
  if (h < 0) throw new Error('ZSCD04: column "Deduction Type" not found.');
  const ix = new Map();
  rows[h].forEach((c, i) => {
    const k = str(c);
    if (k && !ix.has(k)) ix.set(k, i);
  });
  for (const k of ['type', 'amt', 'po']) if (!ix.has(COL[k])) throw new Error('ZSCD04: column "' + COL[k] + '" is missing.');
  const g = (r, k) => (ix.has(COL[k]) ? r[ix.get(COL[k])] : null),
    out = [];
  let n = 0,
    badDate = 0;
  for (const r of rows.slice(h + 1)) {
    if (!r) continue;
    const type = str(g(r, 'type'));
    if (!type) continue; // the subtotal rows have no deduction type
    n++;
    const amt = num(g(r, 'amt')),
      raw = g(r, 'date'),
      date = dateOf(raw);
    if (raw !== null && raw !== '' && !date) badDate++;
    out.push({
      po: str(g(r, 'po')),
      sheet: str(g(r, 'sheet')),
      serial: str(g(r, 'serial')),
      type,
      k: kindOf(type, str(g(r, 'desc'))),
      amt: r2(amt),
      date,
      gl: str(g(r, 'gl')),
      fi: str(g(r, 'fi')),
      desc: str(g(r, 'text')) || str(g(r, 'desc')),
      sup: str(g(r, 'sup')),
    });
  }
  return { rows: out, n, badDate };
}

// several downloads: a deduction (entry sheet + PO + serial + type) is taken from the latest file that has it
function readDed(files) {
  const fl = [].concat(files).filter(Boolean),
    parts = fl.map(readOne),
    key = (x) => [x.sheet, x.po, x.serial, x.type].join('|'),
    latest = new Map();
  parts.forEach((p, k) => p.rows.forEach((x) => latest.set(key(x), k)));
  const byPo = {},
    byFi = new Map(), // FI document → its deductions (to give the CJI3 deduction lines their PO, 5.383)
    tot = { ret: 0, wht: 0, vat: 0, add: 0, oth: 0 },
    cov = {};
  const files_ = parts.map((p, k) => {
    const used = p.rows.filter((x) => latest.get(key(x)) === k),
      ds = p.rows
        .map((x) => x.date)
        .filter(Boolean)
        .sort();
    let amt = 0;
    for (const x of used) {
      if (!x.amt) continue;
      if (x.fi) (byFi.get(x.fi) || byFi.set(x.fi, []).get(x.fi)).push(x);
      // per PO and month (the register sums up to its cut date): [ret, wht, vat, add, oth]; '' = no date
      const o = byPo[x.po] || (byPo[x.po] = {}),
        m = o[x.date.slice(0, 7)] || (o[x.date.slice(0, 7)] = [0, 0, 0, 0, 0]);
      m[KINDS.indexOf(x.k)] += x.amt;
      tot[x.k] += x.amt;
      amt += x.amt;
      const ym = x.date.slice(0, 7);
      if (ym) {
        const c = cov[ym] || (cov[ym] = { n: 0, amt: 0 });
        c.n++;
        c.amt += x.amt;
      }
    }
    return {
      name: typeof fl[k] === 'string' ? fl[k].split(/[\\/]/).pop() : fl[k].name || '',
      rows: p.n,
      used: used.length,
      amt: r2(amt),
      first: ds[0] || '',
      last: ds[ds.length - 1] || '',
      badDate: p.badDate,
    };
  });
  for (const o of Object.values(byPo)) for (const m of Object.values(o)) m.forEach((v, i) => (m[i] = r2(v)));
  for (const k of KINDS) tot[k] = r2(tot[k]);
  for (const c of Object.values(cov)) c.amt = r2(c.amt);
  return { files: files_, byPo, byFi, tot, cov, pos: Object.keys(byPo).length };
}

// Coding › Subcontractor deductions by PO (owner, 5.383): a CJI3 deduction line (credit on the deduction GL) takes the PO,
// subcontractor and deduction type of the ZSCD04 line with the same FI document (the same amount first). The amount stays the
// CJI3 one; a line no ZSCD04 line explains is kept together as 'No ZSCD04 detail'.
function dedDetail(lines, ded) {
  const pick = (l) => {
    const rs = ded.byFi.get(String(l.refDoc || '')) || [];
    return rs.find((r) => Math.abs(r.amt + l.amt) < 0.01) || rs.find((r) => r.gl && r.gl === l.ce) || rs[0] || null;
  };
  const types = new Map(),
    sup = new Map();
  let n = 0,
    none = 0;
  for (const l of lines) {
    if (l.bucket !== 'Subcontractor deductions') continue;
    const r = pick(l);
    if (!r || !r.po) {
      l.dedPo = '';
      l.dedNone = true;
      none++;
      continue;
    }
    n++;
    l.dedPo = r.po;
    if (!l.po) l.po = r.po;
    l.dedType = r.desc || r.type;
    if (r.sup && !sup.has(r.po)) sup.set(r.po, r.sup);
    (types.get(r.po) || types.set(r.po, new Set()).get(r.po)).add(r.desc || r.type);
  }
  for (const l of lines)
    if (l.dedPo)
      l.dedDesc =
        'PO ' + l.dedPo + ' · ' + [sup.get(l.dedPo) || '', [...(types.get(l.dedPo) || [])].join(' · ')].filter(Boolean).join(' – ');
  return { n, none };
}

module.exports = { readDed, dedDetail, kindOf, dateOf, KINDS };
