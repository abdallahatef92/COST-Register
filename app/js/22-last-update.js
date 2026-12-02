// =====================================================================================  1 Update › Last update · ⋯ More
// 1 Update opens here: what the last SAP files brought (each file, the cut month), that it ties to CJI3, and what is next.
// The full Data log (coverage grid, every update) and All checks are one tab away.
function renderLast() {
  const D = META.dlog || { files: [], cov: {}, ovl: [] },
    cutYm = String(ST.cut).slice(0, 7),
    cutL = ymLbl(cutYm),
    { covers, chk } = dlHelp(D, cutYm),
    b0 = DBF.db ? dbBuilds()[0] : null,
    ok = Math.abs(R.diff) < 0.01,
    cov = (k) => (D.cov && D.cov[k] && D.cov[k][cutYm]) || null;
  const inCut = (f) => {
    const c = cov(f.src);
    if (!c || !['cji3', 'zintc1', 'zscprg01'].includes(f.src)) return '<span class="help">–</span>';
    return f.src === 'zscprg01'
      ? `${fmt(c.n)} certificate${c.n === 1 ? '' : 's'} · ${fmt(c.amt)}`
      : `${fmt(c.n)} line${c.n === 1 ? '' : 's'} · ${fmt(c.amt)}`;
  };
  const rows = dlFlow(
    D,
    (f) =>
      `<tr><td class="src">${DLSRC[f.src] || esc(f.src)}</td><td dir="auto">${esc(f.name)}</td><td>${f.src === 'prev' ? '<span class="help">your codes of last month</span>' : covers(f)}</td><td class="n">${f.rows == null ? '–' : fmt(f.rows)}</td><td class="n">${f.src === 'prev' ? '<span class="help">–</span>' : inCut(f)}</td><td>${chk(f)}</td></tr>`,
    (o) =>
      `<tr><td class="src">${esc(o.src)}</td><td dir="auto">${esc(o.file)}</td><td>${esc(o.covers)}</td><td class="n">${fmt(o.rows)}</td><td class="n"><span class="help">–</span></td><td>${o.chk}</td></tr>`,
    6
  );
  const c0 = cov('cji3'),
    kp = (l, v, cls) => `<div><span>${l}</span><b class="${cls || ''}">${v}</b></div>`;
  let h = `<div class="dlcard lu"><div class="dlh"><h3>Last update</h3><span class="help">what the SAP files brought · ${esc(DBF.name || 'no data file yet')}</span><span class="sp"></span><a class="lk" data-lgo="dlog">Full data log ›</a></div>
    <div class="luk">${kp('Updated', esc(b0 ? String(b0.built).slice(0, 16) : META.built))}${kp('Difference to CJI3', ok ? '0.00 ✓' : fmt2(R.diff), ok ? 'g' : 'r')}${kp('Cut month', esc(cutL))}${kp(esc(cutL) + ' in CJI3', c0 ? `${fmt(c0.n)} lines · ${fmtM(c0.amt)}` : '–')}</div>
    <table class="dlt"><tr><th>Source</th><th>File</th><th>Covers</th><th class="n">Rows</th><th class="n">In ${esc(cutL)}</th><th>Check</th></tr>${rows}</table></div>`;
  h += dlAgainst(false);
  // the checks: one line when all is OK; the failing ones open by themselves, in red
  const rec = checkRows().filter((x) => x[2] !== 'info'),
    bad = rec.filter(checkBad);
  h += bad.length
    ? `<div class="dlcard lubad"><div class="dlh"><h3>Reconciliation</h3><b class="bad">${bad.length} of ${rec.length} checks to look at</b><span class="sp"></span><a class="lk" data-lgo="chk">All checks ›</a></div>
      <table class="s"><tr><th>Check</th><th>Value</th><th>Status</th><th style="text-align:left">What it means</th></tr>${checkTr(bad)}</table></div>`
    : `<a class="lurow" data-lgo="chk"><b>Reconciliation</b><span>${rec.length} checks</span><span class="okc">all OK ✓</span><span class="sp"></span><span class="lk">open ›</span></a>`;
  // what is next: the coding and the decisions of the month
  const ls = leftStats(),
    dec = stepTasks('adj').filter((t) => !t.ok && !t.info).length;
  h += `<a class="lurow" data-lgo="${ls.n ? 'cod' : 'adj'}"><b>What's next</b><span>${ls.n ? `${ls.n.toLocaleString('en-US')} item${ls.n === 1 ? '' : 's'} to code · ${fmtM(ls.l)}` : 'everything is coded'}${dec ? ` · ${dec} to decide` : ''}</span><span class="sp"></span><span class="lk">${ls.n ? 'Coding' : 'Data adjustment'} ›</span></a>`;
  $('last').innerHTML = h;
}
$('last').addEventListener('click', (e) => {
  const a = e.target.closest('[data-lgo]');
  if (!a) return;
  const g = a.dataset.lgo;
  if (g === 'cod' || g === 'adj') return goSec(g);
  ST.tab = g;
  render();
  $('wrap').scrollTop = 0;
});
// ⋯ More: the short state next to each choice
function renderMore() {
  const b0 = DBF.db ? dbBuilds()[0] : null;
  $('mhDlog').textContent = 'last: ' + (b0 ? String(b0.built).slice(0, 16) : META.built);
  $('mhDb').textContent = DBF.db ? DBF.name || 'open' : 'not saved to a file';
}
