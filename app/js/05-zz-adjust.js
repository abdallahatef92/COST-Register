// =====================================================================================  Adjust: one list of decisions (owner, 12 Dec 2026)
// Each row: what waits, what is in the cost, your decision, its status. The pending invoices / orders open month › type of
// works › invoice (order) with a tick on each – the same ticks as on their full pages. Nothing is added without a tick.
const ADL = { open: new Set(), node: new Set() };
const adlDec = (m) => m && m !== 'none';
function adlUnsRows(V) {
  const T = unsTree(V),
    rows = [],
    ck = (n) =>
      `<button class="adlck" role="checkbox" aria-checked="${n.st === 'y' ? 'true' : n.st === 'p' ? 'mixed' : 'false'}" data-adlt="${V}|${esc(n.key)}" title="${n.st === 'y' ? 'Added – click to leave it out' : 'Click to add it to the cost'}"><i>${n.st === 'y' ? '✓' : n.st === 'p' ? '–' : ''}</i></button>`,
    opn = (n, txt) =>
      `<button class="adlopn" data-adln="${V}|${esc(n.key)}" aria-expanded="${ADL.node.has(V + '|' + n.key)}">${txt}</button>`;
  T.roots.forEach((m) => {
    const lc = unsLateC(m.late);
    rows.push(
      `<tr class="l0"><td>${ck(m)}</td><td>${opn(m, '<bdi>' + esc(m.label) + '</bdi> · ' + plural(V === 'c' ? m.nCert : m.nOrd, V === 'c' ? 'invoice' : 'order'))}</td><td></td><td></td><td class="n">${fmt(m.tot)}</td><td class="n">${m.on ? fmt(m.on) : '–'}</td><td><span class="adllate ${lc}">${esc(unsLateL(m.late))}</span></td></tr>`
    );
    if (!ADL.node.has(V + '|' + m.key)) return;
    m.kids.forEach((g) => {
      rows.push(
        `<tr class="l1"><td>${ck(g)}</td><td>${opn(g, '<bdi>' + esc(V === 'c' ? g.label : bkName(g.label)) + '</bdi> · ' + plural(V === 'c' ? g.nCert : g.nOrd, V === 'c' ? 'invoice' : 'order'))}</td><td></td><td>${(() => {
          const na = V === 'c' ? g.kids.filter((x) => x.cat.st && x.cat.st.has('Not approved')).length : 0;
          return na ? `<span style="color:#B45309">${na} not approved – tick it yourself</span>` : '';
        })()}</td><td class="n">${fmt(g.tot)}</td><td class="n">${g.on ? fmt(g.on) : '–'}</td><td></td></tr>`
      );
      if (!ADL.node.has(V + '|' + g.key)) return;
      g.kids.forEach((x) => {
        const st = V === 'c' ? [...(x.cat.st || [])].join(', ') : '';
        rows.push(
          `<tr class="l2"><td>${ck(x)}</td><td><bdi>${esc(x.label)}</bdi></td><td><bdi>${esc(V === 'c' ? x.sup || '' : x.desc || '')}</bdi></td><td${/Not approved/.test(st) ? ' style="color:#B45309"' : ''}>${esc(st.replace('Approved, not in CJI3', 'approved').replace('Not approved', 'not approved'))}</td><td class="n">${fmt(x.tot)}</td><td class="n">${x.on ? fmt(x.on) : '–'}</td><td></td></tr>`
        );
      });
    });
  });
  return { T, html: rows.join('') };
}
// inMonth: only the table, for the Month page (what changes the team files: invoices, orders, owner material, depreciation)
function adlList() {
  const T = stepTasks('adj').filter((x) => !x.info),
    done = T.filter((x) => x.ok).length,
    rep = esc(R.repLab || ''),
    rows = [],
    st = (ok, txt) => `<span class="adlst ${ok ? 'g' : 'a'}">${ok ? '✓ ' : ''}${esc(txt)}</span>`,
    seg = (bs) =>
      `<span class="adlseg">${bs.map(([lab, act, on, tip]) => `<button data-adld="${act}" class="${on ? 'on' : ''}" aria-pressed="${!!on}" title="${esc(tip || '')}">${esc(lab)}</button>`).join('')}</span>`,
    full = (go) => `<button class="adlgo" data-adlgo="${go}">Full page ›</button>`;
  [
    ['c', 'Pending subcontractor invoices', 'in ZSCPRG01, not in CJI3 yet', 'Subcontractors', ST.unsc],
    ['o', 'Orders not settled', 'in ZINTC1, not settled into CJI3 yet', 'Internal orders', ST.uns],
  ].forEach(([V, nm, sub, part, S0]) => {
    if (!(HASUNS && R.unsMk && R.unsMk[V].size)) return;
    const U = adlUnsRows(V),
      all = U.T.roots.reduce((s, n) => s + n.tot, 0),
      inK = R.unsInK[V] || 0,
      dec = adlDec(S0.mode),
      op = ADL.open.has(V),
      ticked = U.T.roots.reduce((s, m) => s + m.kids.reduce((t, g) => t + g.kids.filter((x) => x.st !== 'n').length, 0), 0);
    rows.push(
      `<tr class="pt k-${V === 'c' ? 'ci' : 'un'}"><td aria-hidden="true" class="add">+</td><td><button class="adlfb" data-adla="${V}" aria-expanded="${op}">${esc(nm)}</button><div class="help">${esc(sub)} · ${plural(
        new Set(U.T.roots.flatMap((m) => [...(m.docs || [])])).size,
        V === 'c' ? 'invoice' : 'order'
      )} · ▸ open it to tick one by one</div></td><td>${esc(part)}</td><td class="n">${fmt(all)}</td><td class="n ${inK ? 'add' : ''}">${inK ? fmt(inK) : '0'}</td><td>${seg(
        [
          [
            V === 'c' ? 'Tick all approved to ' + rep : 'Tick all before ' + rep,
            V + ':cut',
            S0.mode === 'cut',
            V === 'c'
              ? 'every approved invoice up to the cut date'
              : 'every month before the cut month – ZINTC1 settles the cut month itself',
          ],
          ["Don't add this month", V + ':out', S0.mode === 'pick' && !inK, 'add none this month – saved as your decision'],
        ]
      )}</td><td>${dec ? st(true, inK ? 'decided · ' + plural(ticked, V === 'c' ? 'invoice' : 'order') + ' ticked' : 'decided · not added') : st(false, 'to decide')}<br>${full('uns:' + V)}</td></tr>`
    );
    if (op)
      rows.push(
        `<tr class="adldet k-${V === 'c' ? 'ci' : 'un'}"><td></td><td colspan="6"><table class="adlt" style="margin:0"><thead><tr><th style="width:40px">Add</th><th>${V === 'c' ? 'Month › type of works › invoice' : 'Month › bucket › order'}</th><th>${V === 'c' ? 'Subcontractor' : 'What'}</th><th>${V === 'c' ? 'Status' : ''}</th><th class="n">Amount</th><th class="n">Added</th><th>How late</th></tr></thead><tbody>${U.html}</tbody></table></td></tr>`
      );
  });
  if (HASOWN) {
    const o = ownStats();
    rows.push(
      `<tr class="pt k-ow"><td aria-hidden="true" class="add">+</td><td><b>Owner-supplied material</b><div class="help">quantity only – type a rate, qty × rate is added</div></td><td>Materials</td><td class="n">–</td><td class="n ${R.ownIn ? 'add' : ''}">${R.ownIn ? fmt(R.ownIn) : '0'}</td><td><button class="adlgo" data-adlgo="own">${o.noRate ? 'Type ' + o.noRate + ' rate' + (o.noRate === 1 ? '' : 's') + ' ›' : 'See the rates ›'}</button>${o.noRate ? ` ${seg([['Leave out (no rate)', 'own:out', false, 'the items without a rate are not counted – the cost stays as CJI3 for them']])}` : ''}</td><td>${o.noRate ? st(false, o.noRate + ' without a rate') : st(true, o.out ? 'decided · ' + plural(o.out, 'item') + ' left out' : 'every one has a rate')}<br>${full('own')}</td></tr>`
    );
  }
  if (DEPI >= 0) {
    const op = ADL.open.has('dep');
    rows.push(
      `<tr class="pt k-dp"><td aria-hidden="true" class="out">−</td><td><button class="adlfb" data-adla="dep" aria-expanded="${op}">Asset depreciation</button><div class="help">in CJI3 · ${plural(R.depM.size, 'month')} · ▸ open it to see each month and its cost elements</div></td><td>Depreciation</td><td class="n">${fmt([...R.depM.values()].reduce((s, e) => s + e.all, 0))}</td><td class="n ${R.depExc ? 'out' : ''}">${R.depExc ? '−' + fmt(R.depExc) : '0'}</td><td>${seg(
        [
          ['Keep in the cost', 'dep:in', ST.depx.mode === 'pick' && !R.depExc],
          ['Take all out', 'dep:out', ST.depx.mode === 'all'],
        ]
      )}</td><td>${adlDec(ST.depx.mode) ? st(true, R.depExc ? 'decided · ' + fmt(R.depExc) + ' taken out' : 'decided · kept in') : st(false, 'to decide')}<br>${full('dep')}</td></tr>`
    );
    if (op) rows.push(adlMonths('dep'));
  }
  if (HASCD) {
    const op = ADL.open.has('cd');
    rows.push(
      `<tr class="pt k-cd"><td aria-hidden="true" class="out">−</td><td><button class="adlfb" data-adla="cd" aria-expanded="${op}">Client deductions</button><div class="help">in CJI3, kept with the revenue unless you count them · ${plural(R.cdM.size, 'month')} · ▸ open it</div></td><td>Revenue</td><td class="n">${fmt(R.cdAll || 0)}</td><td class="n ${R.cdIn ? 'add' : ''}">${R.cdIn ? fmt(R.cdIn) : '0'}</td><td>${seg(
        [
          ['Count as cost', 'cd:in', ST.cdx.mode === 'all'],
          ['Leave with the revenue', 'cd:out', ST.cdx.mode === 'none'],
        ]
      )}</td><td>${st(true, ST.cdx.mode === 'none' ? 'left with the revenue' : ST.cdx.mode === 'all' ? 'counted as cost' : 'some months counted')}<br>${full('cdx')}</td></tr>`
    );
    if (op) rows.push(adlMonths('cd'));
  }
  rows.push(
    `<tr class="pt k-ex"><td aria-hidden="true">±</td><td><b>Your own lines</b><div class="help">anything else – typed by hand, with a reason</div></td><td>–</td><td class="n">–</td><td class="n">${R.excl ? '−' + fmt(R.excl) : '0'}</td><td><button class="adlgo" data-adlgo="adjl">Adjustment lines ›</button></td><td class="help">optional</td></tr>`
  );
  const add = (R.unsIn || 0) + (R.ownIn || 0) + (R.vatIn || 0) + (R.cdIn || 0),
    out = (R.excl || 0) + (R.depExc || 0) + (R.cdOut || 0),
    ok = Math.abs(R.diff) < 0.01;
  return `<div class="adl"><div class="adlprog"><b>${done} of ${T.length} decided</b><div class="bar"><i style="width:${T.length ? (done / T.length) * 100 : 100}%"></i></div><span class="help">You can go on before all are decided – nothing is added that you did not tick</span></div>
<table class="adlt adlo"><thead><tr><th></th><th>What</th><th>Part</th><th class="n">Waiting</th><th class="n">In the cost</th><th>Your decision</th><th>Status</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<p class="help" style="margin-top:10px">▸ opens a row: month › type of works › invoice (orders: month › bucket › order; depreciation and deductions: month › cost element), a tick on each – nothing is added without a tick. The buttons tick or untick all at once. Your ticks and “Don't add this month” are saved as your decision.</p>
<div class="adlbr"><div class="adlk" style="border:0">BRIDGE</div><div><span>CJI3 cost</span><b>${fmt(META.cost)}</b></div><div><span class="add" style="color:#1B7A34">+ Added</span><b style="color:#1B7A34">${add ? '+' + fmt(add) : '0'}</b></div><div><span style="color:#B42318">− Taken out</span><b style="color:#B42318">${out ? '−' + fmt(out) : '0'}</b></div>${Math.abs(R.pend) >= 0.5 ? `<div title="dated after the cut date – counted next month"><span>− After the cut date (Pending)</span><b>−${fmt(R.pend)}</b></div>` : ''}<div class="tot"><span>= To date</span><span>${fmt(R.toDate)}</span></div><div style="border:0"><span>Difference to CJI3</span><b style="color:${ok ? '#1B7A34' : '#B42318'}">${ok ? '0.00 ✓' : fmt2(R.diff)}</b></div></div></div>`;
}
// depreciation / client deductions, opened: month › cost element, a tick per month – "in the cost" (the Tool decides them by month)
function adlMonths(K) {
  const D = K === 'dep',
    M = D ? R.depM : R.cdM,
    keys = [...M.keys()].sort((a, b) => (a === 'a' ? 1 : b === 'a' ? -1 : +a - +b)),
    // the cost elements of a month: [name, GL, amount, in the cost?, item key (depreciation: a tick of its own)]
    els = (k) =>
      D
        ? BK[DEPI].items
            .filter((it) => it.da && Math.abs(it.da.get(k) || 0) >= 0.005)
            .map((it) => [itemCode(it), '', it.da.get(k), !R.depOffL(k, it.k) && it.inc !== 'No', it.k])
        : [...R.cdG.values()]
            .filter((x) => Math.abs(x.m.get(k) || 0) >= 0.005)
            .map((x) => [x.name, x.gl, x.m.get(k), R.cdOnL(k, x.gl), x.gl]),
    ck = (st, key, tip) =>
      `<button class="adlck" role="checkbox" aria-checked="${st}" data-adlm="${esc(key)}" title="${esc(tip)}"><i>${st === true ? '✓' : st === 'mixed' ? '–' : ''}</i></button>`,
    rows = [];
  keys.forEach((k) => {
    const xs = els(k),
      nIn = xs.filter((x) => x[3]).length,
      st = nIn === xs.length ? true : nIn ? 'mixed' : false,
      inAmt = xs.reduce((s, x) => s + (x[3] ? x[2] : 0), 0),
      nk = K + '|' + k;
    rows.push(
      `<tr class="l0"><td>${ck(st, K + '|' + k, st === true ? 'In the cost – click to take this month out' : 'Click to count the whole month')}</td><td><button class="adlopn" data-adln="${esc(nk)}" aria-expanded="${ADL.node.has(nk)}">${esc(depLab(k))} · ${plural(xs.length, 'cost element')}</button></td><td></td><td class="n">${fmt(M.get(k).all)}</td><td class="n">${Math.abs(inAmt) >= 0.5 ? fmt(inAmt) : '–'}</td><td>${st === true ? 'in the cost' : st ? `<span style="color:#B45309">${nIn} of ${xs.length} in the cost</span>` : `<span style="color:#B42318">${D ? 'taken out' : 'with the revenue'}</span>`}</td></tr>`
    );
    if (ADL.node.has(nk))
      xs.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).forEach(([n, g, v, on, ik]) =>
        rows.push(
          `<tr class="l2"><td>${ck(on, (D ? 'depi|' : 'cdi|') + k + '|' + ik, on ? 'In the cost – click to take it out of ' + depLab(k) : 'Click to count it in ' + depLab(k))}</td><td><bdi>${esc(n)}</bdi></td><td>${esc(g)}</td><td class="n">${fmt(v)}</td><td class="n">${on ? fmt(v) : '–'}</td><td>${on ? '' : `<span style="color:#B42318">${D ? 'taken out' : 'with the revenue'}</span>`}</td></tr>`
        )
      );
  });
  return `<tr class="adldet k-${D ? 'dp' : 'cd'}"><td></td><td colspan="6"><table class="adlt" style="margin:0"><thead><tr><th style="width:40px">In</th><th>Month › cost element</th><th>${D ? '' : 'GL'}</th><th class="n">Amount</th><th class="n">In the cost</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></td></tr>`;
}
// one cost element in one month in or out of the cost (depreciation, key 'month|item'); a whole month out stays one key
function adlDepItem(k, ik) {
  const its = BK[DEPI].items.filter((it) => it.da && Math.abs(it.da.get(k) || 0) >= 0.005).map((it) => it.k),
    pick = new Set(ST.depx.mode === 'all' ? [...R.depM.keys()] : ST.depx.pick || []);
  if (pick.has(k)) {
    // the whole month was out: it stays out, but this one comes back
    pick.delete(k);
    its.filter((x) => x !== ik).forEach((x) => pick.add(k + '|' + x));
  } else pick.has(k + '|' + ik) ? pick.delete(k + '|' + ik) : pick.add(k + '|' + ik);
  // every cost element of the month out: one key for the month
  if (its.length && its.every((x) => pick.has(k + '|' + x))) {
    its.forEach((x) => pick.delete(k + '|' + x));
    pick.add(k);
  }
  const it = BK[DEPI].items.find((x) => x.k === ik),
    out = pick.has(k) || pick.has(k + '|' + ik);
  depSet('pick', pick, (out ? 'Excluded depreciation ' : 'Counted depreciation ') + (it ? itemCode(it) + ' · ' : '') + depLab(k));
}
// one GL of the client deductions in one month counted or not (key 'month|GL'); a whole month counted stays one key
function adlCdItem(k, gl) {
  const months = [...R.cdM.keys()],
    gls = [...R.cdG.values()].filter((x) => Math.abs(x.m.get(k) || 0) >= 0.005).map((x) => x.gl),
    on = new Set(ST.cdx.mode === 'all' ? months : ST.cdx.mode === 'pick' ? ST.cdx.pick || [] : []);
  if (on.has(k)) {
    // the whole month was counted: it stays counted, but this GL goes back to the revenue
    on.delete(k);
    gls.filter((x) => x !== gl).forEach((x) => on.add(k + '|' + x));
  } else on.has(k + '|' + gl) ? on.delete(k + '|' + gl) : on.add(k + '|' + gl);
  if (gls.length && gls.every((x) => on.has(k + '|' + x))) {
    gls.forEach((x) => on.delete(k + '|' + x));
    on.add(k);
  }
  const full = months.every((m) => on.has(m)),
    inNow = on.has(k) || on.has(k + '|' + gl);
  cdSet(
    on.size ? (full ? 'all' : 'pick') : 'none',
    full ? [] : on,
    (inNow ? 'Counted client deductions ' : 'Excluded client deductions ') + gl + ' · ' + depLab(k)
  );
}
// a decision button on the Adjust list
function adlDecide(a) {
  const [k, v] = a.split(':');
  if (k === 'c' || k === 'o') {
    ST.unsView = k;
    unsSet(
      v === 'cut' ? 'cut' : 'pick',
      [],
      (k === 'c' ? 'Pending subcontractor invoices' : 'Orders not settled') +
        (v === 'cut'
          ? ': all ticked to ' + R.repLab
          : ': not added this month' + (R.unsInK[k] ? ' – your ticks cleared (Undo brings them back)' : ''))
    );
  } else if (k === 'dep')
    depSet(v === 'out' ? 'all' : 'pick', [], v === 'out' ? 'Depreciation: all excluded' : 'Depreciation: kept in the cost');
  else if (k === 'own') {
    const xs = ownStats().list.filter((x) => x.yes && !x.rate);
    change(
      xs.map((x) => ({ t: 'ownset', k: x.it.k, v: 'no' })),
      'Owner-supplied material: ' + plural(xs.length, 'item') + ' without a rate left out'
    );
  } else if (k === 'cd')
    cdSet(v === 'in' ? 'all' : 'none', [], v === 'in' ? 'Client deductions: all counted' : 'Client deductions: all excluded');
}

