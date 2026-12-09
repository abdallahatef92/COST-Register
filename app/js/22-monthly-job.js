// =====================================================================================  Monthly job: the 4 steps of the menu, each with its live status, and the closing export
// Side navigation › Monthly job opens a panel: the steps of the top bar (Data … Client Invoices) and the closing export (5.39).
// Done / Now / To do come from the register; "Go ›" opens the place. It opens by itself once after each update.
const JOBK = () => LSK + ':exported'; // the cut date the Excel report was last exported for (this browser)
const jobExported = () => {
  try {
    return localStorage.getItem(JOBK()) === ST.cut;
  } catch (e) {
    return false;
  }
};
function jobSteps() {
  const b0 = DBF.db ? dbBuilds()[0] : null,
    ls = leftStats(),
    nn = pkNoName().length,
    ok = Math.abs(R.diff) < 0.01;
  const ua = (v) => R.unsInK[v] + R.unsExcK[v],
    hasUns = HASUNS && (ua('o') || ua('c')),
    dec = [ST.uns.mode, ST.unsc.mode, ST.depx.mode].some((m) => m && m !== 'none'),
    own = HASOWN ? ownStats() : null,
    need = hasUns || DEPI >= 0 || (own && own.n);
  // step 4 › Go: the first place still open – not settled / not in CJI3, depreciation, then the owner material rates
  const unsSet = [ST.uns.mode, ST.unsc.mode].some((m) => m && m !== 'none'),
    depSet = ST.depx.mode && ST.depx.mode !== 'none',
    open4 =
      !dec && hasUns && !unsSet
        ? ['uns', 'Orders not settled ›']
        : !dec && DEPI >= 0 && !depSet
          ? ['dep', 'Asset depreciation ›']
          : own && own.noRate
            ? ['own', 'Owner-supplied material ›']
            : ['adjl', 'Data adjustment ›'];
  const bud = typeof stepTasks === 'function' ? stepTasks('bud') : [],
    budOk = !!ST.bud && bud.every((x) => x.ok || x.info),
    fc = typeof stepTasks === 'function' ? stepTasks('fc') : [],
    fcOk = !!ST.bud && fc.every((x) => x.ok || x.info),
    inv = jobInv();
  // the steps of the month, with the names of the top bar (owner, 5.39): Data · Data adjustment · Coding · Actual · Budget ·
  // Forecast · Client Invoices; each says when it is done
  return [
    {
      k: 'chk',
      t: 'Data',
      d: 'Upload the new SAP reports',
      w: 'Difference to CJI3 = 0.00',
      done: ok,
      s:
        (b0 ? `updated ${dLong(b0.built)} · cut ${dLong(b0.cut)}` : `built ${dLong(META.built)} · cut ${dLong(META.cut)}`) +
        (ok ? ' · difference 0.00 ✓' : ' · difference ' + fmt2(R.diff) + ' – open the checks'),
      go: ok ? 'upd' : 'chk',
      gl: ok ? (DBF.db ? 'Upload ›' : 'SAP files ›') : 'Checks ›',
    },
    {
      k: 'adj',
      t: 'Data adjustment',
      d: 'Orders not settled, pending subcontractor invoices, owner-supplied material, depreciation – add to the cost or not',
      w: 'each question answered',
      done: !need || (dec && !(own && own.noRate)),
      s: !need
        ? 'nothing to decide this month'
        : [
            dec ? '' : 'add to the cost or not – not decided yet',
            own && own.noRate ? `${own.noRate} owner-supplied materials still need a rate` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'decided',
      go: open4[0],
      gl: open4[1],
    },
    {
      k: 'cod',
      t: 'Coding',
      d: 'PKG, MNL and cost element for every item – the largest cost first; name every new PKG',
      w: 'everything coded, every PKG has a name',
      done: ls.pc >= 100 && !nn,
      s: `${ls.pc}% coded${ls.l >= 0.5 ? ' · ' + fmtM(ls.l) + ' left' : ''}${nn ? ' · ' + nn + ' PKG without a name' : ''}`,
      go: ls.pc >= 100 && nn ? 'pkl' : 'cod',
      gl: ls.pc >= 100 && nn ? 'PKG names ›' : 'Coding ›',
    },
    {
      k: 'act',
      t: 'Actual',
      d: 'Look at the month: Summary, Expenses, PO register',
      w: 'Cost summary ties to CJI3',
      done: ok,
      s: ok ? 'ties to CJI3 · difference 0.00 ✓' : 'difference ' + fmt2(R.diff),
      go: 'sum',
      gl: 'Summary ›',
    },
    {
      k: 'bud',
      t: 'Budget',
      d: 'Read the cost report, type the progress per BOQ item',
      w: 'Cost report read',
      done: budOk,
      s: !ST.bud
        ? 'the cost report is not read yet'
        : budOk
          ? 'cost report read · progress in'
          : (bud.find((x) => !x.ok && !x.info) || {}).title || '',
      go: 'bca',
      gl: ST.bud ? 'Budget ›' : 'Read the cost report ›',
    },
    {
      k: 'fc',
      t: 'Forecast',
      d: 'Check ETC and EAC per PKG',
      w: 'every PKG within its budget (EAC ≤ BAC) or its ETC checked',
      done: fcOk,
      s: !ST.bud
        ? 'read the cost report in Budget first'
        : fcOk
          ? 'no PKG over budget'
          : (fc.find((x) => !x.ok && !x.info) || {}).title || '',
      go: 'bsum',
      gl: 'Forecast ›',
    },
    {
      k: 'inv',
      t: 'Client Invoices',
      d: 'The client invoices in CJI3 and their deductions',
      w: 'Invoices to the cut entered',
      done: inv.done,
      s: inv.s,
      go: 'cinv',
      gl: 'Client Invoices ›',
    },
  ];
}
// Client Invoices is done when an invoice of the cut month is in CJI3
function jobInv() {
  if (typeof civRows !== 'function' || !civHas()) return { done: false, s: 'no invoice details in this build' };
  const iv = civInvoices(civRows()).filter((x) => x.ty === 'RV'),
    now = iv.filter((x) => x.p === R.rep).length,
    last = iv.reduce((m, x) => (x.d > m ? x.d : m), 0);
  return {
    done: now > 0,
    s:
      iv.length.toLocaleString('en-US') +
      ' invoices to date' +
      (now ? ' · ' + now + ' in ' + (PER[R.rep] || 'the cut month') : ' · none in ' + (PER[R.rep] || 'the cut month') + ' yet') +
      (last ? ' · last ' + dLong(String(last).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3')) : ''),
  };
}
function renderJob() {
  const st = jobSteps(),
    n = st.filter((x) => x.done).length,
    now = st.findIndex((x) => !x.done);
  const c = $('jobN');
  if (c) c.textContent = n + ' / ' + st.length;
  const m = $('mjob');
  if (!m || m.hidden) return;
  m.innerHTML = `<div class="hd"><div><h2>Monthly job · ${esc(PER[R.rep] || '')}</h2><div class="sub">the steps of the top bar, the same every month · each says when it is done</div></div><button class="x" data-job="x" title="Close">✕</button></div>
    <div class="jbar"><i style="width:${Math.round((100 * n) / st.length)}%"></i></div><div class="bl">${n} of ${st.length} steps done</div>
    ${st
      .map((x, i) => {
        const cls = x.done ? 'ok' : i === now ? 'now' : 'todo';
        return `<div class="st ${cls}"><div class="n">${x.done ? '✓' : i + 1}</div><div class="tx"><b>${x.t}</b><div class="d">${x.d}</div><div class="w">Done when: ${esc(x.w)}</div><div class="s">${x.done ? 'Done' : i === now ? 'Now' : 'To do'} · ${esc(x.s)}</div></div><div class="gos"><button class="go" data-job="${x.go}">${x.gl}</button>${x.x2 ? `<button class="go x2" data-job="${x.x2[0]}">${x.x2[1]}</button>` : ''}</div></div>`;
      })
      .join('')}
    <div class="st ${jobExported() ? 'ok' : 'todo'} end"><div class="n">⇩</div><div class="tx"><b>Then: export the monthly report</b><div class="d">the closing action of the month – every report in one Excel file</div><div class="s">${jobExported() ? 'exported for this cut ✓' : 'not exported for this cut yet'}</div></div><div class="gos"><button class="go" data-job="xl">⇩ Export the monthly report</button><button class="go x2" data-job="rep">Expenses ›</button></div></div>
    <div class="ft">How to code a row: ⚙ Settings › Help › Coding guide · this panel opens by itself after each update</div>`;
}
function jobOpen(on) {
  let m = $('mjob');
  if (!m) {
    m = document.createElement('div');
    m.id = 'mjob';
    m.className = 'mjob';
    document.body.appendChild(m);
  }
  m.hidden = !on;
  // one side panel at a time: the Monthly job closes the drawer
  if (on && $('drawer')) $('drawer').classList.remove('open', 'wide');
  if (on && $('gloss')) $('gloss').hidden = true;
  renderJob();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-job]');
  if (!b) return;
  const k = b.dataset.job;
  if (k === 'x') return jobOpen(false);
  if (k === 'upd') {
    if (DBF.db) $('bAdd').click();
    else {
      ST.tab = 'dlog';
      render();
    }
    return;
  }
  if (k === 'chk') ST.tab = 'chk';
  else if (k === 'cod') ST.tab = 'cod';
  else if (k === 'pkl') ST.tab = 'pkl';
  else if (k === 'xl')
    return $('bExport').onclick({ shiftKey: true }); // the full monthly report, whatever page is open
  else if (['uns', 'dep', 'cdx', 'own', 'adjl', 'bsum', 'bca', 'sum', 'cinv'].includes(k)) ST.tab = k;
  else if (k === 'rep') {
    ST.tab = 'xpm';
    ST.xpPage = 'month';
  }
  sel.clear();
  render();
});
$('bJob').onclick = () => jobOpen($('mjob') ? $('mjob').hidden : true);

// one side panel at a time: a drawer that opens closes the Monthly job; Esc closes it
new MutationObserver(() => {
  const m = $('mjob');
  if ($('drawer').classList.contains('open') && m && !m.hidden) jobOpen(false);
}).observe($('drawer'), { attributes: true, attributeFilter: ['class'] });
document.addEventListener('keydown', (e) => {
  const m = $('mjob');
  if (e.key === 'Escape' && m && !m.hidden) jobOpen(false);
});
