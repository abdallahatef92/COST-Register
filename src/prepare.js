'use strict';
const { buildModel } = require('./model');
const { classify, classifyOne } = require('./rules');
const { readCji3 } = require('./cji3');
// most frequent project code in the WBS elements: I-SUTH.IN-05-2 → SUTH (falls back to the part before the first dot)
const projectOf = (lines) => {
  const m = new Map();
  for (const l of lines) {
    const w = String(l.wbs || '').trim();
    if (!w) continue;
    const k = ((w.match(/^[A-Z]-([A-Z0-9]+)/i) || [])[1] || w.split(/[.\-]/)[0]).toUpperCase();
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Project';
};
const { readGroups } = require('./groups');
const { readPrev } = require('./prev');
const SC = require('./subcontract');
const ZI = require('./zintc1');
const { r2 } = require('./util');

// everything up to the model (no Excel): also used by the HTML app generator
const NO_ORDER_GA = 'Equipment, fleet, housing – not an order';
function prepare(opts) {
  const t0 = Date.now(),
    log = opts.log || (() => {}),
    step = opts.step || (() => {});
  step('Reading CJI3');
  const cji = readCji3(opts.cji3);
  if (!opts.project) opts.project = projectOf(cji.lines); // the project code from the WBS elements (I-SUTH.01 → SUTH), never hard coded
  log(
    `CJI3: ${cji.files.length} file(s), ${cji.lines.length} lines (${cji.dropped} found in more than one file, ${cji.conflicts.length} conflicts), ${cji.subtotals} subtotal rows skipped`
  );
  const dupes = cji.within; // the same key twice inside one file
  step('Last report');
  const prev = opts.prevObj || readPrev(opts.prev),
    rules = opts.rules || (prev && prev.rules) || [];
  const zyPaired = classify(cji.lines, rules);
  if (rules.length) log(`Your rules: ${rules.length}`);
  step('Material groups (MB52)');
  const groups = readGroups({ me2n: opts.me2n, mb52: opts.mb52 });
  log(`Material groups: ${groups.map.size} materials (ME2N ${groups.src.me2n}, MB52 ${groups.src.mb52})`);
  const costAll = r2(cji.lines.filter((l) => l.ce[0] !== '4').reduce((x, l) => x + l.amt, 0));
  let lines = cji.lines,
    subRes = null,
    serv = null,
    prog = null,
    Z = null;
  const vm = String(opts.vat || 'exclude').toLowerCase(),
    vatOpt = {
      mode:
        vm.startsWith('before') || vm.includes('before')
          ? 'Include VAT before date'
          : vm.startsWith('incl')
            ? 'Include VAT'
            : 'Exclude VAT',
      from: opts.vatfrom || '',
    };
  if (vatOpt.mode === 'Include VAT before date' && !vatOpt.from) throw new Error('--vat before needs --vatfrom yyyy-mm-dd');
  opts.vatOpt = vatOpt;
  if (opts.zscprg01) {
    step('Certificates (ZSCPRG01, ZSCSRV1)');
    prog = SC.readProg(opts.zscprg01);
    serv = opts.zscsrv1 ? SC.readServ(opts.zscsrv1) : null;
    // the newer ZSCPRG01 carries unit, type of works and a PO description: it fills what ZSCSRV1 does not give (or all of it, without ZSCSRV1)
    if (prog.serv) {
      if (!serv) serv = prog.serv;
      else
        for (const k of ['unit', 'poType', 'poTitle', 'poSup']) for (const [a, b] of prog.serv[k]) if (!serv[k].has(a)) serv[k].set(a, b);
    }
    const ceNames = new Map(cji.lines.map((l) => [l.ce, l.cen]));
    subRes = SC.buildSubcontractor(
      cji.lines.filter((l) => l.bucket === 'Subcontractor'),
      prog,
      serv,
      ceNames,
      vatOpt,
      // subcontractor lines your rules moved to another bucket: their invoices go with them
      cji.lines.filter((l) => l.rule === 'yours' && l.bucket !== 'Subcontractor' && classifyOne(l)[0] === 'Subcontractor')
    );
    lines = cji.lines.filter((l) => l.bucket !== 'Subcontractor').concat(subRes.lines);
    const st = subRes.stats;
    log(
      `Subcontractor: ${prog.lines.length} certificate lines; ${st.docs} of ${st.cjiDocs} CJI3 documents explained; certificates ${st.certPosted}; opening ${st.openRep} (CJI3 ${st.cjiOpen}, difference ${st.openDiff}); ${st.docAdjN} documents differ by 1 EGP or more (${st.docAdj}), ${st.roundN} by cents; ${st.cjiOnlyN} CJI3-only lines`
    );
  }
  // ZSCD04: subcontractor deductions per PO – information on the PO register, the cost does not change
  const ded = opts.zscd04 && [].concat(opts.zscd04).filter(Boolean).length ? require('./zscd04').readDed(opts.zscd04) : null;
  if (ded) log(`ZSCD04: ${ded.files.length} file(s), ${ded.pos} POs with deductions (not in cost)`);
  let dedRes = null;
  let zRes = null;
  if (opts.zintc1 && [].concat(opts.zintc1).filter(Boolean).length) {
    step('Order charges (ZINTC1)');
    Z = ZI.readZint(opts.zintc1);
    const lastYm = lines
      .map((l) => l.ym)
      .filter(Boolean)
      .sort()
      .pop();
    zRes = ZI.applyZint(lines, Z, { lastYm });
    lines = opts.unsettled === false ? zRes.lines.filter((l) => !l.uns) : zRes.lines;
    const zs = zRes.stats;
    log(
      `ZINTC1: ${Z.files.length} file(s), ${Z.rows.length} rows, ${zs.orders} orders (${zs.ordersSettled} settled in CJI3); CJI3 settlements ${zs.cjiSettle}, explained ${zs.explained}; differences ${zs.adjN} (${zs.adj}), rounding ${zs.roundN} (${zs.round}); CJI3-only ${zs.cjiOnlyN} (${zs.cjiOnly}); not yet settled ${zs.unsN} rows (${zs.uns}, of which after the CJI3 data ${zs.unsAfter})${opts.unsettled === false ? ' – left out' : ''}`
    );
  }
  // Equipment / fuel, Fleet and House rent are the internal-order settlements: a CJI3 line there without an order goes to G&A
  // (owner, 5.19) – your own rules are kept; the order shows in the PO column
  const ORDB = ['Equipment / fuel', 'Fleet / transportation', 'House rent'];
  let noOrd = 0;
  for (const l of lines) {
    if (!ORDB.includes(l.bucket)) continue;
    if (l.order) {
      if (!l.po) l.po = l.order;
    } else if (l.rule !== 'yours' && !l.uns) {
      l.fromBucket = l.bucket;
      l.bucket = 'G&A';
      l.sub = NO_ORDER_GA;
      noOrd++;
    }
  }
  if (ded) {
    dedRes = require('./zscd04').dedDetail(lines, ded);
    log(`ZSCD04: ${dedRes.n} CJI3 subcontractor-deduction lines by PO, ${dedRes.none} without ZSCD04 detail`);
  }
  if (noOrd) log(`${noOrd} Equipment / Fleet / House rent lines without an internal order → G&A · ${NO_ORDER_GA}`);
  for (const l of lines)
    if (l.bucket === 'Material')
      l.issue = l.amt === 0 && l.qty === 0 ? 'No value' : l.amt < 0 || l.qty < 0 ? 'Return' : l.amt === 0 ? 'No value' : 'Issue';
  if (prev) log(`Last report: ${prev.items} coded items, ${prev.typed} typed-over lines carried over`);
  const monthEnd = (iso) => {
    const [y, m] = iso.split('-');
    return new Date(Date.UTC(+y, +m, 0)).toISOString().slice(0, 10);
  };
  const lastDate = lines
    .filter((l) => !l.uns)
    .map((l) => l.date)
    .filter(Boolean)
    .sort()
    .pop(); // unsettled ZINTC1 charges never move the cut date
  const model = buildModel(lines, { groups: groups.map, prev, cut: monthEnd(opts.cut || lastDate) });
  log(`Cut date ${model.cut} (report month ${model.reportLabel})`);
  return {
    t0,
    log,
    project: opts.project,
    cji,
    dupes,
    zyPaired,
    groups,
    costAll,
    lines,
    subRes,
    zRes,
    serv,
    prog,
    ded,
    Z,
    vatOpt,
    prev,
    model,
    lastDate,
    monthEnd,
    rules,
  };
}

module.exports = {
  NO_ORDER_GA,
  prepare,
};
