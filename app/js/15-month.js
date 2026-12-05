// =====================================================================================  Reports › Month: one month at a time – what accrued, where the codes come from, what is left to code
// Page 1 (this page) tells the month; every number opens page 2 = 2 Code › SAP transaction lines filtered to that month and part
// (MONF below), where a code typed on a line is hand-coded as usual.
const MON_T = { sug: 5, typ: 40 }; // seconds to code one item: a suggestion to accept / a code to type
const MON_P = [
  ['old', 'From earlier coding', '#2E7D32', 'items coded in an earlier month – their new lines took the code by themselves'],
  ['newc', 'New this month, coded', '#7CB342', 'first seen in this month – already coded'],
  ['hand', 'Hand-coded lines', '#E3A008', 'a line coded apart from its item'],
  ['new', 'New this month, to code', '#C0504D', 'first seen in this month – no code yet'],
  ['back', 'Old backlog, to code', '#8E5EA2', 'first seen before this month and never coded'],
];
let MONF = null; // page 2 filter: { m, part, bi }
// the part of one line in month m
function monPart(i, first) {
  if (R.hand[i]) return 'hand';
  const it = BK[L.b[i]].items[L.it[i]],
    f = first.get(L.b[i] + ':' + L.it[i]);
  if (statusOf(it) === 'Coded') return f < R.per[i] ? 'old' : 'newc';
  return f < R.per[i] ? 'back' : 'new';
}
function monData(m) {
  // each item's first month (its first line with an amount)
  const first = new Map();
  for (let i = 0; i < N; i++) {
    if (!R.inc[i] || Math.abs(R.amt[i]) < 0.005) continue;
    const k = L.b[i] + ':' + L.it[i],
      p = R.per[i];
    if (!first.has(k) || p < first.get(k)) first.set(k, p);
  }
  const P = Object.fromEntries(MON_P.map(([k]) => [k, { a: 0, n: 0, its: new Set() }])),
    byB = new Map(),
    todo = new Map(); // item → amount still to code (new + backlog)
  let posted = 0,
    acc = 0,
    nL = 0;
  for (let i = 0; i < N; i++) {
    if (R.per[i] !== m) continue;
    if (!UNS[i] && L.b[i] >= 0) posted += L.amt[i]; // CJI3 as posted, before anything is added or taken out
    if (!R.inc[i]) continue;
    acc += R.amt[i];
    nL++;
    const pt = monPart(i, first),
      k = L.b[i] + ':' + L.it[i],
      e = P[pt];
    e.a += R.amt[i];
    e.n++;
    e.its.add(k);
    let bb = byB.get(L.b[i]);
    if (!bb) byB.set(L.b[i], (bb = Object.fromEntries(MON_P.map(([x]) => [x, { a: 0, its: new Set() }]))));
    bb[pt].a += R.amt[i];
    bb[pt].its.add(k);
    if (pt === 'new' || pt === 'back') todo.set(k, (todo.get(k) || 0) + Math.abs(R.amt[i]));
  }
  // effort: a suggestion to accept or a code to type, per item still to code
  const itOf = (k) => {
      const [b, ii] = k.split(':').map(Number);
      return BK[b].items[ii];
    },
    sugK = new Set([...todo.keys()].filter((k) => !!sugOf(itOf(k)))),
    secs = (ks) => ks.reduce((s, k) => s + (sugK.has(k) ? MON_T.sug : MON_T.typ), 0);
  const ord = [...todo].sort((x, y) => y[1] - x[1]),
    tot = ord.reduce((s, x) => s + x[1], 0);
  let run = 0,
    n80 = 0;
  for (const [, a] of ord) {
    if (run >= 0.8 * tot) break;
    run += a;
    n80++;
  }
  return { m, P, byB, todo, sugK, secs, posted, acc, nL, n80, t80: secs(ord.slice(0, n80).map((x) => x[0])), tAll: secs([...todo.keys()]) };
}
const monMin = (s) => (s < 60 ? '~' + Math.max(5, Math.round(s / 5) * 5) + ' s' : '~' + Math.round(s / 60) + ' min');
function renderMonth() {
  const el = $('mon');
  if (!el) return;
  const ms = PER.map((x, k) => k).filter((k) => k > 0 && k < NP - 1 && k <= (R.rep > 0 ? R.rep : NM));
  if (ST.monM === undefined || !ms.includes(ST.monM)) ST.monM = R.rep > 0 ? R.rep : ms[ms.length - 1];
  const m = ST.monM,
    D = monData(m),
    prv = m > 1 ? R.tot[m - 1] : 0,
    six = ms.filter((k) => k < m).slice(-6),
    avg = six.length ? six.reduce((s, k) => s + R.tot[k], 0) / six.length : 0,
    pc = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs((a / b - 1) * 100).toFixed(0)}%` : ''),
    adj = D.acc - D.posted,
    todoA = D.P.new.a + D.P.back.a,
    lab = PER[m];
  const bar = MON_P.filter(([k]) => Math.abs(D.P[k].a) > 0.5)
    .map(([k, l, c]) => {
      const w = D.acc
        ? (100 * Math.max(0, D.P[k].a)) /
          Math.max(
            1,
            MON_P.reduce((s, [x]) => s + Math.max(0, D.P[x].a), 0)
          )
        : 0;
      return `<a class="monseg" data-mongo="${k}" style="width:${w.toFixed(2)}%;background:${c}" title="${esc(l)} · ${fmt(D.P[k].a)} – open its lines">${w > 9 ? esc(l) + ' · ' + fmtM(D.P[k].a) : w > 4 ? fmtM(D.P[k].a) : ''}</a>`;
    })
    .join('');
  const card = ([k, l, c, d]) => {
    const e = D.P[k],
      ni = e.its.size,
      work = k === 'new' || k === 'back';
    const its = [...e.its],
      sg = its.filter((x) => D.sugK.has(x)).length;
    return `<a class="moncard${work && ni ? ' work' : ''}" data-mongo="${k}" style="--c:${c}"><span><i style="background:${c}"></i>${esc(l)}</span><b>${k === 'old' || k === 'hand' ? e.n.toLocaleString('en-US') + ' lines' : ni.toLocaleString('en-US') + ' item' + (ni === 1 ? '' : 's') + (work ? ' · ' + e.n.toLocaleString('en-US') + ' lines' : '')}</b><em>${fmt(e.a)}</em><small>${
      work
        ? ni
          ? `${sg} suggestion ready · ${ni - sg} to type · ${monMin(D.secs(its))}`
          : 'nothing left ✓'
        : k === 'old'
          ? 'no work'
          : esc(d)
    }</small></a>`;
  };
  const rows = [...D.byB]
    .sort((x, y) => Math.abs(MON_P.reduce((s, [k]) => s + y[1][k].a, 0)) - Math.abs(MON_P.reduce((s, [k]) => s + x[1][k].a, 0)))
    .map(([bi, bb]) => {
      const tk = [...bb.new.its, ...bb.back.its];
      return `<tr data-monbk="${bi}"><td><span class="bkc"><i style="background:${bkColor(bi)}"></i>${esc(BK[bi].short)}</span></td>${MON_P.map(
        ([k]) => {
          const v = bb[k];
          return `<td class="num">${Math.abs(v.a) < 0.5 ? '<span class="help">–</span>' : (k === 'new' || k === 'back' ? `<b>${v.its.size} item${v.its.size === 1 ? '' : 's'}</b> ` : '') + fmtM(v.a)}</td>`;
        }
      ).join('')}<td class="num">${tk.length ? monMin(D.secs(tk)) : '<span class="help">–</span>'}</td></tr>`;
    })
    .join('');
  el.innerHTML = `<div class="monpg">
  <div class="monhd"><button class="ar" data-monm="${m - 1}" ${ms.includes(m - 1) ? '' : 'disabled'}>◀</button><span class="chips">${ms
    .map((k) => `<button class="chip${k === m ? ' on' : ''}" data-monm="${k}">${esc(PER[k])}${k === R.rep ? ' · cut' : ''}</button>`)
    .join('')}</span><button class="ar" data-monm="${m + 1}" ${ms.includes(m + 1) ? '' : 'disabled'}>▶</button></div>
  <div class="monk">
    <div class="sk"><span>CJI3 posted in ${esc(lab)}</span><b>${fmt(D.posted)}</b><i>${D.nL.toLocaleString('en-US')} lines counted</i></div>
    <div class="sk"><span>+ added − taken out</span><b>${Math.abs(adj) < 0.5 ? '–' : (adj >= 0 ? '+' : '−') + fmt(Math.abs(adj))}</b><i>orders, pending invoices, owner material · VAT, depreciation</i></div>
    <div class="sk hl"><span>= Accrued in ${esc(lab)}</span><b>${fmt(D.acc)}</b><i>${prv ? pc(D.acc, prv) + ' vs ' + esc(PER[m - 1]) : ''}${avg ? ' · ' + pc(D.acc, avg) + ' vs the ' + six.length + '-month average' : ''}</i></div>
    <div class="sk"><span>Coded</span><b>${D.acc ? Math.round((100 * (D.acc - todoA)) / D.acc) : 100}%</b><i>${fmtM(todoA)} still to code · ${D.P.hand.n} hand-coded lines</i></div>
  </div>
  <div class="sc"><div class="sct"><b>Where the codes come from</b><small>${esc(lab)} · ${fmt(D.acc)} · click a part for its lines</small></div><div class="monbar">${bar}</div>
    <div class="moncards">${MON_P.map(card).join('')}</div></div>
  <div class="sc monwork"><b>To code in ${esc(lab)}: ${D.todo.size} item${D.todo.size === 1 ? '' : 's'} · ${monMin(D.tAll)}</b>${
    D.todo.size
      ? `<span>the ${D.n80} largest cover 80% of the amount (${monMin(D.t80)}) – <a class="lk" data-mongo="todo">Start with the largest ›</a> · <a class="lk" data-mongo="new">Only the new ones ›</a> · <a class="lk" data-mongo="back">Only the backlog ›</a></span>`
      : '<span>everything in this month is coded ✓</span>'
  }<small class="help">time: ${MON_T.sug} s per suggestion to accept, ${MON_T.typ} s per code to type</small></div>
  <div class="sc"><div class="sct"><b>By bucket</b><small>click a row for that bucket's lines still to code</small></div>
  <table class="st monst"><tr><th>Bucket</th>${MON_P.map(([, l]) => `<th>${esc(l)}</th>`).join('')}<th>Time</th></tr>${rows}</table></div>
  </div>`;
}
// page 2: 2 Code › SAP transaction lines of the month, filtered to the part (and bucket) clicked
function monGo(part, bi) {
  MONF = { m: ST.monM, part, bi: bi === undefined ? -1 : bi };
  ST.tab = 'lines';
  ST.bk = MONF.bi;
  XB.clear();
  const S0 = vs();
  S0.f = {};
  S0.q = '';
  S0.st = 'All';
  S0.sort = part === 'todo' || part === 'new' || part === 'back' ? { k: 'amt', d: -1 } : null;
  sel.clear();
  render();
  $('wrap').scrollTop = 0;
}
// 2 Code › SAP transaction lines of a given set of lines (e.g. Mapping rules › WBS rules › Lines); ‹ goes back to where you came from
function linesGo(set, title, back) {
  MONF = { set, title, back, part: 'set', bi: -1 };
  ST.tab = 'lines';
  ST.bk = -1;
  XB.clear();
  const S0 = vs();
  S0.f = {};
  S0.q = '';
  S0.st = 'All';
  S0.sort = { k: 'amt', d: -1 };
  sel.clear();
  render();
  $('wrap').scrollTop = 0;
}
// the line filter of page 2 (used by the SAP transaction lines page)
let MONFIRST = null;
function monLineOk(i) {
  if (!MONF || ST.tab !== 'lines') return true;
  if (MONF.set) return MONF.set.has(i);
  if (R.per[i] !== MONF.m || !R.inc[i]) return false;
  if (!MONFIRST || MONFIRST.n !== N) {
    const f = new Map();
    for (let j = 0; j < N; j++) {
      if (!R.inc[j] || Math.abs(R.amt[j]) < 0.005) continue;
      const k = L.b[j] + ':' + L.it[j];
      if (!f.has(k) || R.per[j] < f.get(k)) f.set(k, R.per[j]);
    }
    MONFIRST = { n: N, f };
  }
  const p = monPart(i, MONFIRST.f);
  return MONF.part === 'all' ? true : MONF.part === 'todo' ? p === 'new' || p === 'back' : p === MONF.part;
}
document.addEventListener('click', (e) => {
  const t = e.target;
  const mm = t.closest('[data-monm]');
  if (mm && !mm.disabled) {
    ST.monM = +mm.dataset.monm;
    renderMonth();
    return;
  }
  const g = t.closest('[data-mongo]');
  if (g) {
    MONFIRST = null;
    monGo(g.dataset.mongo);
    return;
  }
  const rb = t.closest('[data-monbk]');
  if (rb) {
    MONFIRST = null;
    monGo('todo', +rb.dataset.monbk);
    return;
  }
  const back = t.closest('[data-monback]');
  if (back) {
    const bk = MONF && MONF.back;
    MONF = null;
    ST.tab = bk || 'mon';
    render();
  }
});
globalThis.__MON = { data: monData, vs: () => vs(), F: () => MONF }; // for the checks
