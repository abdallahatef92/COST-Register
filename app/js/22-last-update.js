// =====================================================================================  Data › SAP reports (5.38) · ⋯ More
// One card per SAP report, in a fixed order: what to run in SAP (T-code + layout), whether it is in, what it covers, its cut
// date (the last posting date in the file) and when it was uploaded – with one button to upload or replace it. Details grow the
// card in place. Below: the updates (last 5 · show all) and the checks on one line. The full Data log is one link away.
const REPS = [
  { k: 'cji3', n: 'Actual cost lines', t: 'CJI3N', lay: 'FICO2', req: 1 },
  { k: 'zscprg01', n: 'Subcontractor invoices', t: 'ZSCPRG01', lay: 'SC BYDATE2' },
  { k: 'zscd04', n: 'Subcontractor deductions', t: 'ZSCD04', lay: 'SUBDED' },
  { k: 'zintc1', n: 'Internal orders', t: 'ZINTC1', lay: 'ORDER COST' },
  { k: 'mb52', n: 'Material groups', t: 'MB52', lay: 'MB52-MAT G' },
  { k: 'bud', n: 'Cost report', wb: 1 },
];
const LUO = { open: new Set(), all: false }; // the cards open in place · every update shown
const ymEnd = (ym) => (ym ? new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10) : '');
// when each SAP file went into the data file (the first update that had it)
function luUploaded() {
  const m = new Map();
  if (DBF.db)
    try {
      dbRows(
        'SELECT f.name, min(b.built) AS up FROM build_files x JOIN source_files f ON f.id = x.file_id JOIN builds b ON b.id = x.build_id GROUP BY f.id'
      ).forEach((r) => m.set(r.name, String(r.up || '').slice(0, 10)));
    } catch (e) {
      /* an older data file */
    }
  return m;
}
function luCard(c, D, cutYm, up) {
  const fs = c.k === 'bud' ? [] : D.files.filter((f) => f.src === c.k || (c.k === 'mb52' && f.src === 'me2n')),
    has = c.k === 'bud' ? !!ST.bud : fs.length > 0,
    snap = c.k === 'mb52',
    last = fs
      .map((f) => f.last || '')
      .sort()
      .pop(),
    first = fs
      .map((f) => f.first || '')
      .filter(Boolean)
      .sort()[0],
    old = has && !snap && c.k !== 'bud' && last && last < cutYm;
  const st = !has
    ? c.req
      ? ['r', 'Not uploaded – needed']
      : ['a', 'Not uploaded']
    : old
      ? ['a', 'Older than the cut']
      : snap
        ? ['n', 'Stock list · no dates'] // MB52 is a snapshot: nothing to be old or new against the cut
        : ['g', c.k === 'bud' ? 'Uploaded' : 'Up to date'];
  const cutD =
      c.k === 'bud'
        ? ''
        : fs
            .map((f) => f.lastDate || ymEnd(f.last))
            .filter(Boolean)
            .sort()
            .pop() || '',
    upD =
      c.k === 'bud'
        ? String((ST.bud && ST.bud.at) || '').slice(0, 10)
        : fs
            .map((f) => up.get(f.name) || String(META.built).slice(0, 10))
            .sort()
            .pop() || '',
    covers = c.k === 'bud' ? (ST.bud ? esc(ST.bud.file) : '') : snap ? (has ? 'stock list' : '') : first ? span(first, last) : '';
  const line = (l, v) => `<div class="lul"><span>${l}</span> ${v ? esc(v) : '–'}</div>`;
  const open = LUO.open.has(c.k) && has;
  const det = open
    ? `<div class="ludet">${
        c.k === 'bud'
          ? `<div><b>File</b> ${esc(ST.bud.file)}</div><div><b>Read</b> ${fmt(ST.bud.items.length)} BOQ items · ${fmt(ST.bud.res.length)} resource lines</div>`
          : fs
              .map(
                (f) =>
                  `<div dir="auto"><b>File</b> ${esc(f.name)}</div><div><b>Cut type</b> ${esc(f.cut || '')}</div>${f.rows != null ? `<div><b>Rows used</b> ${fmt(f.used == null ? f.rows : f.used)} of ${fmt(f.rows)}</div>` : ''}<div><b>Merged by</b> ${esc(f.merge || '')}</div>${f.note ? `<div class="help">${esc(f.note)}</div>` : ''}`
              )
              .join('<hr>')
      }</div>`
    : '';
  const btn = c.k === 'bud' ? `data-bud="read"` : `data-lgo="upload"`, // the cost report is read here or in Budget
    bl = has ? '⇄ Replace…' : '⇪ Upload…',
    aria = (has ? 'Replace ' : 'Upload ') + (c.t || c.n);
  return `<div class="luc ${st[0]}" data-rep="${c.k}"><div class="luh"><b>${c.n}</b><span class="${c.req ? 'req' : 'opt'}">${c.req ? 'required' : 'optional'}</span></div>
    <div class="lup">${c.wb ? '<span class="tc wb">Excel workbook</span>' : `<span class="tc"><small>T-code</small> ${c.t}</span>${c.lay ? `<span class="lay">layout ${c.lay}</span>` : ''}`}</div>
    <div class="lus ${st[0]}"><i></i>${st[1]}</div>
    ${
      c.k === 'bud'
        ? // the cost report: its file, what it holds and when it was read (owner, 5.39)
          line('File', ST.bud ? ST.bud.file : '') +
          line('Holds', ST.bud ? fmt(ST.bud.items.length) + ' BOQ items · ' + fmt(budPkgs(budCalc()).length) + ' PKGs' : '') +
          line('Read on', dLong(upD))
        : line('Covers', covers) + line('Last posting', dLong(cutD)) + line('Uploaded', dLong(upD))
    }${det}
    <div class="lub"><button class="${has ? '' : 'pri'}" ${btn} aria-label="${aria}">${bl}</button>${has ? `<a class="lk" data-lgo="det" data-k="${c.k}" role="button" tabindex="0">${open ? 'Less ‹' : 'Details ›'}</a>` : ''}</div></div>`;
}
function renderLast() {
  const D = META.dlog || { files: [], cov: {}, ovl: [] },
    cutYm = String(ST.cut).slice(0, 7),
    cutL = ymLbl(cutYm),
    up = luUploaded(),
    ok = Math.abs(R.diff) < 0.01;
  // what to upload for this month: a missing CJI3, any report older than the cut, a missing optional report
  const todo = REPS.filter((c) => {
    const fs = c.k === 'bud' ? [] : D.files.filter((f) => f.src === c.k || (c.k === 'mb52' && f.src === 'me2n'));
    if (c.k === 'bud') return !ST.bud;
    if (!fs.length) return true;
    if (c.k === 'mb52') return false;
    const l = fs
      .map((f) => f.last || '')
      .sort()
      .pop();
    return l && l < cutYm;
  });
  const why = todo.map((c) =>
    c.k === 'bud'
      ? ST.bud
        ? ''
        : 'the cost report is not uploaded'
      : c.n + (D.files.some((f) => f.src === c.k) ? ' is older than the cut' : ' is not uploaded')
  );
  let h = `<div class="lutop ${todo.length ? 'todo' : 'done'}"><div><h3>${todo.length ? `${todo.length} report${todo.length === 1 ? '' : 's'} to upload for ${esc(cutL)}` : `All SAP reports are in for ${esc(cutL)}`}</h3><span>${todo.length ? esc(why.join(' · ')) + ' · ' : ''}${ok ? 'CJI3 ties (difference 0.00)' : 'Difference to CJI3 ' + fmt2(R.diff)}</span></div><span class="sp"></span><span class="help">only upload what is new<br>or drop the files anywhere on this page</span></div>`;
  h += `<div class="lugrid">${REPS.map((c) => luCard(c, D, cutYm, up)).join('')}</div>`;
  // the updates: the last one on a line, the last 5 (or all) under it; without a data file, one to create
  const bs = DBF.db ? dbBuilds() : [],
    b0 = bs[0],
    delta = bs[1] ? (b0.cji3_cost || 0) - (bs[1].cji3_cost || 0) : null;
  h += `<div class="lublk"><div class="luh2"><b>Updates</b><span class="help">last update ${esc(dLong(b0 ? b0.built : META.built))} · CJI3 ${fmt(META.cost)}${delta != null ? ` · ${delta >= 0 ? '+' : ''}${fmt(delta)}` : ''} · difference ${ok ? '0.00 ✓' : fmt2(R.diff)}</span><span class="sp"></span>${bs.length > 1 ? `<a class="lk" data-lgo="all" role="button" tabindex="0">${LUO.all ? 'Show less ‹' : bs.length > 5 ? 'Show last 5 ›' : 'Show all ›'}</a>` : ''}</div>
    ${
      !DBF.db
        ? `<div class="lunodb">No data file yet – earlier updates are not kept. <button class="pri" data-asgo="pick">Create data file…</button></div>`
        : LUO.all
          ? `<table class="s lut"><tr><th>Updated</th><th>Cut date</th><th class="n">CJI3 cost</th><th>Files</th></tr>${bs
              .slice(0, LUO.more ? bs.length : 5)
              .map(
                (b) =>
                  `<tr><td>${esc(dLong(b.built))} ${esc(String(b.built).slice(11, 16))}</td><td>${esc(dLong(b.cut))}</td><td class="n">${fmt(b.cji3_cost || 0)}</td><td class="help">${esc(
                    (() => {
                      try {
                        return Object.values(JSON.parse(b.files || '{}')).flat().length + ' files';
                      } catch (e) {
                        return '';
                      }
                    })()
                  )}</td></tr>`
              )
              .join(
                ''
              )}</table>${bs.length > 5 && !LUO.more ? '<a class="lk" data-lgo="more5" role="button" tabindex="0">Show all ' + bs.length + ' ›</a>' : ''}`
          : ''
    }<a class="lk luful" data-lgo="dlog">Full data log ›</a></div>`;
  // the checks: one line when all is OK; the failing ones open by themselves, in red
  const rec = checkRows().filter((x) => x[2] !== 'info'),
    bad = rec.filter(checkBad);
  h += bad.length
    ? `<div class="dlcard lubad"><div class="dlh"><h3>Checks</h3><b class="bad">${bad.length} of ${rec.length} checks to look at</b><span class="sp"></span><a class="lk" data-lgo="chk">All checks ›</a></div>
      <table class="s"><tr><th>Check</th><th>Value</th><th>Status</th><th style="text-align:left">What it means</th></tr>${checkTr(bad)}</table></div>`
    : `<a class="lurow" data-lgo="chk"><b>Checks</b><span>${rec.length} checks</span><span class="okc">all OK ✓</span><span class="sp"></span><span class="lk">open ›</span></a>`;
  $('last').innerHTML = h;
}
$('last').addEventListener('click', (e) => {
  const a = e.target.closest('[data-lgo]');
  if (!a) return;
  const g = a.dataset.lgo;
  if (g === 'cod' || g === 'adj') return goSec(g);
  if (g === 'upload') return $('bAdd').click();
  if (g === 'det') {
    LUO.open.has(a.dataset.k) ? LUO.open.delete(a.dataset.k) : LUO.open.add(a.dataset.k);
    return renderLast();
  }
  if (g === 'all') {
    LUO.all = !LUO.all;
    LUO.more = false;
    return renderLast();
  }
  if (g === 'more5') {
    LUO.more = true;
    return renderLast();
  }
  ST.tab = g;
  render();
  $('wrap').scrollTop = 0;
});
$('last').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('a[role="button"]')) {
    e.preventDefault();
    e.target.click();
  }
});
// ⋯ More: the short state next to each choice
function renderMore() {
  const b0 = DBF.db ? dbBuilds()[0] : null;
  $('mhDlog').textContent = 'last: ' + dLong(b0 ? b0.built : META.built);
  $('mhDb').textContent = DBF.db ? DBF.name || 'open' : 'not saved to a file';
}
