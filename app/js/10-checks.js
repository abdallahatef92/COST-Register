// =====================================================================================  Checks (live)
// every check of the build: [name, value, kind (abs · zero · info), what it means]
function checkRows() {
  const rows = [],
    add = (name, v, kind, note) => rows.push([name, v, kind, note]);
  add(
    'Register vs CJI3 cost – difference',
    R.diff,
    'abs',
    'Counted + pending + excluded + depreciation excluded + client deductions − VAT included − included charges not yet in CJI3 − CJI3 cost.'
  );
  add('Duplicate line keys', META.dupes, 'zero', 'A key that appears twice would be double-counted.');
  (META.cjiFiles || []).forEach((f) =>
    add(
      `CJI3 file ${f.name} (${f.first} → ${f.last}, ${f.lines.toLocaleString('en-US')} lines): lines vs its grand-total row`,
      r2(f.sum - (f.grand || 0)),
      'abs',
      f.dropped
        ? f.dropped.toLocaleString('en-US') + ' lines were already in an earlier file and are counted once.'
        : "Sum of the file's lines minus its own grand-total row."
    )
  );
  if ((META.cjiFiles || []).length > 1)
    add(
      'CJI3 lines with a different amount in two files',
      META.cjiConflictN || 0,
      'zero',
      (META.cjiConflicts || [])
        .slice(0, 3)
        .map((c) => `${c.id}: ${c.wasFile} ${c.was} → ${c.nowFile} ${c.now}`)
        .join(' · ') || 'The later download wins; none found.'
    );
  add(
    REG ? 'Lines with no rule (Unclassified)' : 'Lines with no bucket (Unclassified)',
    META.unclassified,
    'zero',
    `A cost element without a rule – ${REG ? 'Split' : 'Mapping rules'} › Your rules: make a rule and apply it.`
  );
  const subP = SUBI >= 0 ? R.bkP[SUBI] : null;
  if (SUB && subP) {
    const reg = subP.reduce((s, v) => s + v, 0) + R.bkExc[SUBI];
    add(
      REG ? 'Subcontractor: cost (without VAT) vs CJI3' : 'Subcontractor: bucket (without VAT) vs CJI3',
      r2(reg - R.vatIn - R.bkUns[SUBI] - SUB.cjiTotal),
      'abs',
      REG ? 'Invoices + differences = Subcontractor cost in CJI3.' : 'Invoices + differences = Subcontractor bucket in CJI3.'
    );
  }
  BK.forEach((b) => {
    const nf = b.items.filter((it) => statusOf(it) !== 'Coded').length;
    add(b.id + ': items not fully coded', nf, 'info', b.items.length + ' items.');
  });
  if (HASOWN) {
    const o = ownStats();
    add(
      'Owner-supplied material: materials with quantity and no amount, still without a rate',
      o.noRate,
      'info',
      `${o.n} owner-supplied materials${o.out ? ` · ${o.out} set as not owner-supplied` : ''} · valued so far ${fmt(R.ownIn)} – Data adjustment › Owner-supplied material.`
    );
  }
  add(
    'Lines typed over (hand-coded)',
    [...R.hand].reduce((s, v) => s + v, 0),
    'info',
    'Lines coded differently from their item (Lines tab).'
  );
  add(
    `ZY accrual-reversal lines paired to ${REG ? 'their line' : 'a bucket'}`,
    META.zy,
    'info',
    `Equal-and-opposite pairs take the ${REG ? 'file' : 'bucket'} of the original.`
  );
  if (ZI) {
    const T = {
      HOUS: 'house rent',
      ZF01: 'fleet orders',
      ZFU1: 'fuel orders',
      ZE01: 'equipment',
      ZTM1: 'trips',
      DCRM: 'corrective maintenance',
    };
    add(
      'ZINTC1: CJI3 order settlements not explained by ZINTC1',
      r2(ZI.cjiSettle - ZI.explained),
      'abs',
      `${(ZI.ordersSettled || 0).toLocaleString('en-US')} settled orders; ${fmt2(ZI.explained)} of ${fmt2(ZI.cjiSettle)} replaced by ZINTC1 detail${ZI.shifted ? ` (${fmt2(ZI.shifted)} charged in one month, settled in a later one)` : ''}.`
    );
    add(
      'ZINTC1: settlements that differ from their ZINTC1 rows',
      ZI.adjN,
      'info',
      ZI.adjN ? `${fmt2(ZI.adj)} kept as "Settlement difference" rows.` : 'Every settlement equals its ZINTC1 rows.'
    );
    add(
      'ZINTC1: charges not yet settled in CJI3',
      ZI.uns,
      'info',
      Object.entries(ZI.unsByType || {})
        .filter(([, v]) => Math.abs(v) >= 1)
        .map(([k, v]) => `${k} ${T[k] || ''} ${fmt(v)}`)
        .join(' · ') +
        (ZI.unsAfter ? ` · of which after the CJI3 data ${fmt(ZI.unsAfter)}` : '') +
        ` · included by you: ${fmt2(R.unsIn)}`
    );
  }
  if (SUB) {
    add('Subcontractor: approved invoices not yet in CJI3', SUB.unposted, 'info', SUB.unpostedN + ' lines.');
    add('Subcontractor: CJI3 documents explained by invoices', SUB.docs, 'info', 'of ' + SUB.cjiDocs + '.');
  }
  return rows;
}
const checkBad = (x) => (x[2] === 'abs' ? Math.abs(x[1]) >= 0.01 : x[2] === 'zero' ? x[1] !== 0 : false),
  nChkBad = () => checkRows().filter((x) => x[2] !== 'info' && checkBad(x)).length; // the reconciliation checks to look at (5.32)
