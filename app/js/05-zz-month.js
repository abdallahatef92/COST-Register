// =====================================================================================  month preview (MUI): Month and Split
// Owner, 25 Dec 2026: 1 SAP files in · 2 five team files out · 3 coded files back · 4 report. Split: where the cost went.
// The numbers on screen come from the register's lines by the same rule as the team files (src/teamfiles.js).

// the menu of the preview: Month · Split · Mapping · Coding · Reports (the existing pages; nothing in the live Tool)
function monthMods() {
  if (!MUI) return;
  const by = Object.fromEntries(MODS.map((m) => [m.k, m]));
  by.act.n = 'Reports';
  by.act.g = [
    ...by.act.g,
    [
      'Behind the figures',
      [
        ['data', 'Data explorer', '▦', 'every table behind the register – filter and export'],
        ['chk', 'Checks', '✓', 'every check that the register ties to CJI3'],
        ['dlog', 'Data log', '☰', 'every file read, what it covers and how it is merged'],
      ],
    ],
  ];
  const page = (k, n, d) => ({ k, n, g: [[n, [[k === 'month' ? 'tmonth' : 'tsplit', n, '▤', d]]]] });
  MODS.length = 0;
  MODS.push(
    page('month', 'Month', 'SAP files in, five source files out, coded files back, the report'),
    page('split', 'Split', 'where the cost went, by file and by SAP cost element'),
    by.map,
    by.cod,
    by.act
  );
  const ico = (v) =>
    `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${v}</svg>`;
  MODI.month = ico('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>');
  MODI.split = ico('<path d="M12 3v6M12 9L6 15v4M12 9l6 6v4"/>');
  SECS.push(['month', 'Month', ['tmonth']], ['tsplit', 'Split', ['tsplit']]);
  PGNAME.tmonth = 'Month';
  PGNAME.tsplit = 'Split';
  document.body.classList.add('mui');
}

const TF_NOUN = { material: 'materials', subs: 'services', ga: 'items', orders: 'orders', assets: 'assets' };
// where a line goes when a SAP cost element is moved to a file
const TF_BUCKET = { material: 'Material', subs: 'Subcontractor', ga: 'G&A', orders: 'Equipment / fuel', assets: 'Asset depreciation' };
const MC_KINDS = [
  ['cji3', 'CJI3'],
  ['mb52', 'MB52'],
  ['zscprg01', 'ZSCPRG01'],
  ['zscsrv1', 'ZSCSRV1'],
  ['zscd04', 'ZSCD04'],
  ['zintc1', 'ZINTC1'],
];
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MCS = { busy: '', msg: [], all: false, open: '', view: '', book: null, key: '', shut: new Set() };
const tfState = () => ST.tfiles || (ST.tfiles = { sent: {}, back: {}, names: { pkg: {}, ce: {} } });
const money = (v) => Math.round(v || 0).toLocaleString('en-US');
// a line counted in the team files: settled and up to the cut date (the same rule as src/teamfiles.js)
const mcCounted = (i) => R.inc[i] && R.per[i] !== NP - 1;
// Adjust on screen, for the files: added lines (not in CJI3 yet), lines taken out, amounts changed (your rate, VAT)
function mcAdj() {
  const add = [],
    out = [],
    set = [];
  for (let i = 0; i < N; i++) {
    if (!R.inc[i]) L.uns[i] ? null : out.push(L.id[i]);
    else {
      if (L.uns[i]) add.push(L.id[i]);
      if (Math.abs(R.amt[i] - L.amt[i]) > 0.004) set.push([L.id[i], R.amt[i]]);
    }
  }
  return { add, out, set };
}
function mcAdjCard() {
  const add = (R.unsIn || 0) + (R.ownIn || 0) + (R.vatIn || 0),
    out = (R.excl || 0) + (R.depExc || 0),
    rest = [
      ['client deductions (with the revenue)', R.cdOut || 0],
      ['after the cut date', R.pend || 0],
    ].filter(([, v]) => Math.abs(v) >= 0.5),
    html = stpAdj(true);
  return `<section class="mxc">
    <div class="mxh"><span class="mxn">2</span><h2>Add or take out before sending</h2></div>
    ${html || '<p class="mxnote">Nothing to add or take out in these files.</p>'}
    <div class="mxfoot">CJI3 <b>${money(META.cost)}</b> · added <b>${add ? '+' + money(add) : '0'}</b> · taken out <b>${out ? '−' + money(out) : '0'}</b>${rest.map(([n, v]) => ` · ${n} <b>−${money(v)}</b>`).join('')} · = <b>${money(R.toDate)}</b></div>
  </section>`;
}
const mcFileOf = () => new Map(Engine.FILES.flatMap((f) => f.buckets.map((b) => [b, f])));

