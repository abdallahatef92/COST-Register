// =====================================================================================  Files › My Excel vs tool (steps preview)
// The owner trusts the sheet they build (13 Dec 2026): put it beside the tool. Upload any Excel – the monthly register, a
// summary, a pivot – the tool finds the amount column and the columns to compare by (bucket, PKG, MNL, cost element, item),
// adds both sides up by that column and shows the gap per row, with what is behind it on each side. Read in this browser only,
// kept for this session (not in the data file): upload it again next time.
const CMP = { f: null, open: new Set() };
const CMP_DIMS = [
  ['bk', 'Bucket', /^(sap )?bucket|^type$|^category$|^cost type/i],
  ['pkg', 'PKG', /^pkg\b|^package/i],
  ['mnl', 'MNL', /^mnl\b|^resource\b/i],
  ['ce', 'Cost element', /cost ?el|^ce$|^cost code/i],
  ['it', 'Item', /^item\b|^material\b|^service\b|^code$/i],
];
const CMP_AMT = [
  /^(to ?date|ac|actual cost|actual|cum(ulative)?|cost to date|actual to date)$/i,
  /(to ?date|actual|amount|total|cost|value)/i,
];
// one key for one thing: case and spaces do not count, and every way of saying "nothing yet" is (blank)
const cmpKey = (v) => {
  const k = String(v == null ? '' : v)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
  return /^\(?(BLANK|NONE|EMPTY|N\/A|-|–|NO [A-Z .]*(YET)?|NOT CODED( YET)?|TO CODE)\)?$/.test(k) ? '' : k;
};
const cmpNum = (v) => {
  if (typeof v === 'number') return v;
  const s = String(v == null ? '' : v)
    .replace(/[,\s]/g, '')
    .replace(/^\((.+)\)$/, '-$1')
    .replace(/^−/, '-');
  return /^-?\d+(\.\d+)?$/.test(s) ? +s : null;
};
// a month header → its key: Opening · 2026-05 · Pending (May-26, May 2026, 2026-05, 31/05/2026, an Excel date)
const CMP_MN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const cmpMon = (v) => {
  if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0');
  if (typeof v === 'number' && v > 36000 && v < 60000) return cmpMon(new Date(Date.UTC(1899, 11, 30) + v * 864e5));
  const t = String(v == null ? '' : v)
    .trim()
    .toUpperCase();
  if (/^OPENING\b|^B\/?F$|^BEFORE\b/.test(t)) return 'OPEN';
  if (/^PENDING\b|^AFTER\b/.test(t)) return 'PEND';
  let m = /^([A-Z]{3})[A-Z]*[\s\-'./]*(\d{2}|\d{4})$/.exec(t);
  if (m && CMP_MN.includes(m[1])) return (m[2].length === 2 ? '20' + m[2] : m[2]) + '-' + String(CMP_MN.indexOf(m[1]) + 1).padStart(2, '0');
  if ((m = /^(\d{4})[-/.](\d{1,2})([-/.]\d{1,2})?$/.exec(t)) && +m[2] >= 1 && +m[2] <= 12) return m[1] + '-' + m[2].padStart(2, '0');
  if ((m = /^\d{1,2}[-/.](\d{1,2})[-/.](\d{4})$/.exec(t)) && +m[1] >= 1 && +m[1] <= 12) return m[2] + '-' + m[1].padStart(2, '0');
  return null;
};
const cmpMonL = (k) =>
  k === 'OPEN'
    ? 'Opening'
    : k === 'PEND'
      ? 'Pending'
      : CMP_MN[+k.slice(5) - 1][0] + CMP_MN[+k.slice(5) - 1].slice(1).toLowerCase() + '-' + k.slice(2, 4);
const cmpMonSort = (a, b) => (a === 'OPEN' || b === 'PEND' ? -1 : b === 'OPEN' || a === 'PEND' ? 1 : a < b ? -1 : 1);
// the best sheet and header row: the row (of the first 40) whose cells name most of what we know
function cmpGuess(wb) {
  let best = null;
  wb.SheetNames.forEach((sn) => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    rows.slice(0, 40).forEach((r, hr) => {
      const h = r.map((c) => String(c).trim());
      // a column per code, or one column that holds levels ("PKG / Bucket / Item", indented): the level is the code
      const dims = {};
      h.forEach((x, j) => {
        const parts = x.split(/\s*[/›>]\s*/).filter(Boolean);
        parts.forEach((pt, L) =>
          CMP_DIMS.forEach(([k, , re]) => {
            if (dims[k] === undefined && re.test(pt)) dims[k] = parts.length > 1 ? { j, lvl: L } : { j };
          })
        );
      });
      let amt = -1;
      for (const re of CMP_AMT) {
        // the right-most match: a register has To date after the months
        const js = h.map((x, j) => (x && re.test(x) ? j : -1)).filter((j) => j >= 0);
        const num = js.filter((j) => rows.slice(hr + 1, hr + 60).some((x) => cmpNum(x[j]) !== null));
        if (num.length) {
          amt = num[num.length - 1];
          break;
        }
      }
      const sc = Object.keys(dims).length * 2 + (amt >= 0 ? 3 : 0) + (/expenses|register|summary|cost/i.test(sn) ? 1 : 0);
      const months = amt >= 0 ? h.map((x, j) => [j, j === amt ? null : cmpMon(r[j])]).filter(([, k]) => k) : [];
      if (amt >= 0 && (!best || sc > best.sc)) best = { sc, sheet: sn, hr, dims, amt, rows, months };
    });
  });
  return best;
}
async function cmpFile(f) {
  toast('Reading ' + f.name + '…');
  await new Promise((r) => setTimeout(r, 30));
  let wb;
  try {
    wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
  } catch (e) {
    toast('Could not read ' + f.name + ': ' + e.message);
    return;
  }
  const g = cmpGuess(wb);
  if (!g) {
    toast('No sheet with an amount column (To date, Amount, Actual, AC…) found in ' + f.name);
    return;
  }
  CMP.f = { name: f.name, wb, ...g, dim: ['bk', 'pkg', 'ce', 'mnl', 'it'].find((k) => g.dims[k] !== undefined) || '' };
  CMP.open.clear();
  renderStepPage();
}
function cmpSheet(sn) {
  const F = CMP.f,
    g = cmpGuess({ SheetNames: [sn], Sheets: F.wb.Sheets });
  if (!g) return toast('No amount column on the sheet ' + sn);
  Object.assign(F, g, { dim: g.dims[F.dim] !== undefined ? F.dim : Object.keys(g.dims)[0] || '' });
  CMP.open.clear();
  renderStepPage();
}
// the tool's side: the Expenses rows (item + codes, the same as every report) – to date, as To date
const CMP_PK = () => PER.map((l) => cmpMon(l));
function cmpTool(dim) {
  const m = new Map(),
    mo = {},
    pk = CMP_PK();
  let tot = 0;
  for (const e of R.exp.values()) {
    let a = 0;
    for (let p = 0; p < e.p.length - 1; p++) a += e.p[p];
    if (Math.abs(a) < 0.005 && !e.p.some((v) => Math.abs(v) >= 0.005)) continue;
    const it = BK[e.b].items[e.ii],
      bn = BK[e.b].short || bkName(BK[e.b].id),
      k = dim === 'bk' ? bn : dim === 'pkg' ? e.pkg : dim === 'mnl' ? e.mnl : dim === 'ce' ? e.ce : dim === 'it' ? itemCode(it) : 'Total';
    const K = cmpKey(k) || '(blank)';
    let x = m.get(K);
    if (!x) m.set(K, (x = { lab: k || '(blank)', a: 0, its: new Map(), mo: {} }));
    x.a += a;
    e.p.forEach((v, p) => {
      if (!v || !pk[p]) return;
      x.mo[pk[p]] = (x.mo[pk[p]] || 0) + v;
      mo[pk[p]] = (mo[pk[p]] || 0) + v;
    });
    const ik = e.b + '|' + e.ii;
    const y = x.its.get(ik) || { n: itemCode(it) + ' · ' + itemDesc(it), k: cmpKey(itemCode(it)), b: bn, a: 0 };
    y.a += a;
    x.its.set(ik, y);
    tot += a;
  }
  return { m, tot, mo };
}
// my Excel's side: every row with a number in the amount column – total rows left out (they would count twice). A column of
// levels (indented, "PKG / Bucket / Item"): only the lowest rows count, and a row's PKG / bucket is the level above it.
function cmpMine(dim) {
  const F = CMP.f,
    d = dim ? F.dims[dim] : null,
    hj = Object.values(F.dims).find((x) => x.lvl !== undefined),
    m = new Map(),
    mo = {};
  let tot = 0,
    skip = 0,
    n = 0,
    grp = 0;
  const data = F.rows
    .slice(F.hr + 1)
    .map((r, ri) => ({ r, rn: F.hr + 2 + ri, a: cmpNum(r[F.amt]) }))
    .filter((x) => x.a !== null);
  const ind = (r) => (hj ? (/^[\s\u00a0]*/.exec(String(r[hj.j] == null ? '' : r[hj.j]))[0] || '').length : 0);
  const lvs = hj ? [...new Set(data.map((x) => ind(x.r)))].sort((a, b) => a - b) : [0];
  const anc = [];
  data.forEach((x, i) => {
    const { r, a } = x,
      txt = r
        .slice(0, F.amt)
        .map((c) => String(c).trim())
        .filter(Boolean);
    if (txt.some((t) => /^(σ|total|grand total|sub ?total)\b|\btotal$/i.test(t))) {
      skip++;
      return;
    }
    const lv = lvs.indexOf(ind(r));
    if (hj) {
      anc.length = lv;
      anc[lv] = String(r[hj.j]).trim();
      const nx = data.slice(i + 1).find((y) => !/total/i.test(String(y.r[hj.j])));
      if (nx && lvs.indexOf(ind(nx.r)) > lv) {
        grp++; // a group head: its items below count, not it
        return;
      }
    }
    const rm = F.months.map(([j, mk]) => [mk, cmpNum(r[j]) || 0]);
    if (Math.abs(a) < 0.005 && !rm.some(([, v]) => Math.abs(v) >= 0.005)) return;
    n++;
    const k = !d ? 'Total' : d.lvl !== undefined ? anc[d.lvl] || '' : r[d.j],
      K = cmpKey(k) || '(blank)';
    let y = m.get(K);
    if (!y) m.set(K, (y = { lab: String(k || '(blank)'), a: 0, rows: [], mo: {} }));
    y.a += a;
    rm.forEach(([mk, v]) => {
      y.mo[mk] = (y.mo[mk] || 0) + v;
      mo[mk] = (mo[mk] || 0) + v;
    });
    const ik = cmpKey(hj ? anc[anc.length - 1] : F.dims.it ? r[F.dims.it.j] : '');
    y.rows.push([x.rn, (hj ? anc.slice(0, -1).concat(txt[0] || '') : txt.slice(0, 4)).join(' · '), a, ik]);
    tot += a;
  });
  return { m, tot, skip, n, grp, mo };
}
// bucket names: my Excel may say "Sub. deductions" or "Subcontractors" – word by word, one may be the start of the other
const cmpWords = (x) =>
  x
    .replace(/[^A-Z0-9&\u0600-\u06FF ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
// word by word over the shorter name: each word is the start of the other's ("FLEET" ~ "FLEET / TRANSPORTATION")
const cmpLike = (a, b) => {
  const A = cmpWords(a),
    B = cmpWords(b),
    n = Math.min(A.length, B.length);
  return n > 0 && A.slice(0, n).every((x, i) => x.startsWith(B[i]) || B[i].startsWith(x));
};
function cmpAlign(T, M, dim) {
  if (dim !== 'bk') return;
  for (const [K, x] of [...M.m]) {
    if (T.m.has(K)) continue;
    // a tool bucket not matched yet; the same number of words first ("SUB. DEDUCTIONS" ~ "SUBCONTRACTOR DEDUCTIONS")
    const t = [...T.m.keys()]
      .filter((k) => !M.m.has(k) && cmpLike(k, K))
      .sort((p, q) => Math.abs(cmpWords(p).length - cmpWords(K).length) - Math.abs(cmpWords(q).length - cmpWords(K).length))[0];
    if (t) {
      M.m.delete(K);
      M.m.set(t, x);
    }
  }
}
function stpCmp() {
  const F = CMP.f;
  const up = `<label class="pri stpcu"><input type="file" id="cmpFile" accept=".xlsx,.xlsm,.xls,.xlsb" hidden>⇪ ${F ? 'Upload another' : 'Upload your Excel'}</label>`;
  if (!F)
    return `<div class="stp"><div class="stpx stpcmp"><h3>Excel vs tool</h3><p class="help">Put the sheet you build yourself beside the tool. Upload your own monthly Excel – the register, a summary or a pivot of the same month. The tool finds the amount column (To date, AC, Actual, Amount …) and a column to compare by – bucket, PKG, MNL, cost element or item – adds both sides up and shows every gap, with the rows behind it on each side.</p><p class="help">Your file stays in this browser and is not saved: upload it again next time. Cut date here: <b>${esc(dLong(String(ST.cut)))}</b> – your sheet should be at the same cut date.</p>${up}</div></div>`;
  const dim = F.dim,
    T = cmpTool(dim),
    M = cmpMine(dim);
  cmpAlign(T, M, dim);
  const keys = [...new Set([...T.m.keys(), ...M.m.keys()])].map((K) => {
    const t = T.m.get(K),
      y = M.m.get(K);
    return { K, lab: (t || y).lab, t: t ? t.a : 0, y: y ? y.a : 0, T: t, Y: y };
  });
  keys.forEach((r) => (r.g = r.y - r.t));
  keys.sort((a, b) => Math.abs(b.g) - Math.abs(a.g) || Math.abs(b.t) - Math.abs(a.t));
  const ok = (g) => Math.abs(g) < 1,
    nGap = keys.filter((r) => !ok(r.g)).length,
    gap = M.tot - T.tot,
    tie = Math.abs(T.tot - R.toDate) < 1;
  const opt = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;
  const hdr = (j) => String(F.rows[F.hr][j] || 'column ' + (j + 1)).trim(),
    dhdr = (x) => (x.lvl !== undefined ? 'level ' + (x.lvl + 1) + ' of ' + hdr(x.j) : hdr(x.j));
  const ctl = `<div class="stpcc">
    <span><b>${esc(F.name)}</b></span>
    <label>Sheet <select data-cmp="sheet">${F.wb.SheetNames.map((s) => opt(s, s, s === F.sheet)).join('')}</select></label>
    <label>Amount <select data-cmp="amt">${F.rows[F.hr].map((c, j) => (String(c).trim() ? opt(j, hdr(j), j === F.amt) : '')).join('')}</select></label>
    <label>Compare by <select data-cmp="dim">${opt('', 'Total only', !dim)}${CMP_DIMS.map(([k, l]) => (F.dims[k] !== undefined ? opt(k, l + ' (' + dhdr(F.dims[k]) + ')', k === dim) : '')).join('')}</select></label>
    ${F.months.length ? `<span class="seg stpcv"><button data-cmpv="td" class="${CMP.view !== 'mon' ? 'on' : ''}">To date</button><button data-cmpv="mon" class="${CMP.view === 'mon' ? 'on' : ''}">By month · ${F.months.length}</button></span>` : '<span class="help" title="No month columns found in this sheet (May-26, May 2026, 2026-05 …)">no month columns</span>'}
    <span class="help">header on row ${F.hr + 1} · ${plural(M.n, 'row')} read${M.grp ? ' · ' + plural(M.grp, 'group row') + ' not added (their rows are)' : ''}${M.skip ? ' · ' + plural(M.skip, 'total row') + ' left out' : ''}</span>
    ${up}</div>`;
  const kp = `<div class="stpcs">
    <div><span>Your Excel</span><b>${fmt(M.tot)}</b></div>
    <div><span>Tool (To date)</span><b>${fmt(T.tot)}</b>${tie ? '' : ` <i class="stpbad" title="The tool's rows do not add up to To date ${fmt(R.toDate)}">≠ To date</i>`}</div>
    <div class="${ok(gap) ? 'g' : 'r'}"><span>Gap</span><b>${ok(gap) ? '0 ✓' : fmt(gap)}</b></div>
    <div><span>${dim ? CMP_DIMS.find((d) => d[0] === dim)[1] + ' rows' : 'Rows'}</span><b>${ok(gap) && !nGap ? '✓ all match' : nGap + ' of ' + keys.length + ' with a gap'}</b></div>${(() => {
      // a total that matches can hide a cost in the wrong month: say so on the To date view too
      if (!F.months.length) return '';
      const nm = [...new Set(F.months.map(([, k]) => k))].filter((k) => !ok((M.mo[k] || 0) - (T.mo[k] || 0))).length;
      return `<div class="${nm ? 'r' : 'g'}"><span>Months</span><b>${nm ? `<button class="lk" data-cmpv="mon">${plural(nm, 'month')} with a gap ›</button>` : '✓ every month'}</b></div>`;
    })()}</div>`;
  if (CMP.view === 'mon' && F.months.length)
    return `<div class="stp"><div class="stpcmp">${ctl}${kp}${cmpMonths(T, M, keys, dim)}</div></div>`;
  const rows = keys
    .map((r) => {
      const o = CMP.open.has(r.K),
        st = ok(r.g)
          ? '<span class="cst ok">✓ match</span>'
          : !r.T
            ? '<span class="cst w">only in your Excel</span>'
            : !r.Y
              ? '<span class="cst w">only in the tool</span>'
              : '<span class="cst r">gap</span>';
      let h = `<tr class="${ok(r.g) ? '' : 'cg'}"><td><button class="stpopn" data-cmpk="${esc(r.K)}" aria-expanded="${o}"><bdi>${esc(r.lab)}</bdi></button></td><td class="n">${fmt(r.y)}</td><td class="n">${fmt(r.t)}</td><td class="n">${ok(r.g) ? '0' : fmt(r.g)}</td><td>${st}</td></tr>`;
      if (o) {
        const ti = r.T ? [...r.T.its.values()].sort((a, b) => Math.abs(b.a) - Math.abs(a.a)) : [],
          yr = r.Y ? r.Y.rows.slice().sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])) : [];
        const li = (a, n) => a.slice(0, n);
        // the items that differ inside this row: by item code on both sides (only when both sides name their items)
        const d = new Map();
        yr.forEach(([, t, a, k]) => k && d.set(k, { lab: k, y: (d.get(k) || { y: 0 }).y + a, t: 0 }));
        if (d.size)
          ti.forEach((x) => {
            const e = d.get(x.k) || { lab: x.n, y: 0, t: 0 };
            e.t += x.a;
            d.set(x.k, e);
          });
        const df = [...d.values()].filter((e) => Math.abs(e.y - e.t) >= 1).sort((a, b) => Math.abs(b.y - b.t) - Math.abs(a.y - a.t));
        const dfh = df.length
          ? `<div class="stpcdf"><b>Where it differs · ${plural(df.length, 'item')}</b> ${df
              .slice(0, 8)
              .map((e) => `<span><bdi>${esc(e.lab)}</bdi> mine ${fmt(e.y)} · tool ${fmt(e.t)} · <b>${fmt(e.y - e.t)}</b></span>`)
              .join('')}${df.length > 8 ? ` <span>… ${df.length - 8} more</span>` : ''}</div>`
          : '';
        h += `<tr class="cd"><td colspan="5">${dfh}<div class="stpcd"><div><b>Your Excel · ${plural(yr.length, 'row')}</b><table>${li(
          yr,
          15
        )
          .map(([rn, t, a]) => `<tr><td class="help">row ${rn}</td><td><bdi>${esc(t)}</bdi></td><td class="n">${fmt(a)}</td></tr>`)
          .join(
            ''
          )}${yr.length > 15 ? `<tr><td></td><td class="help">… ${yr.length - 15} more</td><td></td></tr>` : ''}</table></div><div><b>Tool · ${plural(ti.length, 'item')}</b><table>${li(
          ti,
          15
        )
          .map((x) => `<tr><td class="help">${esc(x.b)}</td><td><bdi>${esc(x.n)}</bdi></td><td class="n">${fmt(x.a)}</td></tr>`)
          .join(
            ''
          )}${ti.length > 15 ? `<tr><td></td><td class="help">… ${ti.length - 15} more</td><td></td></tr>` : ''}</table></div></div></td></tr>`;
      }
      return h;
    })
    .join('');
  return `<div class="stp"><div class="stpcmp">${ctl}${kp}<table class="stpt stpctb"><thead><tr><th>${esc(dim ? CMP_DIMS.find((d) => d[0] === dim)[1] : 'Total')}</th><th class="n">Your Excel</th><th class="n">Tool</th><th class="n">Gap (yours − tool)</th><th>Status</th></tr></thead><tbody>${rows}</tbody><tfoot><tr class="t"><td>Σ Total</td><td class="n">${fmt(M.tot)}</td><td class="n">${fmt(T.tot)}</td><td class="n">${ok(gap) ? '0' : fmt(gap)}</td><td></td></tr></tfoot></table>
  <p class="help">Gap = your Excel − the tool. A gap is either a difference in the data (another cut date, a file not uploaded, a line you added or left out) or a different choice (a code, a bucket) – open the row to see the rows on each side. Total rows of your sheet (Total, Σ, Sub total) are left out so they do not count twice.</p></div></div>`;
}
// by month: one row per month (where a gap starts), then the gap per row × month – only the cells that differ
function cmpMonths(T, M, keys, dim) {
  const ok = (g) => Math.abs(g) < 1,
    ms = [...new Set(CMP.f.months.map(([, k]) => k))].sort(cmpMonSort);
  let run = 0;
  const mrow = ms
    .map((k) => {
      const y = M.mo[k] || 0,
        t = T.mo[k] || 0,
        g = y - t;
      run += g;
      return `<tr class="${ok(g) ? '' : 'cg'}"><td>${esc(cmpMonL(k))}</td><td class="n">${fmt(y)}</td><td class="n">${fmt(t)}</td><td class="n">${ok(g) ? '0' : fmt(g)}</td><td class="n">${ok(run) ? '0' : fmt(run)}</td><td>${ok(g) ? '<span class="cst ok">✓ match</span>' : '<span class="cst r">gap</span>'}</td></tr>`;
    })
    .join('');
  const sy = ms.reduce((s, k) => s + (M.mo[k] || 0), 0),
    st = ms.reduce((s, k) => s + (T.mo[k] || 0), 0);
  const t1 = `<table class="stpt stpctb"><thead><tr><th>Month</th><th class="n">Your Excel</th><th class="n">Tool</th><th class="n">Gap (yours − tool)</th><th class="n">Gap to date</th><th>Status</th></tr></thead><tbody>${mrow}</tbody><tfoot><tr class="t"><td>Σ Total</td><td class="n">${fmt(sy)}</td><td class="n">${fmt(st)}</td><td class="n">${ok(sy - st) ? '0' : fmt(sy - st)}</td><td></td><td></td></tr></tfoot></table>`;
  if (!dim) return t1;
  const gk = keys
    .map((r) => ({ r, g: ms.map((k) => ((r.Y && r.Y.mo[k]) || 0) - ((r.T && r.T.mo[k]) || 0)) }))
    .filter((x) => x.g.some((g) => !ok(g)));
  const nm = CMP_DIMS.find((d) => d[0] === dim)[1];
  const t2 = gk.length
    ? `<h4 class="stpch">Where: ${esc(nm)} × month · ${plural(gk.length, nm.toLowerCase())} with a gap</h4><table class="stpt stpcg"><thead><tr><th>${esc(nm)}</th>${ms.map((k) => `<th class="n">${esc(cmpMonL(k))}</th>`).join('')}</tr></thead><tbody>${gk
        .slice(0, 60)
        .map(
          (x) =>
            `<tr><td><bdi>${esc(x.r.lab)}</bdi></td>${x.g.map((g) => (ok(g) ? '<td class="n z">·</td>' : `<td class="n gp">${fmt(g)}</td>`)).join('')}</tr>`
        )
        .join('')}</tbody></table>${gk.length > 60 ? `<p class="help">… ${gk.length - 60} more</p>` : ''}`
    : `<p class="stpok" style="margin-top:12px">✓ Every ${esc(nm.toLowerCase())} matches in every month</p>`;
  return (
    t1 +
    t2 +
    '<p class="help">Gap to date = the gaps of the months so far added up – the month where it stops being 0 is where to look.</p>'
  );
}
const stpCmpBadge = () => {
  if (!CMP.f) return '';
  const T = cmpTool(''),
    M = cmpMine('');
  return Math.abs(M.tot - T.tot) < 1 ? '<b class="ok">✓</b>' : '<b class="w">≠</b>';
};
document.addEventListener('change', (e) => {
  if (!SUI) return;
  if (e.target.id === 'cmpFile' && e.target.files[0]) return cmpFile(e.target.files[0]);
  const s = e.target.closest('[data-cmp]');
  if (!s || !CMP.f) return;
  const k = s.dataset.cmp;
  if (k === 'sheet') return cmpSheet(s.value);
  if (k === 'amt') CMP.f.amt = +s.value;
  if (k === 'dim') CMP.f.dim = s.value;
  CMP.open.clear();
  renderStepPage();
});
document.addEventListener('click', (e) => {
  if (!SUI) return;
  const v = e.target.closest('[data-cmpv]');
  if (v) {
    CMP.view = v.dataset.cmpv;
    return renderStepPage();
  }
  const b = e.target.closest('[data-cmpk]');
  if (!b) return;
  const k = b.dataset.cmpk;
  CMP.open.has(k) ? CMP.open.delete(k) : CMP.open.add(k);
  renderStepPage();
});
if (SUI)
  document.head.insertAdjacentHTML(
    'beforeend',
    `<style>.stpcmp{max-width:1100px}.stpcc{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:0 0 12px;font-size:13px}.stpcc select{max-width:260px}.stpcu{cursor:pointer;display:inline-block}.stpcs{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 12px}.stpcs>div{border:1px solid #E2E8F0;border-radius:8px;padding:8px 14px;background:#fff;min-width:170px}.stpcs span{display:block;font-size:11.5px;color:#6B7280}.stpcs b{font-size:18px}.stpcs .g b{color:#2e7d32}.stpcs .r b{color:#b42318}.stpctb tr.cg>td:nth-child(4){color:#b42318;font-weight:700}.stpctb tr.cd>td{background:#F8FAFC}.cst{display:inline-block;font-size:11.5px;font-weight:700;border-radius:9px;padding:1px 8px;line-height:16px;white-space:nowrap}.cst.ok{background:#E7F5EC;color:#2e7d32}.cst.w{background:#FEF3C7;color:#92400E}.cst.r{background:#FDE8E8;color:#b42318}.stpcs b{color:#14254A}.stpcdf{margin:6px 4px 2px;padding:6px 10px;background:#FDE8E8;border-radius:6px;font-size:12.5px;display:flex;flex-wrap:wrap;gap:4px 14px}.stpcdf b{color:#b42318}.stpcs b .lk{font:inherit;color:#b42318;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}.stpch{margin:16px 0 6px;font-size:14px}.stpcg td.z{color:#CBD5E1}.stpcg td.gp{background:#FDE8E8;color:#b42318;font-weight:700}.stpcg th,.stpcg td{white-space:nowrap}.stpcd{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:6px 4px}.stpcd table{width:100%;border-collapse:collapse;font-size:12px}.stpcd td{padding:2px 6px;border-bottom:1px solid #EEF2F7}.stpcd td.n{text-align:right;white-space:nowrap}</style>`
  );
