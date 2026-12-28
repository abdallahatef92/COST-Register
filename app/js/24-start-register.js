// =====================================================================================  Cost Register: the files (step 1)
// One tile per SAP report, with what it is and how to take it out of SAP (owner, 26 Dec 2026). The same tiles before a
// register exists (the start page, wired by showStart) and on step 1 afterwards. No data file: the last Cost Register
// carries the history.
const CR_TILES = [
  ['cji3', 'CJI3', 'Project cost · layout COST01', 'First month: no date limit. After: from the 1st of the previous month.', true],
  ['zscprg01', 'ZSCPRG01', 'Subcontractor certificates · layout SC BYDATE2'],
  ['zscsrv1', 'ZSCSRV1', 'Purchase order services'],
  [
    'zscd04',
    'ZSCD04',
    'Subcontractor deductions · layout SUBDED',
    'On the selection screen › Options: tick <b>“Hide lines with no current/tot”</b>.',
  ],
  [
    'zintc1',
    'ZINTC1',
    'Internal orders · layout ORDER COST',
    'Select <b>Charged profit center</b>. Order type › allocation structure: Equipment <b>ZE01</b> · Fleet <b>ZF01</b> · Transportation <b>ZTM1</b> · Fuel <b>ZFU1</b> · House charge <b>HOUS</b>.',
  ],
  ['mb52', 'MB52', 'Material groups · layout MB52-MAT G'],
  ['report', 'Last month’s Cost Register', 'The history and the codes · from month 2'],
  ['team', 'Coded Excel files', 'Only if one came back late'],
];
// files: [{ kind, name, data?, report?, summary?, i? }] – i: its place in the picked list (it can be removed)
function crTiles(files) {
  const mb = (n) => (n / 1048576).toFixed(n > 1048576 ? 1 : 2) + ' MB';
  return CR_TILES.map(([k, name, what, hint, req]) => {
    // the codes a report carries are part of its own file – one line for it
    const fs = files.filter((f) => msTile(f) === k && !f.report);
    return `<div class="cr-tile${fs.length ? ' ok' : ''}" data-kind="${k}"><h3>${name}${req ? '<em>required</em>' : ''}${fs.length ? '<span aria-label="added">✓</span>' : ''}</h3><p>${what}</p>${fs
      .map(
        (f) =>
          `<div class="f"><span>${esc(f.name)}</span>${f.data ? `<small>${mb(f.data.length)}</small>` : ''}${f.i !== undefined ? `<button data-x="${f.i}" title="Remove" aria-label="Remove ${esc(f.name)}">✕</button>` : ''}</div>`
      )
      .join('')}${hint && !fs.length ? `<div class="cr-hint">${hint}</div>` : ''}</div>`;
  }).join('');
}
const CR_STEP_NAMES = ['Files', 'Split', 'Adjust', 'Excel files', 'Combine'];
// ---------------------------------------------------------------- one register is for one project
let CRPROJ = ''; // the project chosen when the CJI3 holds several: a code, or '*' for all together
// the projects inside the CJI3 files: [code, lines, cost]
function msProjects(files) {
  const m = new Map();
  for (const f of files)
    if (f.kind === 'cji3')
      for (const [k, n, amt] of (f.span && f.span.projects) || []) {
        const p = m.get(k) || m.set(k, [k, 0, 0]).get(k);
        p[1] += n;
        p[2] += amt;
      }
  return [...m.values()].sort((a, b) => b[1] - a[1]);
}
// the choice as it stands: what was chosen, else the project of the files already in the register
function msChoice(files) {
  const all = msProjects(files);
  if (all.length < 2) return '';
  if (CRPROJ === '*' || all.some((p) => p[0] === CRPROJ)) return CRPROJ;
  for (const f of files) {
    if (f.kind !== 'cji3') continue;
    if (!f.summary && !f.kept) continue;
    // already in this register: the project left after what was skipped then
    const own = ((f.span && f.span.projects) || []).map((p) => p[0]).filter((k) => !(f.skip || []).includes(k));
    if (own.length === 1) return own[0];
  }
  return '';
}
function crProjects(files) {
  const all = msProjects(files);
  if (all.length < 2) return '';
  const at = msChoice(files),
    n = (v) => v.toLocaleString('en-US');
  return `<div class="cr-proj${at ? ' ok' : ''}"><div><b>The CJI3 holds ${all.length} projects.</b> One register is for one project.</div><label>Make it for <select id="sProj"><option value="">Choose…</option>${all
    .map(([k, lines, amt]) => `<option value="${esc(k)}"${at === k ? ' selected' : ''}>${esc(k)} · ${n(lines)} lines · ${n(amt)}</option>`)
    .join('')}<option value="*"${at === '*' ? ' selected' : ''}>All of them as one register</option></select></label></div>`;
}
// leave the other projects out of every report (src/io.js skips)
function msApplyProject(files) {
  const all = msProjects(files);
  if (all.length < 2) return true;
  const at = msChoice(files);
  if (!at) return false;
  const skip = at === '*' ? [] : all.map((p) => p[0]).filter((k) => k !== at);
  for (const f of files) f.skip = skip;
  return true;
}