function mcTotals() {
  const t = Engine.FILES.map((f) => ({ ...f, td: 0, n: 0, items: 0, toCode: 0 }));
  const by = new Map(t.flatMap((x) => x.buckets.map((b) => [b, x])));
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i)) continue;
    const x = by.get(BK[L.b[i]].id);
    if (!x) continue;
    x.td += R.amt[i];
    x.n++;
  }
  BK.forEach((b) => {
    const x = by.get(b.id);
    if (!x) return;
    b.items.forEach((it) => {
      x.items++;
      if (!(it.pkg && it.mnl && it.ce)) x.toCode++;
    });
  });
  return t;
}
const mcDiff = () => (Math.abs(R.diff) < 0.01 ? '<b class="mxok">0 ✓</b>' : `<b class="mxbad">${fmt2(R.diff)}</b>`);

// ---------------------------------------------------------------- Month
function mcMonth() {
  const T = mcTotals(),
    tf = tfState(),
    total = T.reduce((s, x) => s + x.td, 0),
    have = new Set(((META.dlog || {}).files || []).map((f) => f.src));
  const chips =
    MC_KINDS.map(([k, n]) => (have.has(k) ? `<span class="mxchip on">✓ ${n}</span>` : `<span class="mxchip">${n} not added</span>`)).join(
      ''
    ) +
    (META.fromReport ? '<span class="mxchip on">✓ last month’s report</span>' : '') +
    (META.teamIn
      ? `<span class="mxchip on">✓ last month’s ${META.teamIn} file${META.teamIn > 1 ? 's' : ''}</span>`
      : META.fromReport
        ? ''
        : have.has('prev')
          ? '<span class="mxchip on">✓ last month’s codes</span>'
          : '<span class="mxchip">last month’s report not added</span>');
  const send = T.map(
    (x) =>
      `<tr><td>${esc(x.name)} file</td><td class="n">${money(x.td)}</td><td class="act">${x.items ? `<button class="mxb" data-mc="dl" data-f="${x.id}">Download</button>` : '<span class="mxmut">nothing to code</span>'}</td></tr>`
  ).join('');
  // the Cost Report is the summary file of the month: listed with the others so that it is not missed
  const sum = `<tr><td><b>Summary file</b> <span class="mxmut">Cost Report</span></td><td class="n">${money(total)}</td><td class="act"><button class="mxb" data-mc="report"${MCS.busy ? ' disabled' : ''}>Download</button></td></tr>`;
  const back = T.filter((x) => x.items)
    .map((x) => {
      const b = tf.back[x.id],
        got = !!b && b.cut === ST.cut;
      const st = !got
        ? `<span class="mxmut">waiting${x.toCode ? ` · ${money(x.toCode)} to code` : ''}</span>`
        : x.toCode
          ? `<span class="mxwarn">${money(x.toCode)} ${TF_NOUN[x.id]} with no code</span>`
          : '<span class="mxok">✓ all coded</span>';
      return `<tr><td>${esc(x.name)}</td><td>${st}</td><td class="act">${got && x.toCode ? `<button class="mxb" data-mc="dl" data-f="${x.id}">Download again</button>` : ''}</td></tr>`;
    })
    .join('');
  const views = ['Summary', 'PKG Summary', 'Indirect', 'Expenses', 'GL', 'WBS', 'Data']
    .map((l) => `<button class="mxt${mcOn(l) ? ' on' : ''}" data-mc="view" data-v="${l}" aria-expanded="${mcOn(l)}">${l}</button>`)
    .join('');
  const dis = MCS.busy ? ' disabled' : '';
  const year = +String(ST.cut).slice(2, 4),
    older = PER.some((p) => /^[A-Z][a-z]{2}-\d\d$/.test(p) && +p.slice(4) < year);
  const roll = `<label class="mxroll"><input type="checkbox" data-mc="roll"${ST.roll && older ? ' checked' : ''}${older && !MCS.busy ? '' : ' disabled'}>
    <span><b>Roll earlier years into one “Previous years” block</b><small>${older ? 'Smaller files: the report and the source files.' : `Smaller files. Nothing before 20${year} in this data yet.`}</small></span></label>`;
  return `<div class="mx">
  <section class="mxc">
    <div class="mxh"><span class="mxn">1</span><h2>Add the SAP files</h2><button class="mxb r" data-mc="add"${dis}>Add files</button></div>
    <div class="mxchips">${chips}</div>
    <div class="mxfoot">Cost to date <b>${money(total)}</b> · difference to CJI3: ${mcDiff()}</div>
  </section>
  ${mcAdjCard()}
  <section class="mxc">
    <div class="mxh"><span class="mxn">3</span><h2>Excel files</h2><span class="mxmut r">to date</span></div>
    <table class="mxtb"><tbody>${send}${sum}</tbody></table>
    ${roll}
    <div class="mxact"><button class="mxb pri" data-mc="dlall"${dis}>Download all (ZIP)</button></div>
  </section>
  <section class="mxc">
    <div class="mxh"><span class="mxn">4</span><h2>Add the coded files back</h2></div>
    <table class="mxtb"><tbody>${back}</tbody></table>
    <label class="mxdrop" data-mc="drop">Drop the coded Excel files here, or tap to choose them<input type="file" id="mxin" accept=".xlsx" multiple hidden></label>
    ${MCS.msg.map(([k, t]) => `<p class="mxmsg ${k}">${esc(t)}</p>`).join('')}
  </section>
  <section class="mxc">
    <div class="mxh"><span class="mxn">5</span><h2>Report</h2><button class="mxb pri r" data-mc="report"${dis}>Download report</button></div>
    <div class="mxts">${views}</div>
    ${MCS.view === 'Indirect' ? mcIndirect() : mcSheet()}
    <p class="mxnote">Open a report at any time: what has no code shows as “Not coded”.</p>
    <p class="mxnote"><b>Keep the report file.</b> Next month add it with the new CJI3 only – it holds the history and the codes.</p>
  </section>
  <p class="mxfootnote">Your month is kept on this computer: close it while the source files are being coded.</p>
</div>`;
}

