// =====================================================================================  Cost Register: five steps (owner, 26 Dec 2026)
// 1 Files (SAP in) · 2 Split (with the built-in mapping) · 3 Adjust · 4 Excel files (coded by the people, in Excel) ·
// 5 Combine (the coded files back, the month's Cost Register out). Offline, no database: the history and the codes travel
// in the Cost Register file. The numbers come from the register's lines by the same rule as the Excel files.
const TF_NOUN = { material: 'materials', subs: 'services', ga: 'items', orders: 'orders', assets: 'assets' };
// where a line goes when a SAP cost element is moved to a file
const TF_BUCKET = { material: 'Material', subs: 'Subcontractor', ga: 'G&A', orders: 'Equipment / fuel', assets: 'Asset depreciation' };
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MCS = { busy: '', msg: [] };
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

// what a worker needs to make the files or the report: the SAP files, the codes on screen, what the teams sent back
const mcInput = (files) => ({
  files,
  codes: JSON.parse(JSON.stringify(snapshot())),
  cut: ST.cut,
  adj: mcAdj(),
  reads: Object.entries(tfState().back)
    .filter(([, b]) => b.cut === ST.cut)
    .map(([id, b]) => ({ id, project: META.project, cut: b.cut, lines: b.lines || {}, items: new Set(b.items || []) })),
});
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
// ---------------------------------------------------------------- the five steps and the pages behind them
const CR_STEPS = [
  ['tfiles', 'Files'],
  ['tsplit', 'Split'],
  ['tadj', 'Adjust'],
  ['tout', 'Excel files'],
  ['tback', 'Combine'],
];
// the built-in mapping: its pages sit beside Split
const CR_MAP = [
  ['rules:g', 'Split'],
  ['rules:d', 'Document types'],
  ['rules:w', 'WBS rules'],
  ['rules:s', 'Special rules'],
  ['rules:i', 'Indirect'],
  ['rules:y', 'Your rules'],
  ['rlist', 'Resource list'],
];
const CR_BEHIND = {
  rules: 'tsplit',
  rlist: 'tsplit',
  uns: 'tadj',
  own: 'tadj',
  dep: 'tadj',
  cdx: 'tadj',
  adjl: 'tadj',
  dlog: 'tfiles',
  chk: 'tfiles',
  log: 'tadj',
};
const crStep = () => (CR_STEPS.some(([k]) => k === ST.tab) ? ST.tab : CR_BEHIND[ST.tab] || 'tfiles');
const crHome = () => CR_STEPS.some(([k]) => k === ST.tab);
// the pages the core needs to know (it routes by them): the five steps, the mapping, the adjust pages
function crMods() {
  if (!REG) return;
  const by = Object.fromEntries(MODS.map((m) => [m.k, m]));
  MODS.length = 0;
  MODS.push(
    { k: 'cr', n: 'Cost Register', g: [['Steps', [...CR_STEPS, ['dlog', 'Data log'], ['chk', 'Checks']].map(([k, n]) => [k, n, '▤', n])]] },
    by.map,
    by.adj
  );
  SECS.push(['cr', 'Cost Register', CR_STEPS.map(([k]) => k)]);
  // one name per step: the pages behind Adjust say Adjust
  by.adj.n = SECS.find((x) => x[0] === 'adj')[1] = 'Adjust';
  CR_STEPS.forEach(([k, n]) => (PGNAME[k] = n));
  document.body.classList.add('cr');
}

crMods();