const msTile = (f) => (f.summary || f.kind === 'prev' ? 'report' : f.kind === 'me2n' ? 'mb52' : f.kind);
const msMonth = (ym) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+ym.slice(5) - 1];

// every CJI3 line once (the report first): cost per month, apart for what the report holds and what is new
function msMonths(files) {
  const seen = new Set(),
    m = new Map(),
    out = { past: 0, fresh: 0, again: 0, total: 0, hasPast: false };
  const cj = files.filter((f) => f.kind === 'cji3' && f.span && f.span.ids).sort((a, b) => !!b.summary - !!a.summary);
  for (const f of cj) {
    if (f.summary) out.hasPast = true;
    for (const [id, [cents, ym, cost]] of f.span.ids) {
      if (seen.has(id)) {
        if (!f.summary) out.again++;
        continue;
      }
      seen.add(id);
      const k = f.summary ? 'past' : 'fresh';
      out[k]++;
      if (!cost || !ym) continue;
      const x = m.get(ym) || m.set(ym, { past: 0, fresh: 0 }).get(ym);
      x[k] += cents / 100;
      out.total += cents / 100;
    }
  }
  // every month between the first and the last, so a missing one shows as a gap
  const keys = [...m.keys()].sort();
  out.months = [];
  if (keys.length) {
    let [y, mo] = keys[0].split('-').map(Number);
    for (let k = keys[0]; k <= keys[keys.length - 1]; k = `${y}-${String(mo).padStart(2, '0')}`) {
      out.months.push({ ym: k, ...(m.get(k) || { past: 0, fresh: 0 }) });
      if (++mo > 12) {
        mo = 1;
        y++;
      }
    }
  }
  return out;
}

function crStartHtml({ picked, chk, canCancel, K, KIND_ORDER }) {
  const files = picked.map((f, i) => Object.assign(Object.create(null), f, { i })),
    bad = files
      .filter((f) => f.kind === 'ignore')
      .map(
        (f) =>
          `<div class="cr-bad"><b>Not recognised:</b> ${esc(f.name)} <label>It is <select data-i="${f.i}">${KIND_ORDER.map((k) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${K[k]}</option>`).join('')}</select></label><button data-x="${f.i}" aria-label="Remove">✕</button></div>`
      )
      .join(''),
    ready = picked.some((f) => f.kind === 'cji3') && (msProjects(files).length < 2 || !!msChoice(files));
  return `<div class="cr-start">
  <header class="crhead"><h1>Cost Register</h1><span class="v">__VER__</span><span class="sp"></span><button class="pill hguide" data-ug="open">الدليل · Guide</button></header>
  <nav class="crsteps" aria-label="Steps">${CR_STEP_NAMES.map((s, i) => `<span${i ? '' : ' class="on" aria-current="step"'}><i>${i + 1}</i><span>${s}</span></span>`).join('')}</nav>
  <div class="mx wide">
    <div class="cr-title"><h2>Add the SAP files</h2><p>Everything stays on this computer. No database, no internet.</p></div>
    <label id="drop" class="drop cr-drop"><b>Drop all the files here, or click</b><span>All at once, any file names – each one is recognised.</span><input type="file" id="pick" multiple accept=".xlsx,.xls,.xlsm,.xlsb,.csv,.json" hidden></label>
    <div class="cr-tiles">${crTiles(files)}</div>
    ${bad}
    ${crProjects(files)}
    <div class="stchk">${picked.length ? chk.filter(Boolean).join('<br>') : 'Start with the CJI3 – the other reports add the detail behind it.'}</div>
    <div class="stbtn">${canCancel ? '<button id="sCancel">Cancel</button>' : ''}<button id="sClear"${picked.length ? '' : ' hidden'}>Clear</button><button class="pri${ready ? '' : ' wait'}" id="sBuild">Split the cost ›</button></div>
    <div class="help" id="sMsg" role="status"></div>
  </div>
</div>`;
}