const mcOn = (name) => MCS.view === name;
// what the views are made from: when any of it changes, the report is made again
const mcKey = () => {
  const s = snapshot();
  return JSON.stringify([
    ST.cut,
    s.rules,
    s.codes,
    s.lines,
    s.psg,
    s.pk,
    s.tfiles && s.tfiles.back,
    s.uns,
    s.unsc,
    s.depx,
    s.own,
    s.vat,
    s.roll,
  ]);
};
async function mcView(name) {
  MCS.view = MCS.view === name ? '' : name;
  MCS.shut = new Set();
  if (!MCS.view || MCS.view === 'Indirect' || (MCS.book && MCS.key === mcKey())) return mcDraw();
  const files = await mcFiles();
  if (!files) {
    MCS.view = '';
    return mcDraw();
  }
  await mcBusy('Opening the report', async () => {
    await progress('Opening the report', 'Putting the report together', 0.3);
    MCS.book = mcMake(files);
    MCS.key = mcKey();
  });
}
// the report workbook with the codes on screen and what the teams sent back
function mcMake(files, slim) {
  const reads = Object.entries(tfState().back)
    .filter(([, b]) => b.cut === ST.cut)
    .map(([id, b]) => ({ id, project: META.project, cut: b.cut, lines: b.lines || {}, items: new Set(b.items || []) }));
  return Engine.report(ExcelJS, files, snapshot(), ST.cut, reads, mcAdj(), slim);
}
// one sheet of the report on screen: the same cells and figures as the Excel file; a row opens what is under it
const MC_ROWS = 300;
function mcCell(c) {
  let v = c.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) v = v.result;
  // a formula with no cached figure is a zero
  if (v === null || v === undefined) return c.formula && c.numFmt ? { t: '–', num: true } : { t: '', num: false };
  if (v instanceof Date) return { t: dLong(v.toISOString().slice(0, 10)), num: false };
  if (typeof v !== 'number') return { t: String(v), num: false };
  const fm = c.numFmt || '';
  if (fm.includes('%')) return { t: v ? (v * 100).toFixed(1) + '%' : '–', num: true };
  if (fm.includes('✔')) return { t: Math.abs(v) < 0.005 ? '✔ 0' : fmt2(v), num: true };
  if (fm.includes('0.00')) return { t: v ? fmt2(v) : '', num: true };
  return { t: fm && Math.abs(v) < 0.5 ? '–' : money(v), num: true };
}
function mcSheet() {
  if (!MCS.view || !MCS.book || MCS.busy) return '';
  const ws = MCS.book.wb.getWorksheet(MCS.view);
  if (!ws) return '';
  const cols = [];
  for (let c = 1; c <= ws.columnCount; c++) if (!ws.getColumn(c).hidden) cols.push(c);
  const rows = [];
  ws.eachRow({ includeEmpty: true }, (row, k) => k > 2 && rows.push(row));
  let h = '',
    shown = 0,
    cut = false,
    hideFrom = 9; // rows deeper than this level are under a closed row
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i],
      level = row.outlineLevel || 0;
    if (level >= hideFrom) continue;
    hideFrom = 9;
    const last = i === rows.length - 1 || /^Total$/.test(String(row.getCell(1).value));
    if (MCS.view === 'Data' && shown > MC_ROWS && !last) {
      cut = true;
      continue;
    }
    const kids = rows[i + 1] && (rows[i + 1].outlineLevel || 0) > level,
      // closed at first: everything under level 1 (so Indirect shows head then cost element)
      open = kids && level < 1 !== MCS.shut.has(row.number);
    if (kids && !open) hideFrom = level + 1;
    const cells = cols.map((c) => row.getCell(c)),
      first = cells[0],
      argb = first.fill && first.fill.fgColor ? first.fill.fgColor.argb.slice(2) : '',
      isHead = first.font && first.font.color && first.font.color.argb === 'FFFFFFFF',
      texts = cells.map(mcCell),
      // a heading sits over its figures
      under = isHead && rows[i + 1] ? cols.map((c) => mcCell(rows[i + 1].getCell(c)).num) : [];
    if (texts.every((x) => !x.t)) {
      h += `<tr class="gap"><td colspan="${cols.length}"></td></tr>`;
      continue;
    }
    shown++;
    // a line of words alone (a section name, a note) runs across the table
    if (!argb && texts.slice(1).every((x) => !x.t)) {
      h += `<tr class="say${first.font && first.font.size > 10 ? ' b' : ''}"><td colspan="${cols.length}">${esc(texts[0].t)}</td></tr>`;
      continue;
    }
    const cls = [isHead ? 'hd' : argb === 'BDD7EE' ? 'l0' : argb === 'DDEBF7' ? 'l1' : '', first.font && first.font.bold ? 'b' : '']
      .filter(Boolean)
      .join(' ');
    h += `<tr${cls ? ` class="${cls}"` : ''}>${texts
      .map((x, j) => {
        const tag = isHead ? 'th' : 'td';
        if (j) return `<${tag}${x.num || under[j] ? ' class="n"' : ''}>${esc(x.t)}</${tag}>`;
        const pad = (x.t.match(/^ */)[0].length / 3) * 14,
          t = esc(x.t.trim());
        return `<${tag}${pad ? ` style="padding-left:${pad + 6}px"` : ''}>${
          kids ? `<button class="mxlk" data-mc="fold" data-r="${row.number}" aria-expanded="${open}">${open ? '▾' : '▸'} ${t}</button>` : t
        }</${tag}>`;
      })
      .join('')}</tr>`;
  }
  return `<div class="mxscroll"><table class="mxtb mxsheet"><tbody>${h}</tbody></table></div>${cut ? `<p class="mxnote">The first ${MC_ROWS} lines and the total – every line is in the downloaded report.</p>` : ''}`;
}