// 1 Update's badge: ! when it does not tie or a line has no bucket, else the checks to look at, else ✓ (owner, 5.32)
// why 1 Update is red, in plain words (5.345): [text, what fixes it]
const chkWhy = () => {
  const w = [],
    st = mapStale(),
    n = nChkBad();
  if (Math.abs(R.diff) >= 0.01) w.push([`Difference to CJI3 ${fmt2(R.diff)} – the register does not tie to CJI3`, 'checks']);
  if (META.unclassified)
    w.push([
      `${META.unclassified.toLocaleString('en-US')} line${META.unclassified === 1 ? ' has' : 's have'} no ${REG ? 'file' : 'bucket'}`,
      'map',
    ]);
  if (st)
    w.push([
      `${st.toLocaleString('en-US')} line${st === 1 ? ' was' : 's were'} sorted with older rules – the current rules put ${st === 1 ? 'it' : 'them'} ${REG ? 'differently' : 'in another bucket'}`,
      'rebuild',
    ]);
  if (n) w.push([`${n} check${n === 1 ? '' : 's'} to look at in All checks`, 'checks']);
  return w;
};
const chkBadge = () => {
  const why = chkWhy()
    .map((x) => x[0])
    .join(' · ');
  if (!(Math.abs(R.diff) < 0.01 && !META.unclassified && !mapStale())) return ['!', 'bad', why];
  const n = nChkBad();
  return n ? [String(n), 'bad', why] : ['✓', 'ok', 'Every line ties to CJI3 and every check is OK'];
};
// the SAP files kept in the data file: a CJI3 is needed to rebuild (a data file made before v3.4 has none)
const keptCji3 = () => !!DBF.db && dbBuildFiles(latestId()).some((f) => f.role !== 'replaced' && f.kind === 'cji3');
// the red line on top of 1 Update: why it is red and the button that fixes it
const chkWhyBar = () => {
  const w = chkWhy();
  if (!w.length) return '';
  const k = new Set(w.map((x) => x[1])),
    canRe = keptCji3(),
    bt =
      (k.has('rebuild') || k.has('map')) && !canRe
        ? DBF.db
          ? `<button class="pri" data-cwhy="pick">⇪ Pick all SAP files…</button><span class="help">your data file has no SAP files inside (made before v3.4) – pick CJI3, ZSCPRG01, ZSCSRV1, ZINTC1 (and MB52 if you use it) once</span>`
          : `<button class="pri" data-cwhy="pick">📂 Open your data file</button><span class="help">the fix uses the SAP files kept in your data file</span>`
        : k.has('rebuild')
          ? `<button class="pri" data-cwhy="rebuild">↻ Rebuild with the current rules</button><span class="help">uses the SAP files in your data file · your codes are kept · about 30 seconds</span>`
          : k.has('map')
            ? `<button data-cwhy="map">Open Mapping ›</button>`
            : `<button data-cwhy="checks">See All checks ›</button>`;
  return `<div class="cwhy" role="status"><b>Why Update is red:</b> ${w.map((x) => esc(x[0])).join(' · ')}${Math.abs(R.diff) < 0.01 ? ' <span class="help">(the totals still tie to CJI3)</span>' : ''}<span class="sp"></span>${bt}</div>`;
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cwhy]');
  if (!b) return;
  const a = b.dataset.cwhy;
  if (a === 'rebuild') updRebuild();
  else if (a === 'pick') {
    if (DBF.db) $('bAdd').click();
    else modGo('more');
  } else if (a === 'map') modGo('rules:g');
  else {
    ST.tab = 'chk';
    render();
  }
});
const checkTr = (rs) =>
  rs
    .map(([n, v, k, note]) => {
      const ok = k === 'abs' ? Math.abs(v) < 0.01 : k === 'zero' ? v === 0 : null;
      return `<tr><td>${esc(n)}</td><td>${typeof v === 'number' && k !== 'zero' && Math.abs(v) >= 100 ? (Number.isInteger(v) ? v.toLocaleString('en-US') : fmt2(v)) : v}</td><td style="text-align:center">${ok === null ? '<span class="inf">info</span>' : ok ? '<span class="okc">OK</span>' : '<span class="chk">CHECK</span>'}</td><td style="text-align:left;color:#555">${esc(note)}</td></tr>`;
    })
    .join('');
function renderChecks() {
  const rows = checkRows(),
    tr = checkTr;
  const hd = '<tr><th>Check</th><th>Value</th><th>Status</th><th style="text-align:left">What it means</th></tr>',
    rec = rows.filter((x) => x[2] !== 'info'),
    cod = rows.filter((x) => x[2] === 'info' && /not fully coded/.test(x[0])),
    inf = rows.filter((x) => x[2] === 'info' && !cod.includes(x)),
    bad = rec.filter(checkBad).length;
  // the coding progress is on the 2 Code tabs (each bucket, what is left) – not repeated here
  $('chk').innerHTML =
    `<div class="panel"><h2>Reconciliation<span class="note">${bad ? `<b style="color:#9B2C2C">${bad} to look at</b>` : 'every check reads OK'}</span></h2><table class="s fxt" data-fx="chk1">${hd}${tr(rec)}</table></div>
   <div class="panel"><h2>Information<span class="note">what the build found – nothing to fix</span></h2><table class="s fxt" data-fx="chk3">${hd}${tr(inf)}</table></div>`;
  fxScan($('chk'));
}