// the header, the step bar, the row of pages behind a step and the footer – made once, then only refreshed
function crFrame() {
  if ($('crHead')) return;
  const make = (tag, id, html) => Object.assign(document.createElement(tag), { id, innerHTML: html || '' });
  const head = make(
    'header',
    'crHead',
    `<h1>Cost Register</h1><span class="v" title="Version">__VER__</span><span class="sp"></span><span class="pill" id="crProj"></span><span id="crCut"></span><span id="crUndo"></span><button class="pill" data-ug="open">الدليل · Guide</button><button class="pill" data-cr="new">New project</button>`
  );
  const main = $('mainrow');
  main.before(head, make('nav', 'crSteps'), make('div', 'crTabs'));
  main.after(make('footer', 'crFoot'));
  // the Tool's own cut date, undo and redo: moved here with what they do
  $('crCut').appendChild($('cut').closest('label'));
  $('crUndo').append($('bUndo'), $('bRedo'));
}
function crNav() {
  crFrame();
  const at = crStep(),
    n = CR_STEPS.findIndex(([k]) => k === at);
  $('crProj').textContent = META.project;
  document.title = `${META.project} – Cost Register __VER__`;
  $('crSteps').innerHTML = CR_STEPS.map(
    ([k, name], i) =>
      `<button data-cr="go" data-to="${k}" class="${i === n ? 'on' : i < n ? 'done' : ''}"${i === n ? ' aria-current="step"' : ''}><i>${i < n ? '✓' : i + 1}</i><span>${name}</span></button>`
  ).join('');
  let tabs = '';
  if (at === 'tsplit') {
    const um = mapUnmapped();
    tabs = CR_MAP.map(([go, name]) => {
      const on = modIs(go);
      return `<button data-cr="go" data-to="${go}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${name}${go === 'rules:g' && um ? ` <b>${um}</b>` : ''}</button>`;
    }).join('');
  } else if (!crHome()) tabs = `<button data-cr="go" data-to="${at}">‹ Back to ${CR_STEPS[n][1]}</button>`;
  $('crTabs').innerHTML = tabs;
  document.body.classList.toggle('crhome', crHome());
  document.body.classList.toggle('crsplit', ST.tab === 'rules' && MRV.tab === 'g');
  const prev = CR_STEPS[n - 1],
    next = CR_STEPS[n + 1],
    go = { tsplit: 'Split the cost', tadj: 'Adjust', tout: 'Make the Excel files', tback: 'Combine' };
  $('crFoot').innerHTML =
    `<span class="tie">Difference to CJI3: ${mcDiff()}</span><span class="mxmut">Cost to date ${money(R.toDate)}</span><span class="sp"></span>${
      prev ? `<button class="mxb" data-cr="go" data-to="${prev[0]}">‹ Back</button>` : ''
    }${next ? `<button class="mxb pri" data-cr="go" data-to="${next[0]}">${go[next[0]]} ›</button>` : ''}`;
  try {
    sessionStorage.setItem('crTab', ST.tab); // a rebuild reloads the page: come back to the same place
  } catch (e) {
    /* none */
  }
}
const crTitle = (h, sub) => `<div class="cr-title"><h2>${h}</h2><p>${sub}</p></div>`;