// Indirect: cost element × month (the last three months, and before them), by the code of each line
function mcIndirect() {
  const rep = R.rep,
    from = Math.max(1, rep - 2),
    cols = [];
  for (let m = from; m <= rep; m++) cols.push(m);
  const rows = new Map();
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i)) continue;
    const it = BK[L.b[i]].items[L.it[i]],
      o = OVR[L.id[i]] || {},
      pkg = o.pkg !== undefined ? o.pkg : it.pkg;
    if (!isIndPkg(pkg || '')) continue;
    const ce = (o.ce !== undefined ? o.ce : it.ce) || '–';
    const x = rows.get(ce) || rows.set(ce, { before: 0, m: cols.map(() => 0), td: 0 }).get(ce);
    const m = R.per[i];
    if (m < from) x.before += R.amt[i];
    else x.m[m - from] += R.amt[i];
    x.td += R.amt[i];
  }
  const zero = () => ({ before: 0, m: cols.map(() => 0), td: 0 }),
    plus = (t, x) => {
      t.before += x.before;
      x.m.forEach((v, j) => (t.m[j] += v));
      t.td += x.td;
    };
  // each cost element under its head, in the head's own order (the heads of the PKG summary)
  const left = new Map(rows),
    tot = zero(),
    heads = [];
  for (const g of psCfg().indirect) {
    const items = g.c.filter((c) => left.has(c)).map((c) => [c, left.get(c)]);
    g.c.forEach((c) => left.delete(c));
    if (items.length) heads.push({ n: g.n, items });
  }
  if (left.size) heads.push({ n: 'Not in a group', items: [...left] });
  const tr = (name, x, cls) =>
    `<tr${cls ? ` class="${cls}"` : ''}><td>${name}</td><td class="n">${money(x.before)}</td>${x.m.map((v) => `<td class="n">${money(v)}</td>`).join('')}<td class="n"><b>${money(x.td)}</b></td></tr>`;
  const body = heads
    .map((h) => {
      const sumH = zero();
      h.items.forEach(([, x]) => plus(sumH, x));
      plus(tot, sumH);
      return (
        tr(esc(h.n), sumH, 'hd') +
        h.items.map(([ce, x]) => tr(`<b>${esc(ce)}</b><small>${esc(ceLabel(IND_PKG, ce) || PS_NAMES[ce] || '')}</small>`, x, 'it')).join('')
      );
    })
    .join('');
  return `<div class="mxscroll"><table class="mxtb mxind"><thead><tr><th>Head › cost element</th><th class="n">Before</th>${cols.map((m) => `<th class="n">${esc(PER[m])}</th>`).join('')}<th class="n">To date</th></tr></thead><tbody>${body}${tr('Total indirect', tot, 'tot')}</tbody></table></div>`;
}

