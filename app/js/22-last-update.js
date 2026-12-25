// =====================================================================================  Data › SAP reports (5.38) · ⋯ More
// One card per SAP report, in a fixed order: what to run in SAP (T-code + layout), whether it is in, what it covers, its cut
// date (the last posting date in the file) and when it was uploaded – with one button to upload or replace it. Details grow the
// card in place. Below: the updates (last 5 · show all) and the checks on one line. The full Data log is one link away.
// what each SAP file gives the register (Details ›, owner 5.431)
const REPFEED = {
  cji3: 'every bucket – the actual cost; the CJI3 total the register ties to',
  zscprg01: 'Subcontractor bucket – invoice detail per PO; Pending subcontractor invoices',
  zscsrv1: 'PO titles, units and types of works',
  zscd04: 'Subcontractor deductions – one item per PO and type of deduction',
  zintc1: 'Orders: fleet, fuel, trips – the order detail behind CJI3 settlements; Orders not settled',
  mb52: 'Material names and material groups (lookup)',
};
const ymDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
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
// CJI3: what the file covers (owner, 5.43) – the posting dates from / to, when it was pulled from SAP (the latest Created on +
// Time of entry) and per month the cost (debit, credit) and the revenue (4xxxxxxx, kept out of the cost) apart
function cjCov() {
  const c = (META.dlog && META.dlog.cov && META.dlog.cov.cji3) || {},
    ms = Object.keys(c).sort(),
    fs = ((META.dlog && META.dlog.files) || []).filter((f) => f.src === 'cji3'),
    has = ms.length > 0 && c[ms[0]].dr !== undefined; // a register built before 5.43: no split yet – the next update adds it
  const first = has
      ? ms
          .map((m) => c[m].first)
          .filter(Boolean)
          .sort()[0] || ''
      : fs
          .map((f) => f.firstDate || (f.first ? f.first + '-01' : ''))
          .filter(Boolean)
          .sort()[0] || '',
    last = has
      ? ms
          .map((m) => c[m].last)
          .filter(Boolean)
          .sort()
          .pop() || ''
      : fs
          .map((f) => f.lastDate || ymEnd(f.last))
          .filter(Boolean)
          .sort()
          .pop() || '',
    ent = has
      ? ms
          .map((m) => c[m].ent || '')
          .sort()
          .pop() || ''
      : '';
  return { c, ms, has, first, last, ent };
}
// the next CJI3N run (owner, 5.45): Posting date From = the 1st of the register's last CJI3 month (late postings to it come in;
// the lines already in the register are skipped), To = the end of the month after – a short file instead of the whole project
function cjiNext() {
  const V = cjCov(),
    base = String(V.last || ST.cut || '').slice(0, 7);
  if (!/^\d{4}-\d\d$/.test(base)) return null;
  let y = +base.slice(0, 4),
    m = +base.slice(5, 7) + 1;
  if (m > 12) {
    m = 1;
    y++;
  }
  const nx = y + '-' + String(m).padStart(2, '0'),
    sap = (d) => d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4);
  return { from: sap(base + '-01'), to: sap(ymEnd(nx)), base, nx };
}
const cjiNextTxt = (x) =>
  `<b>Monthly</b> – type in SAP: CJI3N · layout FICO2 · Posting date From <b>${x.from}</b> To <b>${x.to}</b> (the next cut date, the end of ${esc(ymLbl(x.nx))}) · no limit on the number of hits.<br><span class="help">${esc(ymLbl(x.base))} is in again on purpose: its late postings come in; the lines already in the register are ignored as duplicates.</span><br><b>Each quarter and at year-end</b> – Posting date From blank: the whole project.`;
