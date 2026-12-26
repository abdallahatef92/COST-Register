// =====================================================================================  start page of the month preview (owner, 26 Dec 2026)
// No data file: the last Cost Report carries the history. The five steps, one tile per file, and the months the CJI3 files
// hold – what comes from the report and what is new – before anything is built. The wiring (ids) is showStart's.

const MS_TILES = [
  ['cji3', 'CJI3', 'Project cost · COST01', 'req'],
  ['report', 'Last Cost Report', 'History and codes · from month 2'],
  ['zscprg01', 'ZSCPRG01', 'Subcontractor certificates'],
  ['zscsrv1', 'ZSCSRV1', 'Purchase order services'],
  ['zscd04', 'ZSCD04', 'Subcontractor deductions'],
  ['zintc1', 'ZINTC1', 'Internal orders'],
  ['mb52', 'MB52', 'Material groups'],
  ['team', 'Coded source files', 'Only if one came late'],
];
const MS_STEPS = ['Add the SAP files', 'Add or take out', 'Send the 5 source files', 'Add the coded files back', 'Report'];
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

function msChart(files) {
  const d = msMonths(files);
  if (!d.months.length)
    return `<div class="msempty"><div class="msghost">${[46, 62, 54, 78, 70, 92].map((h) => `<i style="height:${h}%"></i>`).join('')}</div>
      <p>Add the CJI3 and you see its months here, before anything is built.</p></div>`;
  const max = Math.max(...d.months.map((x) => Math.abs(x.past + x.fresh)), 1),
    n = d.months.length,
    short = (v) =>
      Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? Math.round(v / 1e3) + 'K' : String(Math.round(v)),
    int = (v) => Math.round(v).toLocaleString('en-US');
  const bars = d.months
    .map((x) => {
      const v = x.past + x.fresh,
        h = (s) => ((Math.max(s, 0) / max) * 100).toFixed(1),
        tip = `${msMonth(x.ym)} ${x.ym.slice(0, 4)}: ${int(v)}${x.past && x.fresh ? ` (report ${int(x.past)} + new ${int(x.fresh)})` : ''}`;
      return `<div class="msbar" title="${tip}"><span class="v">${n > 14 ? '' : v ? short(v) : '–'}</span><div class="col">${x.fresh > 0 ? `<i class="fresh" style="height:${h(x.fresh)}%"></i>` : ''}${x.past > 0 ? `<i class="past" style="height:${h(x.past)}%"></i>` : ''}</div><span class="m">${msMonth(x.ym)}${n > 18 ? '' : ` ${x.ym.slice(2, 4)}`}</span></div>`;
    })
    .join('');
  return `<div class="mskpi"><div><b>${int(d.total)}</b><span>cost in these CJI3 files</span></div><div><b>${n}</b><span>month${n > 1 ? 's' : ''}</span></div><div><b>${int(d.past + d.fresh)}</b><span>lines</span></div></div>
    <div class="msbars" role="img" aria-label="Cost per month: ${d.months.map((x) => `${msMonth(x.ym)} ${int(x.past + x.fresh)}`).join(', ')}">${bars}</div>
    ${d.hasPast ? `<div class="mskey"><span><i class="past"></i>From the last report</span><span><i class="fresh"></i>New this time</span></div><p class="msnote">${int(d.fresh)} new lines${d.again ? ` · ${int(d.again)} already in the report, counted once` : ''}</p>` : ''}`;
}

function monthStartHtml({ picked, chk, canCancel, logo, K, KIND_ORDER }) {
  const items = picked.map((f, i) => ({ f, i })),
    mb = (n) => (n / 1048576).toFixed(n > 1048576 ? 1 : 2) + ' MB';
  const tile = ([k, name, what, req]) => {
    // the codes a report carries are part of its own file – one line for it
    const fs = items.filter((x) => msTile(x.f) === k && !x.f.report);
    return `<div class="mstile${fs.length ? ' ok' : ''}${req ? ' req' : ''}"><div class="mshead"><span class="msdot" aria-hidden="true">${fs.length ? '✓' : ''}</span><div><b>${name}</b>${req ? '<em>required</em>' : ''}<small>${what}</small></div></div>${fs
      .map(
        (x) =>
          `<div class="msfile"><span title="${esc(x.f.name)}">${esc(x.f.name)}</span><small>${mb(x.f.data.length)}</small><button data-x="${x.i}" title="Remove" aria-label="Remove ${esc(x.f.name)}">✕</button></div>`
      )
      .join('')}</div>`;
  };
  const bad = items
    .filter((x) => x.f.kind === 'ignore')
    .map(
      (x) =>
        `<div class="msbad"><b>Not recognised:</b> ${esc(x.f.name)} <label>It is <select data-i="${x.i}">${KIND_ORDER.map((k) => `<option value="${k}" ${x.f.kind === k ? 'selected' : ''}>${K[k]}</option>`).join('')}</select></label><button data-x="${x.i}" aria-label="Remove">✕</button></div>`
    )
    .join('');
  const found = MS_TILES.filter(([k]) => items.some((x) => msTile(x.f) === k)).length,
    ready = picked.some((f) => f.kind === 'cji3');
  return `<div class="mstart">
  <header class="mshero">
    <div class="mstop">${logo ? `<img src="${logo}" alt="">` : ''}<h1>Cost Register</h1><button class="hguide" data-ug="open">الدليل · Guide</button></div>
    <p>SAP files in, five source files out, one report that keeps the history. <span>Nothing leaves your computer.</span></p>
    <ol class="mssteps">${MS_STEPS.map((s, i) => `<li${i ? '' : ' class="on" aria-current="step"'}><i>${i + 1}</i>${s}</li>`).join('')}</ol>
  </header>
  <div class="msgrid">
    <section class="mscard">
      <label id="drop" class="drop msdrop"><span class="msup" aria-hidden="true">⇪</span><b>Drop all your files here, or click</b><span>All at once, any file names – the Tool knows each one.</span><input type="file" id="pick" multiple accept=".xlsx,.xls,.xlsm,.json" hidden></label>
      ${found ? `<div class="mscount">${found} of ${MS_TILES.length} kinds added</div>` : ''}
      <div class="mstiles">${MS_TILES.map(tile).join('')}</div>
      ${bad}
      <div class="stchk">${picked.length ? chk.filter(Boolean).join('<br>') : 'Start with the CJI3 – the other reports add the detail behind it.'}</div>
      <div class="stbtn"><button class="pri${ready ? '' : ' wait'}" id="sBuild">Create the register ›</button>${canCancel ? '<button id="sCancel">Cancel</button>' : ''}${picked.length ? '<button id="sClear">Clear</button>' : '<button id="sClear" hidden>Clear</button>'}</div><div class="help" id="sMsg" role="status"></div>
    </section>
    <aside class="msside">
      <section class="mscard"><h2>The months in your CJI3</h2>${msChart(picked)}</section>
      <section class="mscard mswhen"><h2>What to add</h2>
        <div><b>First month</b><span>CJI3 from the project start, and the SAP reports.</span></div>
        <div><b>Every month after</b><span>Last Cost Report, CJI3 from the 1st of the previous month, and the SAP reports.</span></div>
      </section>
    </aside>
  </div>
</div>`;
}