// ---------------------------------------------------------------- Split
function mcGls() {
  const by = mcFileOf(),
    g = new Map();
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i)) continue;
    const f = by.get(BK[L.b[i]].id);
    if (!f) continue;
    const gl = S[L.ce[i]] || '';
    let x = g.get(gl);
    if (!x) g.set(gl, (x = { gl, name: '', td: 0, n: 0, files: new Map(), lines: [] }));
    x.name = x.name || S[L.cen[i]] || '';
    x.td += R.amt[i];
    x.n++;
    x.files.set(f.id, (x.files.get(f.id) || 0) + R.amt[i]);
    x.lines.push(i);
  }
  for (const x of g.values()) x.main = [...x.files].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0][0];
  return g;
}
function mcSplit() {
  const T = mcTotals(),
    gls = [...mcGls().values()].sort((a, b) => Math.abs(b.td) - Math.abs(a.td)),
    name = new Map(Engine.FILES.map((f) => [f.id, f.name])),
    shown = MCS.all ? gls : gls.slice(0, 10);
  const files = T.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${money(x.n)}</td><td class="n">${money(x.td)}</td></tr>`).join('');
  const rows = shown
    .map((x) => {
      const opts = Engine.FILES.map((f) => `<option value="${f.id}"${f.id === x.main ? ' selected' : ''}>${esc(f.name)}</option>`).join(''),
        also = [...x.files].filter(([id]) => id !== x.main).map(([id, v]) => `${name.get(id)} ${money(v)}`),
        open = MCS.open === x.gl;
      return `<tr><td><button class="mxlk" data-mc="open" data-gl="${esc(x.gl)}" aria-expanded="${open}">${esc(x.name || x.gl || '(no cost element)')}</button><small>${esc(x.gl)}${also.length ? ` · also ${esc(also.join(', '))}` : ''}</small></td><td><select data-mcgl="${esc(x.gl)}" aria-label="Goes to, ${esc(x.name || x.gl)}"${MCS.busy || !x.gl ? ' disabled' : ''}>${opts}</select></td><td class="n">${money(x.td)}</td></tr>${open ? `<tr class="sub"><td colspan="3">${mcLines(x)}</td></tr>` : ''}`;
    })
    .join('');
  return `<div class="mx">
  <section class="mxc">
    <h2>Where the cost went</h2>
    <table class="mxtb"><thead><tr><th>File</th><th class="n">Lines</th><th class="n">To date</th></tr></thead><tbody>${files}
    <tr class="tot"><td>Total · difference to CJI3: ${mcDiff()}</td><td class="n">${money(T.reduce((s, x) => s + x.n, 0))}</td><td class="n">${money(T.reduce((s, x) => s + x.td, 0))}</td></tr></tbody></table>
  </section>
  <section class="mxc">
    <h2>By SAP cost element</h2>
    <table class="mxtb mxgl"><thead><tr><th>Cost element</th><th>Goes to</th><th class="n">To date</th></tr></thead><tbody>${rows}</tbody></table>
    ${gls.length > 10 ? `<button class="mxlk" data-mc="all">${MCS.all ? 'Show the biggest 10' : `Show all ${gls.length} (${gls.length - 10} more)`}</button>` : ''}
    <p class="mxnote">Change “Goes to” and every line of that cost element moves; the rule is kept for next month. Tap a name to see its lines.</p>
  </section>
</div>`;
}
function mcLines(x) {
  const ls = x.lines.slice().sort((a, b) => Math.abs(L.amt[b]) - Math.abs(L.amt[a]));
  return `<table class="mxtb mxsub"><tbody>${ls
    .slice(0, 50)
    .map(
      (i) =>
        `<tr><td>${esc(S[L.desc[i]] || S[L.name[i]] || '')}<small>${esc([PER[R.per[i]], S[L.wbs[i]], S[L.doc[i]]].filter(Boolean).join(' · '))}</small></td><td class="n">${money(L.amt[i])}</td></tr>`
    )
    .join(
      ''
    )}</tbody></table>${ls.length > 50 ? `<p class="mxnote">The biggest 50 of ${money(ls.length)} lines – all of them are in Reports › Data.</p>` : ''}`;
}

function renderMonthPage() {
  if (!MUI) return;
  // the codes changed since the view was made: close it rather than show old figures
  if (MCS.view && MCS.view !== 'Indirect' && MCS.book && !MCS.busy && MCS.key !== mcKey()) MCS.view = '';
  $('last').innerHTML = ST.tab === 'tsplit' ? mcSplit() : mcMonth();
}
const mcDraw = () => {
  if (ST.tab === 'tmonth' || ST.tab === 'tsplit') renderMonthPage();
};

// ---------------------------------------------------------------- files out
// the SAP files of this register: from the data file, or kept in this browser at the last build
async function mcFiles() {
  let list = [];
  if (DBF.db)
    list = dbBuildFiles(DBF.cur || latestId())
      .filter((f) => f.role !== 'replaced')
      .map((f) => ({ kind: f.kind, name: f.name, data: dbFileData(f.fid) }));
  else
    try {
      list = (await idbGet('lastFiles')) || [];
    } catch (e) {
      list = [];
    }
  const files = {};
  for (const f of list)
    if (['cji3', 'zscprg01', 'zscsrv1', 'zscd04', 'zintc1', 'mb52', 'me2n'].includes(f.kind))
      (files[f.kind] || (files[f.kind] = [])).push({ name: f.name, data: f.data });
  if (!files.cji3) {
    toast('The SAP files of this register are not on this computer – add them in step 1');
    return null;
  }
  return files;
}
async function mcBusy(text, job) {
  MCS.busy = text;
  mcDraw();
  await progress(text, '', 0.04);
  // out of memory can happen inside the Excel library, where no one is waiting: the job then never ends – catch it here
  let watch;
  const lost = new Promise((_, no) => {
    watch = (e) => {
      const m = String((e.reason && (e.reason.message || e.reason)) || e.message || '');
      if (/out of memory|allocation (size overflow|failed)|invalid (string|array) length/i.test(m)) no(new Error(m));
    };
    addEventListener('unhandledrejection', watch);
    addEventListener('error', watch);
  });
  try {
    await Promise.race([job(), lost]);
  } catch (e) {
    console.error(e);
    const m = String(e.message || e);
    if (/memory|allocation|invalid (string|array) length/i.test(m))
      alert(
        'The browser ran out of memory, so the file was not made.\n\nClose other tabs and programs (Excel too), use Chrome or Edge, reload this page, add the files again and download one file at a time.'
      );
    else toast('Could not make the file: ' + m);
  }
  removeEventListener('unhandledrejection', watch);
  removeEventListener('error', watch);
  MCS.busy = '';
  progressEnd();
  mcDraw();
}
const mcSave = async (wb, name) => dl(new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_MIME }), name);
async function mcDownload(ids) {
  const files = await mcFiles();
  if (!files) return;
  const many = ids.length > 1,
    title = many ? 'Making all the files' : 'Making the file';
  await mcBusy(title, async () => {
    await progress(title, 'Reading the CJI3 and splitting it', 0.05);
    const books = Engine.teamBooks(ExcelJS, files, snapshot(), ST.cut, ids, mcAdj()),
      made = [];
    if (!MCS.view) MCS.book = null; // the report kept for the screen is rebuilt when a sheet is opened
    // one file at a time: made, written, let go – then the next; the Cost Report (the Summary) goes last
    const total = books.length + (many ? 1 : 0);
    for (const [i, b] of books.entries()) {
      const at = (x) => 0.12 + (0.83 * (i + x)) / total,
        which = many ? `File ${i + 1} of ${total}: ${b.fileName}` : b.fileName;
      await progress(title, `${which} – filling the sheets`, at(0));
      const wb = b.wb;
      await progress(title, `${which} – writing the Excel file`, at(0.5));
      made.push({ name: b.fileName, data: new Uint8Array(await wb.xlsx.writeBuffer()) });
      b.free();
    }
    if (many) {
      const at = (x) => 0.12 + (0.83 * (books.length + x)) / total,
        which = `File ${total} of ${total}: the Cost Report with the Summary`;
      await progress(title, `${which} – filling the sheets`, at(0));
      const r = mcMake(files, true);
      await progress(title, `${which} – writing the Excel file`, at(0.5));
      made.push({ name: mcSumName(r), data: new Uint8Array(await r.wb.xlsx.writeBuffer()) });
      const month = (made[0].name.match(/ (\S+)\.xlsx$/) || [])[1] || ST.cut;
      await progress(title, 'Packing them into one ZIP', 0.96);
      dl(new Blob(Engine.zip(made), { type: 'application/zip' }), `${META.project} Source files ${month}.zip`);
    } else dl(new Blob([made[0].data], { type: XLSX_MIME }), made[0].name);
    await progress(title, 'Done – look in your Downloads folder', 1);
    await pause(900);
    tfSent(ids);
  });
}
const mcSumName = (r) => r.fileName.replace(' Cost Report ', ' Summary - Cost Report ');
async function mcReport() {
  const files = await mcFiles();
  if (!files) return;
  const title = 'Making the report';
  await mcBusy(title, async () => {
    // a sheet open on screen already holds the report; otherwise it is made for the file only, and not kept
    if (!MCS.view) MCS.book = null;
    const kept = MCS.book && MCS.key === mcKey() ? MCS.book : null;
    await progress(title, 'Filling the sheets', 0.15);
    const r = kept || mcMake(files, true);
    await progress(title, 'Writing the Excel file', 0.6);
    await mcSave(r.wb, mcSumName(r));
    await progress(title, 'Done – look in your Downloads folder', 1);
    await pause(900);
  });
}
// what each file was made with – to tell, when it comes back, what the team changed
function tfSent(ids) {
  const tf = tfState(),
    at = new Date().toISOString();
  for (const id of ids) {
    const f = Engine.FILES.find((x) => x.id === id),
      items = {},
      lines = {};
    BK.forEach((b) => {
      if (f.buckets.includes(b.id))
        b.items.forEach((it) => (items[b.id + '¦' + it.k] = [it.pkg || '', it.mnl || '', it.ce || '', it.div || '']));
    });
    for (let i = 0; i < N; i++) if (OVR[L.id[i]] && f.buckets.includes(BK[L.b[i]].id)) lines[L.id[i]] = { ...OVR[L.id[i]] };
    tf.sent[id] = { at, cut: ST.cut, items, lines };
  }
  persist();
  asAsk();
}

// ---------------------------------------------------------------- coded files back
// a three-way merge: what the team changed (against what its file was made with) comes in; what you typed on screen since stays
async function tfRead(list) {
  const tf = tfState(),
    msg = [],
    reads = [];
  for (const [i, f] of list.entries()) {
    await progress('Reading the coded files', `File ${i + 1} of ${list.length}: ${f.name}`, i / list.length);
    let r;
    try {
      r = Engine.readTeam(f);
    } catch (e) {
      msg.push(['bad', `${f.name}: ${e.message}`]);
      continue;
    }
    if (r.old)
      reads.push(Object.assign(r, { name: f.name })); // a file of the older tools: from any month
    else if (r.project !== META.project) msg.push(['bad', `${f.name} is of project ${r.project}, not ${META.project} – not read`]);
    else if (r.cut !== ST.cut) msg.push(['bad', `${f.name} is for cut date ${dLong(r.cut)}, not ${dLong(ST.cut)} – not read`]);
    else reads.push(Object.assign(r, { name: f.name }));
  }
  MCS.msg = msg;
  if (!reads.length) return mcDraw();
  const map = reads.map((r) => r.map).filter(Boolean)[0];
  if (map) mrIndSet(map, 'Source files: GL mapping');
  for (const r of reads)
    for (const kind of ['pkg', 'ce'])
      for (const [c, n] of Object.entries(r.names[kind])) {
        tf.names[kind][c] = n;
        if (kind === 'pkg' && !pkgLabel(c)) psPk()[c] = { ...(psPk()[c] || {}), n };
      }
  const ch = [];
  let kept = 0;
  const bkI = new Map(BK.map((b, i) => [b.id, i])),
    lineI = new Map(L.id.map((id, i) => [String(id), [i]]));
  if (reads.some((r) => r.old && r.id === 'material'))
    L.id.forEach((id, i) => {
      if (!S[L.ref[i]]) return;
      const k = `~${S[L.ref[i]]}|${BK[L.b[i]].items[L.it[i]].k}|${L.amt[i].toFixed(2)}`;
      (lineI.get(k) || lineI.set(k, []).get(k)).push(i);
    });
  let lost = 0;
  for (const r of reads) {
    const sent = !r.old && tf.sent[r.id] && tf.sent[r.id].cut === r.cut ? tf.sent[r.id] : null;
    for (const [bucket, m] of Object.entries(r.codes)) {
      const bi = bkI.get(bucket);
      if (bi === undefined) continue;
      const byKey = new Map(BK[bi].items.map((it, ii) => [it.k, ii]));
      for (const [k, c] of Object.entries(m)) {
        const ii = byKey.get(k);
        if (ii === undefined) {
          if (r.old) lost++;
          continue;
        }
        const it = BK[bi].items[ii],
          base = sent && sent.items[bucket + '¦' + k];
        ['pkg', 'mnl', 'ce', 'div'].forEach((f, j) => {
          if (!c[f] || (f === 'div' && !isSub(bi))) return;
          const v = canon(f, c[f]),
            now = it[f] || '';
          if (v === now || (base && v === base[j])) return; // the team did not change it
          if ((base ? now !== base[j] : now) && ST.cby[bucket + '|' + k]) return kept++; // typed on screen wins
          ch.push({ t: 'item', bi, ii, f, v });
        });
      }
    }
    for (const [id, c] of Object.entries(r.lines))
      for (const i of lineI.get(String(id)) || [])
        for (const f of ['pkg', 'mnl', 'ce']) {
          if (!c[f]) continue;
          const v = canon(f, c[f]),
            now = (OVR[L.id[i]] || {})[f],
            base = sent ? (sent.lines[id] || {})[f] : undefined;
          if (v === now || (base !== undefined && v === base)) continue;
          if (sent && now !== base && now !== undefined) kept++;
          else ch.push({ t: 'line', i, f, v });
        }
    // a line the team took back (it follows its item again): drop what the file had set before
    for (const [id, c] of Object.entries((!r.old && tf.back[r.id] && tf.back[r.id].lines) || {})) {
      if (r.lines[id]) continue;
      for (const i of lineI.get(String(id)) || [])
        for (const [f, v] of Object.entries(c)) if ((OVR[L.id[i]] || {})[f] === canon(f, v)) ch.push({ t: 'line', i, f, v: undefined });
    }
  }
  const at = new Date().toISOString(),
    names = reads.map((r) => Engine.FILES.find((x) => x.id === r.id).name);
  // a file of the older tools only brings codes – it is not this month's file coming back
  for (const r of reads.filter((x) => !x.old)) tf.back[r.id] = { at, cut: r.cut, name: r.name, lines: r.lines, items: [...r.items] };
  msg.push([
    'ok',
    `Read ${names.join(', ')}: ${money(ch.length)} code${ch.length === 1 ? '' : 's'} came in${kept ? ` · kept ${money(kept)} code${kept === 1 ? '' : 's'} you typed on screen` : ''}${lost ? ` · ${money(lost)} coded item${lost === 1 ? '' : 's'} of the old file not in this data` : ''}`,
  ]);
  if (ch.length) change(ch, 'Source files read: ' + names.join(', '));
  persist();
  asAsk();
  render();
}
// coded team files among dropped files are read here; the rest go on to the update
// ⚙ Settings in the month preview: no data file – the history travels in the Cost Report
if (MUI) {
  document.body.classList.add('mui');
  const say = (id, title, small) => {
    const b = $(id);
    if (!b) return;
    b.title = small;
    b.querySelector('b').textContent = title;
    b.querySelector('small').textContent = small;
  };
  say('bAdd', '⇪ Add SAP files…', 'a new month: the last Cost Report, the new CJI3 and the SAP reports');
  say('bNew', 'New project register…', 'another project');
}

globalThis.__tfTake = MUI
  ? async (list) => {
      const team = [],
        rest = [];
      for (const f of list) {
        const d = /\.xlsx$/i.test(f.name) ? new Uint8Array(await f.arrayBuffer()) : null;
        if (d && Engine.sniff({ name: f.name, data: d }) === 'team') team.push({ name: f.name, data: d });
        else rest.push(f);
      }
      if (team.length) {
        ST.tab = 'tmonth';
        render();
        await mcBusy('Reading the coded files', () => tfRead(team));
      }
      return rest;
    }
  : null;

// a SAP cost element to another file: a rule of yours (like Mapping › GL list), then the register is rebuilt
async function mcMove(gl, id) {
  const x = mcGls().get(gl),
    f = Engine.FILES.find((y) => y.id === id);
  if (!x || x.main === id) return;
  const nm = x.name || gl;
  if (
    !confirm(
      `Send every line of ${nm} (${gl}) to the ${f.name} file?\n\n${money(x.td)} moves. The register is rebuilt (about half a minute).`
    )
  )
    return mcDraw();
  const bucket =
    id === 'orders' && /rent|hous|accom/i.test(nm)
      ? 'House rent'
      : id === 'orders' && /fleet|trans/i.test(nm)
        ? 'Fleet / transportation'
        : TF_BUCKET[id];
  ST.rules = [
    { ce: gl, cen: '', type: '', wbs: '', bucket, sub: '' },
    ...ST.rules.filter((r) => !(r.ce === gl && !r.cen && !r.type && !r.wbs)),
  ];
  persist();
  if (DBF.db) return updRebuild();
  const files = await mcFiles();
  if (!files) return mcDraw();
  await mcBusy('Rebuilding the register', async () => {
    await progress('Rebuilding the register', 'Splitting the CJI3 again – the page reloads after it', 0.3);
    files.prev = { name: 'codes.json', data: new TextEncoder().encode(JSON.stringify(snapshot())) };
    const data = Engine.build(files, {});
    await idbSet('lastBuild', data);
    location.reload();
  });
}

document.addEventListener('click', (e) => {
  if (!MUI) return;
  const b = e.target.closest('#last [data-mc]');
  if (!b || b.dataset.mc === 'drop') return;
  e.stopPropagation();
  const a = b.dataset.mc;
  if (a === 'roll') {
    ST.roll = b.checked;
    MCS.book = null;
    MCS.view = '';
    persist();
    mcDraw();
  } else if (a === 'dl') mcDownload([b.dataset.f]);
  else if (a === 'dlall') mcDownload(Engine.FILES.map((f) => f.id));
  else if (a === 'report') mcReport();
  else if (a === 'add') {
    const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.xlsx,.xlsm,.json,.db' });
    i.onchange = () => updStart(i.files);
    i.click();
  } else if (a === 'view') mcView(b.dataset.v);
  else if (a === 'fold') {
    const r = +b.dataset.r;
    if (MCS.shut.has(r)) MCS.shut.delete(r);
    else MCS.shut.add(r);
    mcDraw();
  } else if (a === 'all') {
    MCS.all = !MCS.all;
    mcDraw();
  } else if (a === 'open') {
    MCS.open = MCS.open === b.dataset.gl ? '' : b.dataset.gl;
    mcDraw();
  }
});
document.addEventListener('change', (e) => {
  if (!MUI) return;
  if (e.target.matches('#mxin'))
    globalThis
      .__tfTake([...e.target.files])
      .then((rest) => rest.length && toast('Not a coded source file: ' + rest.map((f) => f.name).join(', ')));
  const s = e.target.closest('[data-mcgl]');
  if (s) mcMove(s.dataset.mcgl, s.value);
});
// the drop box of step 3 (not the update's)
['dragover', 'drop'].forEach((t) =>
  $('last').addEventListener(t, (e) => {
    const z = MUI && e.target.closest('.mxdrop');
    if (!z) return;
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.remove('dropping');
    z.classList.toggle('over', t === 'dragover');
    if (t === 'drop')
      globalThis
        .__tfTake([...e.dataTransfer.files])
        .then((rest) => rest.length && toast('Not a coded source file: ' + rest.map((f) => f.name).join(', ')));
  })
);