const dShort = (d) => (d ? +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] : '');
// SAP files (owner, 5.43): one table, a row per report – what to run, whether it is in, the posting dates it covers,
// its lines and amount, when it was uploaded (when CJI3 was pulled from SAP: the CJI3 coverage card, owner 5.44). A row's Details open under it.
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
  const cv = c.k === 'cji3' ? cjCov() : null,
    toD =
      fs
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
    rows = fs.reduce((t, f) => t + (f.used == null ? f.rows || 0 : f.used), 0),
    amt = c.k === 'cji3' ? META.cost : fs.reduce((t, f) => t + (f.amt || 0), 0);
  const open = LUO.open.has(c.k) && has;
  const det = open
    ? `<tr class="ludet"><td></td><td colspan="10">${
        c.k === 'bud'
          ? `<div><b>File</b> ${esc(ST.bud.file)}</div><div><b>Read</b> ${fmt(ST.bud.items.length)} BOQ items · ${fmt(ST.bud.res.length)} resource lines</div>`
          : (c.k === 'cji3' && cjiNext() ? `<dl class="ludl"><dt>Next run</dt><dd>${cjiNextTxt(cjiNext())}</dd></dl><hr>` : '') +
            fs
              .map((f) => {
                // owner 5.431: Details shows months and counts, what the file feeds, its cut type and how it merges
                const nm = f.first && f.last ? ymDiff(f.first, f.last) + 1 : 0,
                  cnt = [
                    f.pos ? fmt(f.pos) + ' POs' : '',
                    f.certs ? fmt(f.certs) + ' invoices' : '',
                    f.rows != null ? fmt(f.used == null ? f.rows : f.used) + ' of ' + fmt(f.rows) + ' rows used' : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  kv = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
                return `<dl class="ludl">${kv('File', `<span dir="auto">${esc(f.name)}</span>`)}${kv('Months in the file', nm ? esc(ymLbl(f.first) + ' → ' + ymLbl(f.last)) + ` · ${nm} month${nm > 1 ? 's' : ''}` : 'no dates – a list as of the download')}${kv('Count', esc(cnt))}${kv('Against the cut', !f.last ? '' : f.last < cutYm ? `<b class="lus a">stops before the cut</b> – the last month is ${esc(ymLbl(f.last))}, the cut is ${esc(ymLbl(cutYm))}` : f.last > cutYm ? `covers the cut month · goes past it to ${esc(ymLbl(f.last))} – the months after the cut are kept for next month` : 'covers the cut month ✓')}${f.src === 'cji3' ? kv('Posting dates', 'day by day in the <a class="lk" data-lgo="cov">CJI3 coverage</a> tab') : ''}${kv('Feeds', esc(REPFEED[f.src] || ''))}${kv('Cut type', esc(f.cut || ''))}${kv('Merged by', esc(f.merge || ''))}${f.note ? kv('Note', `<span class="help">${esc(f.note)}</span>`) : ''}${f.src === 'cji3' && f.rows === 5000 ? kv('Check', '<b class="lus a">exactly 5,000 rows</b> – SAP may have stopped at its maximum number of hits; run CJI3N again with no limit') : ''}</dl>`;
              })
              .join('<hr>')
      }</td></tr>`
    : '';
  const btn = c.k === 'bud' ? `data-bud="read"` : `data-lgo="upload"`, // the cost report is read here or in Budget
    aria = (has ? 'Replace ' : 'Upload ') + (c.t || c.n),
    td = (v, cls) => `<td class="${cls || ''}">${v || '<span class="help">–</span>'}</td>`,
    dates =
      c.k === 'bud'
        ? `<td colspan="2" class="help">${ST.bud ? esc(ST.bud.file) : 'the budget per PKG – optional'}</td>`
        : snap
          ? `<td colspan="2" class="help">${has ? 'a snapshot – as of the download' : 'material groups – optional'}</td>`
          : !has
            ? `<td colspan="2" class="help">${c.req ? 'needed – run it in SAP and upload it' : 'optional'}</td>`
            : td(cv && cv.first ? dLong(cv.first) : esc(ymLbl(first))) + td(esc(dLong(cv && cv.last ? cv.last : toD)));
  return `<tbody class="luc ${st[0]}" data-rep="${c.k}"><tr>
    <td class="help">${REPS.indexOf(c) + 1}</td>
    <td><b>${c.n}</b>${c.req ? ' <span class="req">required</span>' : ''}</td>
    <td>${c.wb ? '<span class="lay">Excel workbook</span>' : `<span class="tc">${c.t}</span>`}</td>
    <td><span class="lay"${c.k === 'cji3' && cjiNext() ? ` title="next run: Posting date From ${cjiNext().from} To ${cjiNext().to}"` : ''}>${c.lay || ''}</span></td>
    <td><span class="lus ${st[0]}">${st[1]}</span></td>
    ${dates}
    ${td(has && rows ? fmt(rows) : c.k === 'bud' && ST.bud ? fmt(ST.bud.items.length) : '', 'n')}
    ${td(has && amt ? fmt(amt) : '', 'n')}
    ${td(esc(dLong(upD)), 'cup')}
    <td class="lub"><button class="${has ? '' : 'pri'}" ${btn} aria-label="${aria}">${has ? '⇄ Replace' : '⇪ Upload'}</button>${has && c.k !== 'bud' ? ` <button data-lgo="dl" data-k="${c.k}" title="${DBF.db ? 'Download this SAP file as uploaded, every column, to Excel' : 'Download needs the data file – the SAP files are kept in it (⚙ Settings › Data file)'}" aria-label="Download ${esc(c.t || c.n)}"${DBF.db ? '' : ' class="off"'}>⇩<span class="bl"> Download</span></button>` : ''}${has ? ` <a class="lk" data-lgo="det" data-k="${c.k}" role="button" tabindex="0" aria-expanded="${open}">${open ? 'Less ‹' : 'Details ›'}</a>` : ''}</td>
  </tr>${det}</tbody>`;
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
    if (c.k === 'bud') return false; // optional: never a to-do here (owner, deep test 5.45)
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
  let h = `<div class="lutop ${todo.length ? 'todo' : 'done'}"><div><h3>${todo.length ? `${todo.length} report${todo.length === 1 ? '' : 's'} to upload for ${esc(cutL)}` : `All SAP reports are in for ${esc(cutL)}`}</h3><span>${todo.length ? esc(why.join(' · ')) + ' · ' : ''}${ok ? 'CJI3 ties (difference 0.00)' : 'Difference to CJI3 ' + fmt2(R.diff)}</span></div><span class="sp"></span><button class="pri" data-lgo="upload">⇪ Upload files…</button><span class="help">only what is new · or drop the files on the page</span></div>`;
  h += `<div class="rtt"><b>SAP files</b><span>what to run in SAP · what is in the register</span></div><div class="lutw"><table class="s lutab"><thead><tr><th>#</th><th>Report</th><th>Run in SAP</th><th title="the layout to pick in SAP before you export">Layout</th><th>Status</th><th>Posting from</th><th>Posting to</th><th class="n">Lines</th><th class="n">Amount</th><th class="cup">Uploaded</th><th></th></tr></thead>${REPS.map((c) => luCard(c, D, cutYm, up)).join('')}</table></div>`;
  // the checks: one line when all is OK; the failing ones open by themselves, in red
  const rec = checkRows().filter((x) => x[2] !== 'info'),
    bad = rec.filter(checkBad);
  h += bad.length
    ? `<div class="dlcard lubad"><div class="dlh"><h3>Checks</h3><b class="bad">${bad.length} of ${rec.length} checks to look at</b><span class="sp"></span><a class="lk" data-lgo="chk">All checks ›</a></div>
      <table class="s"><tr><th>Check</th><th>Value</th><th>Status</th><th style="text-align:left">What it means</th></tr>${checkTr(bad)}</table></div>`
    : `<a class="lurow" data-lgo="chk"><b>Checks</b><span>${rec.length} checks</span><span class="okc">all OK ✓</span><span class="sp"></span><span class="lk">open ›</span></a>`;
  $('last').innerHTML = h;
}
// CJI3 coverage (owner, 5.43): what the file covers, clearly – posting dates from / to, when it was pulled from SAP, and month by
// month the lines, the cost (debit · credit · net) and the revenue apart (a client invoice made a month look negative)
function renderCov() {
  const V = cjCov(),
    cut = String(ST.cut),
    cutYm = cut.slice(0, 7),
    card = (l, v, n, cls) => `<div class="cvk"><small>${l}</small><b class="${cls || ''}">${v}</b><span class="help">${n}</span></div>`;
  if (!V.ms.length) {
    $('last').innerHTML = '<div class="lunodb">No CJI3 in the register yet – upload it on SAP files.</div>';
    return;
  }
  const C = V.c,
    // the months between the first and the last posting with no line at all
    all = [];
  for (let y = +V.ms[0].slice(0, 4), m = +V.ms[0].slice(5, 7); ; m++) {
    if (m > 12) y++, (m = 1);
    const ym = y + '-' + String(m).padStart(2, '0');
    all.push(ym);
    if (ym >= V.ms[V.ms.length - 1] || all.length > 240) break;
  }
  const gaps = all.filter((ym) => !C[ym]),
    early = V.ent && V.ent.slice(0, 10) < cut, // pulled before the cut date: postings up to the cut may be missing
    short = V.last && V.last < cut && cutYm >= V.ms[V.ms.length - 1], // the last posting is before the cut date
    tot = (k) => V.ms.reduce((t, m) => t + (C[m][k] || 0), 0),
    hasRev = V.has && V.ms.some((m) => Math.abs(C[m].rev) >= 0.5);
  let h = `<div class="cvks">${card('Posting date from', dLong(V.first), 'the first line in the file')}${card('Posting date to', dLong(V.last), V.last >= cut ? '= the cut date ✓' : 'the cut date is ' + dLong(cut), V.last >= cut ? '' : 'w')}${card('Pulled from SAP', V.ent ? dLong(V.ent.slice(0, 10)) + ' ' + V.ent.slice(11, 16) : '–', V.ent ? 'the latest Created on + Time of entry' : 'update once to see it', early ? 'r' : '')}${card('Cost · revenue', fmt(META.cost) + (hasRev ? ' · ' + fmt(-tot('rev')) : ''), hasRev ? 'cost = the CJI3 in the register · revenue kept out' : 'cost = the CJI3 in the register')}</div>`;
  const warn = [];
  if (early) warn.push(`pulled from SAP before the cut date – run CJI3N again`);
  if (short) warn.push(`ends before the cut date – run CJI3N again with Posting date To = ${dLong(cut)}`);
  if (gaps.length) warn.push(`no postings in ${gaps.map(ymLbl).join(', ')}`);
  // owner 5.434: one short line – what it covers and, if anything, what to do
  h += `<div class="cvst${warn.length ? ' w' : ''}" title="To include cost posted before ${esc(dLong(V.first))}, run CJI3N with Posting date From left blank"><b>${warn.length ? '⚠' : '✓'} Covers ${dLong(V.first)} – ${dLong(V.last)}</b> · ${V.ms.length} month${V.ms.length > 1 ? 's' : ''}${
    warn.length ? ' · ' + warn.join(' · ') : ' · every month has postings' + (V.last >= cut ? ' · ends on the cut date' : '')
  }</div>`;
  // the chart: per month the cost (net) and the revenue, side by side; the lines under the month
  const net = (m) => C[m].amt,
    rev = (m) => (V.has ? -C[m].rev : 0),
    mx = Math.max(1, ...V.ms.map((m) => Math.max(Math.abs(net(m)), Math.abs(rev(m))))),
    W = Math.max(520, V.ms.length * 74),
    bw = hasRev ? 26 : 40,
    y0 = 170,
    sc = 140 / mx,
    M = (v) => (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v / 1e3) + 'k');
  const bars = V.ms
    .map((m, i) => {
      const x = 20 + i * 74,
        a = net(m) * sc,
        r = rev(m) * sc,
        cur = m === cutYm;
      return `<g><title>${ymLbl(m)} · cost ${fmt(net(m))}${hasRev ? ' · revenue ' + fmt(rev(m)) : ''} · ${fmt(C[m].n)} lines</title><rect x="${x}" y="${a >= 0 ? y0 - a : y0}" width="${bw}" height="${Math.max(1, Math.abs(a))}" rx="3" fill="${cur ? '#2F5597' : '#8FA8D6'}"/><text x="${x + bw / 2}" y="${(a >= 0 ? y0 - a : y0 - 2) - 5}" text-anchor="middle" class="cvv">${M(net(m))}</text>${
        hasRev && Math.abs(r) >= 0.5
          ? `<rect x="${x + bw + 3}" y="${r >= 0 ? y0 - r : y0}" width="${bw}" height="${Math.max(1, Math.abs(r))}" rx="3" fill="#7BB972"/><text x="${x + bw * 1.5 + 3}" y="${(r >= 0 ? y0 - r : y0) - 5}" text-anchor="middle" class="cvv g">${M(rev(m))}</text>`
          : ''
      }<text x="${x + (hasRev ? bw + 1 : bw / 2)}" y="${y0 + 16}" text-anchor="middle">${ymLbl(m)}${cur ? ' ▲' : ''}</text><text x="${x + (hasRev ? bw + 1 : bw / 2)}" y="${y0 + 31}" text-anchor="middle" class="cvn">${fmt(C[m].n)} lines</text></g>`;
    })
    .join('');
  const chart = `<div class="cvch"><div class="cvt"><b>Per month</b> <span class="help">${hasRev ? 'blue = cost (debit + credit) · green = revenue / client invoices (4xxxxxxx)' : 'cost per month'} · ▲ = the cut month</span></div><svg viewBox="0 0 ${W} 215" width="100%" role="img" aria-label="Cost per month"><line x1="10" y1="${y0}" x2="${W - 10}" y2="${y0}" stroke="#9CA3AF"/>${bars}</svg></div>`;
  const st = (m) =>
    m > cutYm
      ? ['a', 'after the cut']
      : m === V.ms[0] && C[m].first && C[m].first.slice(8) !== '01'
        ? ['a', 'starts ' + dShort(C[m].first)]
        : m === cutYm
          ? C[m].last >= cut
            ? ['g', 'full · cut month']
            : ['a', 'to ' + dShort(C[m].last) + ' · cut month']
          : ['g', 'full'];
  const rows = V.ms
    .map((m) => {
      const x = C[m],
        s = st(m);
      return `<tr${m === cutYm ? ' class="cm"' : ''}><td><b>${ymLbl(m)}</b></td><td class="n">${fmt(x.n)}</td>${
        V.has ? `<td class="n">${fmt(x.dr)}</td><td class="n neg">${fmt(x.cr)}</td>` : ''
      }<td class="n"><b>${fmt(x.amt)}</b></td>${hasRev ? `<td class="n rv">${Math.abs(x.rev) >= 0.5 ? fmt(x.rev) : '–'}</td><td class="n">${fmt(x.amt + x.rev)}</td>` : ''}${
        V.has
          ? `<td>${dShort(x.first)} – ${dShort(x.last)}</td><td class="n">${x.days}</td><td>${esc(dShort(x.ent.slice(0, 10)))}</td>`
          : ''
      }<td><span class="lus ${s[0]}">${s[1]}</span></td></tr>`;
    })
    .join('');
  const tbl = `<div class="rtt"><b>CJI3 by posting month</b><span>cost and revenue apart · gold = the cut month</span></div><div class="cvtb"><table class="s cvtab"><thead><tr><th>Month</th><th class="n">Lines</th>${V.has ? '<th class="n">Cost debit</th><th class="n">Cost credit</th>' : ''}<th class="n">Cost net</th>${hasRev ? '<th class="n">Revenue</th><th class="n" title="cost + revenue, as the CJI3 file adds up">File total</th>' : ''}${V.has ? '<th>Posted</th><th class="n" title="days with postings">Days</th><th title="the latest Created on in the month">Entered up to</th>' : ''}<th>Covered</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td>Total ✓</td><td class="n">${fmt(tot('n'))}</td>${V.has ? `<td class="n">${fmt(tot('dr'))}</td><td class="n neg">${fmt(tot('cr'))}</td>` : ''}<td class="n">${fmt(tot('amt'))}</td>${hasRev ? `<td class="n rv">${fmt(tot('rev'))}</td><td class="n">${fmt(tot('amt') + tot('rev'))}</td>` : ''}${V.has ? '<td colspan="3"></td>' : ''}<td></td></tr></tfoot></table>${
      V.has
        ? ''
        : '<div class="help">Update the register once (any SAP file) to see the cost debit / credit, the revenue and when CJI3 was pulled from SAP.</div>'
    }</div>`;
  h += `<div class="cvgrid">${tbl}${chart}</div>`;
  $('last').innerHTML = h;
}
// How it works (owner, 5.43): the start page picture, alive – each SAP report with what it covers, the tool, the month's job with
// where you are (green = done, orange = to do) and the reports. A click on a box goes there.
function renderGuide() {
  const D = META.dlog || { files: [], cov: {} },
    cutYm = String(ST.cut).slice(0, 7),
    V = cjCov(),
    ok = Math.abs(R.diff) < 0.01,
    rep = REPS.map((c) => {
      const fs = c.k === 'bud' ? [] : D.files.filter((f) => f.src === c.k || (c.k === 'mb52' && f.src === 'me2n')),
        has = c.k === 'bud' ? !!ST.bud : fs.length > 0,
        last =
          fs
            .map((f) => f.lastDate || ymEnd(f.last))
            .filter(Boolean)
            .sort()
            .pop() || '',
        old = has && c.k !== 'mb52' && c.k !== 'bud' && last && last.slice(0, 7) < cutYm;
      const s = !has
        ? c.req
          ? 'needed'
          : 'not uploaded'
        : c.k === 'cji3' && V.first
          ? dShort(V.first) + ' – ' + dShort(V.last)
          : c.k === 'mb52'
            ? 'stock list'
            : c.k === 'bud'
              ? 'read'
              : old
                ? 'older than the cut'
                : 'to ' + dShort(last);
      return { c, ok: has && !old, s };
    });
  const T = stepTasks('adj'),
    open = T.filter((x) => !x.ok && !x.info).length,
    left = leftStats().n,
    steps = [
      ['data', 'Data', ok && rep[0].ok ? 'files in · ties to CJI3 ✓' : 'upload CJI3 – the files below', ok && rep[0].ok],
      ['adj', 'Data adjustment', open ? open + ' open – what is not in CJI3 yet' : 'nothing open ✓', !open],
      ['cod', 'Coding', left ? left.toLocaleString('en-US') + ' items to code' : 'every item coded ✓', !left],
      ['act', 'Actual · Budget · Forecast', ST.bud ? 'review the month · ETC / EAC' : 'read the cost report in Budget', false],
    ];
  const box = (x, y, w, hh, on, attr) =>
    `<g class="gbx" ${attr} tabindex="0" role="button"><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="9" class="${on === true ? 'gd' : on === false ? 'gt' : 'gn'}"/>`;
  let s = `<svg viewBox="0 0 1180 470" width="100%" class="gsvg" role="img" aria-label="How the tool works"><defs><marker id="ga" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6b7280"/></marker></defs>
  <text class="gl" x="20" y="22">1 · RUN IN SAP AND UPLOAD</text><text class="gl" x="330" y="22">2 · THE TOOL READS</text><text class="gl" x="560" y="22">3 · YOUR MONTHLY JOB</text><text class="gl" x="930" y="22">4 · REPORTS</text>`;
  rep.forEach((r, i) => {
    const y = 36 + i * 68;
    s += `${box(20, y, 250, 58, r.ok, `data-ggo="sec:chk" aria-label="${esc(r.c.n)}: ${esc(r.s)}"`)}<text x="34" y="${y + 22}" class="gb">${esc(r.c.t || r.c.n)}${r.c.lay ? ' · ' + esc(r.c.lay) : ''}</text><text x="34" y="${y + 40}" class="gs">${esc(r.c.n.toLowerCase())}</text><text x="258" y="${y + 40}" text-anchor="end" class="${r.ok ? 'gok' : 'gto'}">${esc(r.s)}${r.ok ? ' ✓' : ''}</text></g><path d="M270 ${y + 29} C 300 ${y + 29} 300 230 328 230" fill="none" stroke="#9ca3af" marker-end="url(#ga)"/>`;
  });
  s += `${box(330, 150, 215, 160, null, 'data-ggo="sec:chk" aria-label="This tool"')}<text x="346" y="178" class="gb" font-size="15">This tool</text><text x="346" y="204" class="gs">• sorts every line into a bucket</text><text x="346" y="226" class="gs">• adds the SAP detail</text><text x="346" y="248" class="gs">• checks it ties to CJI3</text><text x="346" y="276" class="${ok ? 'gok' : 'gto'}">Difference ${ok ? '0.00 ✓' : fmt2(R.diff)}</text></g><path d="M545 230 L 556 230" stroke="#9ca3af" marker-end="url(#ga)"/>`;
  steps.forEach((x, i) => {
    const y = 60 + i * 92;
    s += `${box(560, y, 320, 70, x[3], `data-gmod="${x[0]}" aria-label="${esc(x[1])}: ${esc(x[2])}"`)}<circle cx="588" cy="${y + 35}" r="14" fill="${x[3] ? '#2E7D32' : '#E7B45A'}"/><text x="588" y="${y + 40}" text-anchor="middle" fill="#fff" font-weight="700">${x[3] ? '✓' : i + 1}</text><text x="614" y="${y + 30}" class="gb" font-size="15">${esc(x[1])}</text><text x="614" y="${y + 50}" class="${x[3] ? 'gok' : 'gto'}" font-weight="400">${esc(x[2])}</text></g>${i < 3 ? `<path d="M720 ${y + 70} L720 ${y + 90}" stroke="#9ca3af" marker-end="url(#ga)"/>` : ''}`;
  });
  s += `<path d="M880 375 C 905 375 905 230 928 230" fill="none" stroke="#9ca3af" marker-end="url(#ga)"/>${box(930, 150, 230, 160, null, `data-gx="1" aria-label="${SUI ? 'Download register' : 'Export to Excel'}"`)}<text x="946" y="178" class="gb" font-size="15">${SUI ? 'Download register' : 'Export to Excel'}</text><text x="946" y="204" class="gs">• the register with your codes</text><text x="946" y="226" class="gs">• cost report per PKG</text><text x="946" y="248" class="gs">• Client invoices</text></g>
  <path d="M1045 310 C 1045 450 145 460 145 448" fill="none" stroke="#2F5597" stroke-dasharray="5 4" marker-end="url(#ga)"/><text x="560" y="458" class="gs" fill="#2F5597">${(() => {
    const x = cjiNext();
    return x
      ? `next month: CJI3N FICO2 From ${x.from} To ${x.to} (next cut) · no hit limit · your codes are kept`
      : 'next month: run only the new SAP reports – your codes are kept';
  })()}</text></svg>`;
  $('last').innerHTML =
    `<div class="ghd"><b>How the tool works</b><span class="help">where you are this month – click a box to go there</span><span class="sp"></span><span class="help"><i class="gk gd"></i>done <i class="gk gt"></i>to do</span></div>${s}`;
}
$('last').addEventListener('click', (e) => {
  // How it works: a box goes to its page
  const gb = e.target.closest('[data-ggo], [data-gmod], [data-gx]');
  if (gb) {
    if (gb.dataset.ggo)
      document.querySelector(`#dtabs [data-mgo="${gb.dataset.ggo}"]`).click(); // a normal tab change, not a pop-up
    else if (gb.dataset.gmod) document.querySelector(`#mods [data-mod="${gb.dataset.gmod}"]`).click();
    else if (SUI) modGo('xport');
    else $('bExport').click();
    $('wrap').scrollTop = 0;
    return;
  }
  const a = e.target.closest('[data-lgo]');
  if (!a) return;
  const g = a.dataset.lgo;
  if (g === 'cod' || g === 'adj') return goSec(g);
  if (g === 'upload') return $('bAdd').click();
  if (g === 'dl') return luDownload(a.dataset.k);
  if (g === 'cov') return document.querySelector('#dtabs [data-mgo="dcov"]').click();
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
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('a[role="button"], g[role="button"]')) {
    e.preventDefault();
    e.target.click();
  }
});
// ⋯ More: the short state next to each choice
function renderMore() {
  const b0 = DBF.db ? dbBuilds()[0] : null;
  $('mhDlog').textContent = 'last: ' + dLong(b0 ? b0.built : META.built);
  $('mhDb').textContent = DBF.db ? DBF.name || 'open' : 'no data file';
}

// ⇩ Download on SAP files (owner 5.434): the SAP file as uploaded, every column, from the data file – the Data explorer export
async function luDownload(k) {
  if (!DBF.db) return toast('Download needs the data file – the SAP files are kept in it (⚙ Settings › Data file)');
  const t = dxList().find((x) => x.f && x.f.kind === k);
  if (!t) return toast('This file is not in the data file yet – it is kept from the next update on');
  const keep = { ...DXV, f: { ...DXV.f } };
  Object.assign(DXV, { t: t.k, q: '', f: {}, sort: null });
  try {
    dxPrep();
    await dxExport();
  } finally {
    Object.assign(DXV, keep);
  }
}