// the list's own clicks (capture: a figure click must not open the drill-down on these buttons)
document.addEventListener(
  'click',
  (e) => {
    if (!REG || ST.tab !== 'tadj') return;
    const a = e.target.closest(
      '#last [data-adla],#last [data-adln],#last [data-adlt],#last [data-adlm],#last [data-adld],#last [data-adlgo]'
    );
    if (!a) return;
    e.stopPropagation();
    const d = a.dataset;
    if (d.adla) ADL.open.has(d.adla) ? ADL.open.delete(d.adla) : ADL.open.add(d.adla);
    else if (d.adln) ADL.node.has(d.adln) ? ADL.node.delete(d.adln) : ADL.node.add(d.adln);
    else if (d.adlt) {
      ST.unsView = d.adlt[0];
      R.unsT = unsTree(d.adlt[0]);
      R.unsVis = new Map(); // no filter here: a tick takes every line of the row
      unsTick(d.adlt.slice(2));
    } else if (d.adlm) {
      const p = d.adlm.split('|'),
        rest = p.slice(2).join('|');
      if (p[0] === 'cdi') adlCdItem(p[1], rest);
      else if (p[0] === 'depi') adlDepItem(p[1], rest);
      else if (p[0] === 'dep') depToggle(d.adlm.slice(4));
      else cdToggle(d.adlm.slice(3));
    } else if (d.adld) adlDecide(d.adld);
    else if (d.adlgo) return modGo(d.adlgo);
    if (ST.tab === 'tadj') crDraw();
  },
  true
);