// 1 Files: what is in the register, and what each report is
function crFiles() {
  const files = ((META.dlog || {}).files || []).map((f) => ({ kind: f.src, name: f.name }));
  if (META.fromReport) files.push({ kind: 'report', name: 'read' });
  if (META.teamIn) files.push({ kind: 'team', name: `${META.teamIn} file${META.teamIn > 1 ? 's' : ''}` });
  return `<div class="mx wide">${crTitle('SAP files', 'Everything stays on this computer. No database, no internet.')}
  <button class="cr-drop" data-cr="add"><b>Add new SAP files</b><span>a new month, or a file that was missing</span></button>
  <div class="cr-tiles">${crTiles(files)}</div>
  <p class="mxnote"><button class="mxlk" data-cr="go" data-to="dlog">What was read from each file ›</button> <button class="mxlk" data-cr="go" data-to="chk">Checks ›</button></p>
</div>`;
}
// 3 Adjust
function crAdjust() {
  const vat = ['Exclude VAT', 'Include VAT', 'Include VAT before date'];
  return `<div class="mx wide">${crTitle('Adjust', 'What is not in CJI3 yet. Nothing is added unless you say so. Open a row to see its lines and tick them.')}
  <section class="mxc">${adlList()}</section>
  <section class="mxc cr-row"><b>VAT on subcontractor invoices</b><select data-crvat aria-label="VAT on subcontractor invoices">${vat.map((v) => `<option${ST.vat === v ? ' selected' : ''}>${v}</option>`).join('')}</select>${
    ST.vat === vat[2] ? `<input type="date" data-crvatd value="${esc(ST.vatFrom || '')}" aria-label="VAT before this date">` : ''
  }</section>
</div>`;
}
const crMonth = () => PER[R.rep] || ST.cut;
// the sheets of the monthly Cost Register file (src/report.js)
const CR_SHEETS = 'Summary · PKG summary · Indirect · Expenses · GL · WBS · Data · Checks';
// with the CJI3 alone there is nothing to make source files from (src/report-cji.js)
function crOutOnly() {
  const dis = MCS.busy ? ' disabled' : '';
  return `<div class="mx wide">${crTitle('Excel files', 'Only the CJI3 is loaded: one Cost Register file.')}
  <section class="mxc">
    <table class="mxtb"><thead><tr><th>File</th><th class="n">To date</th><th></th></tr></thead><tbody><tr class="cr-sum"><td><b>${esc(META.project)} Cost Register ${esc(crMonth())}.xlsx</b><small>Summary · Data</small></td><td class="n">${money(R.toDate)}</td><td class="act"><button class="mxb pri" data-mc="report"${dis}>Download</button></td></tr></tbody></table>
    <p class="mxnote">For the source files to code, add the other SAP files in step 1.</p>
  </section>
</div>`;
}
// 4 Excel files
function crOut() {
  if (META.cjiOnly) return crOutOnly();
  const T = mcTotals(),
    dis = MCS.busy ? ' disabled' : '',
    year = +String(ST.cut).slice(2, 4),
    older = PER.some((p) => /^[A-Z][a-z]{2}-\d\d$/.test(p) && +p.slice(4) < year);
  const rows = T.map(
    (x) =>
      `<tr><td><b>${esc(META.project)} ${esc(x.name)} ${esc(crMonth())}.xlsx</b></td><td class="n">${money(x.td)}</td><td class="act">${x.items ? '' : '<span class="mxmut">nothing to code </span>'}<button class="mxb" data-mc="dl" data-f="${x.id}"${dis}>Download</button></td></tr>`
  ).join('');
  // the Summary is the first sheet of the Cost Register file: its own row, so it is in sight (owner, 26 Dec 2026)
  const sum = `<tr class="cr-sum"><td><b>Summary · ${esc(META.project)} Cost Register ${esc(crMonth())}.xlsx</b><small>${CR_SHEETS}</small></td><td class="n">${money(R.toDate)}</td><td class="act"><button class="mxb pri" data-mc="report"${dis}>Download</button></td></tr>`;
  return `<div class="mx wide">${crTitle('Excel files', 'The Summary is yours. Send the other files to the teams – the coding is done inside them.')}
  <section class="mxc">
    <table class="mxtb"><thead><tr><th>File</th><th class="n">To date</th><th></th></tr></thead><tbody>${sum}${rows}</tbody></table>
    <label class="mxroll"><input type="checkbox" data-mc="roll"${ST.roll && older ? ' checked' : ''}${older && !MCS.busy ? '' : ' disabled'}>
      <span><b>Roll earlier years into one “Previous years” block</b><small>${older ? 'Smaller files.' : `Smaller files. Nothing before 20${year} in this data yet.`}</small></span></label>
    <div class="mxact">${
      window.showDirectoryPicker
        ? `<button class="mxb pri" data-mc="folder"${dis}>Save all to a folder…</button><button class="mxb" data-mc="dlall"${dis}>Download all (ZIP)</button>`
        : `<button class="mxb pri" data-mc="dlall"${dis}>Download all (ZIP)</button>`
    }</div>
    <p class="mxnote">${window.showDirectoryPicker ? 'Pick a place: the files go into a new folder there, never over files already coded.' : 'The ZIP holds all of them – extract it first.'} Keep the files together: the Summary reads the codes from the source files (in Excel, choose Update links).</p>
  </section>
</div>`;
}
// 5 Combine
function crBack() {
  const T = mcTotals(),
    tf = tfState(),
    dis = MCS.busy ? ' disabled' : '';
  const back = T.filter((x) => x.items)
    .map((x) => {
      const b = tf.back[x.id],
        got = !!b && b.cut === ST.cut;
      const st = !got
        ? `<span class="mxmut">waiting${x.toCode ? ` · ${money(x.toCode)} to code` : ''}</span>`
        : x.toCode
          ? `<span class="mxwarn">${money(x.toCode)} ${TF_NOUN[x.id]} with no code</span>`
          : '<span class="mxok">✓ all coded</span>';
      return `<tr><td>${esc(x.name)}</td><td>${st}</td><td class="act">${got && x.toCode ? `<button class="mxb" data-mc="dl" data-f="${x.id}"${dis}>Download again</button>` : ''}</td></tr>`;
    })
    .join('');
  return `<div class="mx wide">${crTitle('Combine', 'Add the coded files back, then download the month’s Cost Register.')}
  <div class="cr-two">
    <div>
      <label class="mxdrop cr-drop" data-mc="drop"><b>Drop the coded Excel files here, or click</b><span>one, some or all</span><input type="file" id="mxin" accept=".xlsx" multiple hidden></label>
      ${MCS.msg.map(([k, t]) => `<p class="mxmsg ${k}" role="status">${esc(t)}</p>`).join('')}
      <section class="mxc"><table class="mxtb"><tbody>${back}</tbody></table></section>
    </div>
    <section class="mxc cr-reg">
      <h3>${esc(META.project)} Cost Register ${esc(crMonth())}.xlsx</h3>
      <p class="mxmut">${CR_SHEETS}</p>
      <p>Cost to date <b>${money(R.toDate)}</b><br>What has no code shows as “Not coded”.</p>
      <button class="mxb pri big" data-mc="report"${dis}>Download Cost Register</button>
      <p class="cr-keep"><b>Keep this file.</b> Next month add it with the new CJI3 – it holds the history and the codes.</p>
    </section>
  </div>
</div>`;
}
const CR_PAGE = { tfiles: crFiles, tadj: crAdjust, tout: crOut, tback: crBack };
function crRender() {
  if (!REG || !CR_PAGE[ST.tab]) return;
  $('last').innerHTML = CR_PAGE[ST.tab]();
}
// after a change on a step: the page and the figures in the frame
const crDraw = () => {
  if (!REG || !CR_PAGE[ST.tab]) return;
  crRender();
  crNav();
};
function crGo(to) {
  if (to === 'tsplit') return modGo('rules:g'); // step 2 is the GL list by file
  if (to.startsWith('rules:')) return modGo(to);
  sel.clear();
  ST.tab = to;
  render();
  const w = $('last');
  if (w) w.scrollTop = 0;
}
// New project: this browser keeps one register
function crNew() {
  if (
    !confirm(
      `Start another project?\n\nThis browser keeps one register: creating the new one replaces ${META.project}. Download the Cost Register of ${META.project} first.`
    )
  )
    return;
  picked.length = 0;
  showStart(true);
}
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
      (files[f.kind] || (files[f.kind] = [])).push({ name: f.name, data: f.data, ...(f.skip ? { skip: f.skip } : {}) });
  if (!files.cji3) {
    toast('The SAP files of this register are not on this computer – add them in step 1');
    return null;
  }
  return files;
}
async function mcBusy(text, job) {
  MCS.busy = text;
  crDraw();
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
  crDraw();
}
// made in a worker (24-worker.js): one file, or all of them and the Cost Report (the Summary) in one ZIP
async function mcMakeFiles(title, ids, report, folder) {
  if (MCS.busy) return;
  // a cut date before the first cost would give files of zeros
  if (Math.abs(R.toDate) < 0.005) return toast(`No cost up to ${dLong(ST.cut)} – choose a later cut date`);
  MCS.busy = title; // a second click while the files are fetched
  const files = await mcFiles();
  if (!files) {
    MCS.busy = '';
    return crDraw();
  }
  await mcBusy(title, async () => {
    const month = PER[R.rep] || ST.cut,
      to = folder ? await mcNewFolder(folder, `${META.project} Cost Register ${month}`) : null;
    let saved = Promise.resolve(); // one file after the other onto the disk
    const write = (file) => {
        saved = saved.then(async () => {
          const w = await (await to.getFileHandle(file.name, { create: true })).createWritable();
          await w.write(file.data);
          await w.close();
        });
        saved.catch(() => {
          /* reported by the await below */
        });
      },
      out = await engineRun(
        'files',
        [
          {
            ...mcInput(files),
            ids,
            report,
            reportName: `${META.project} Cost Register ${month}.xlsx`,
            zipName: `${META.project} Source files ${month}.zip`,
            each: !!to,
          },
        ],
        (text, part) => progress(title, text, part),
        DBF.db ? null : files,
        write
      );
    if (to) {
      await progress(title, 'Saving the files', 0.97);
      await saved;
      await progress(title, `Saved in the folder “${to.name}”`, 1);
      toast(`Saved ${out.count} files in the folder “${to.name}”. Keep them together.`);
    } else {
      dl(out.blob, out.name);
      await progress(title, 'Done – look in your Downloads folder', 1);
    }
    await pause(900);
    if (ids.length) tfSent(ids);
  });
}
const mcDownload = (ids) => mcMakeFiles(ids.length > 1 ? 'Making all the files' : 'Making the file', ids, ids.length > 1);
const mcReport = () => mcMakeFiles('Making the Cost Register', [], true);
// a folder of its own: one that is there may hold coded files, so it is never written into
async function mcNewFolder(dir, name) {
  for (let i = 1; ; i++) {
    const n = i === 1 ? name : `${name} (${i})`;
    try {
      await dir.getDirectoryHandle(n);
    } catch (e) {
      if (e.name === 'NotFoundError') return dir.getDirectoryHandle(n, { create: true });
      if (e.name !== 'TypeMismatchError') throw e;
    }
  }
}
// Chrome and Edge: pick a place, the files are written there one by one (no ZIP to unpack)
async function mcSaveFolder() {
  if (MCS.busy) return;
  let dir;
  try {
    dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'cost-register' }); // needs the click: ask first
  } catch (e) {
    if (e.name === 'AbortError') return;
    console.warn(e);
    return toast('This browser could not open a folder – use Download all (ZIP)');
  }
  await mcMakeFiles(
    'Saving all the files',
    Engine.FILES.map((f) => f.id),
    true,
    dir
  );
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
  if (!reads.length) return crDraw();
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
globalThis.__tfTake = REG
  ? async (list) => {
      const team = [],
        rest = [];
      for (const f of list) {
        const d = /\.xlsx$/i.test(f.name) ? new Uint8Array(await f.arrayBuffer()) : null;
        if (d && Engine.sniff({ name: f.name, data: d }) === 'team') team.push({ name: f.name, data: d });
        else rest.push(f);
      }
      if (team.length) {
        ST.tab = 'tback';
        render();
        await mcBusy('Reading the coded files', () => tfRead(team));
      }
      return rest;
    }
  : null;

// a GL to another file: a rule of yours (GL number → that file), then the register is rebuilt
const mcName = (gl, x) => (x && x.name) || mrCalc().nm.get(gl) || (GL_TREE[gl] || [])[1] || gl;
const mcOwnRule = (r, gl) => r.ce === gl && !r.cen && !r.type && !r.wbs;
async function mcMove(gl, id) {
  const x = mcGls().get(gl),
    f = Engine.FILES.find((y) => y.id === id),
    nm = mcName(gl, x);
  if (x && x.files.size === 1 && x.main === id) return renderRules();
  if (
    x &&
    !confirm(
      `Send every line of ${nm} (${gl}) to the ${f.name} file?\n\n${money(x.td - (x.files.get(id) || 0))} moves. The register is rebuilt (about half a minute).`
    )
  )
    return renderRules();
  const base = mrGlRule(gl, nm),
    bucket = base && crFileId(base.b) === id ? base.b : crBucket(id, nm),
    sub = bucket === 'G&A' && base && base.b === 'G&A' ? base.g : '';
  ST.rules = [{ ce: gl, cen: '', type: '', wbs: '', bucket, sub }, ...ST.rules.filter((r) => !mcOwnRule(r, gl))];
  persist();
  MRV.c = null;
  if (x) return mcRebuild();
  renderRules();
  toast(`${nm} → ${f.name}`);
}
// ↺: take your rule off, back to the built-in one
async function mcBack(gl) {
  const x = mcGls().get(gl),
    nm = mcName(gl, x);
  if (x && !confirm(`Go back to the built-in rule for ${nm} (${gl})?\n\nThe register is rebuilt (about half a minute).`)) return;
  ST.rules = ST.rules.filter((r) => !mcOwnRule(r, gl));
  persist();
  MRV.c = null;
  if (x) return mcRebuild();
  renderRules();
}
async function mcRebuild() {
  if (DBF.db) return updRebuild();
  const files = await mcFiles();
  if (!files) return renderRules(); // the rule is saved: the page says the lines wait
  await mcBusy('Rebuilding the register', async () => {
    await progress('Rebuilding the register', 'Splitting the CJI3 again – the page reloads after it', 0.3);
    files.prev = { name: 'codes.json', data: new TextEncoder().encode(JSON.stringify(snapshot())) };
    const data = await engineRun('build', [files, {}]);
    await idbSet('lastBuild', data);
    location.reload();
  });
}
document.addEventListener('click', (e) => {
  if (!REG) return;
  const c = e.target.closest('[data-cr]');
  if (c) {
    e.stopPropagation();
    const a = c.dataset.cr;
    if (a === 'go') crGo(c.dataset.to);
    else if (a === 'new') crNew();
    else if (a === 'add') {
      const i = Object.assign(document.createElement('input'), {
        type: 'file',
        multiple: true,
        accept: '.xlsx,.xls,.xlsm,.xlsb,.csv,.json',
      });
      i.onchange = () => updStart(i.files);
      i.click();
    }
    return;
  }
  const b = e.target.closest('#last [data-mc]');
  if (!b || b.dataset.mc === 'drop') return;
  e.stopPropagation();
  const a = b.dataset.mc;
  if (a === 'roll') {
    ST.roll = b.checked;
    persist();
    crDraw();
  } else if (a === 'folder') mcSaveFolder();
  else if (a === 'dl') mcDownload([b.dataset.f]);
  else if (a === 'dlall') mcDownload(Engine.FILES.map((f) => f.id));
  else if (a === 'report') mcReport();
});
document.addEventListener('change', (e) => {
  if (!REG) return;
  if (e.target.matches('#mxin'))
    globalThis
      .__tfTake([...e.target.files])
      .then((rest) => rest.length && toast('Not a coded source file: ' + rest.map((f) => f.name).join(', ')));
  // VAT: the Tool's own control does the work
  if (e.target.matches('[data-crvat]')) {
    $('vat').value = e.target.value;
    $('vat').dispatchEvent(new Event('change', { bubbles: true }));
    crDraw();
  }
  if (e.target.matches('[data-crvatd]')) {
    $('vatFrom').value = e.target.value;
    $('vatFrom').dispatchEvent(new Event('change', { bubbles: true }));
    crDraw();
  }
});
// the drop box of Combine (not the update's)
['dragover', 'drop'].forEach((t) =>
  $('last').addEventListener(t, (e) => {
    const z = REG && e.target.closest('.mxdrop');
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
