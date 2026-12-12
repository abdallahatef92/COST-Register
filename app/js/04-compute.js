// =====================================================================================  the engine: everything from the lines, the codes and the cut date (no formulas)
let OB0 = 0;
for (let i = 0; i < N; i++) if (L.d[i] && (!OB0 || L.d[i] < OB0)) OB0 = L.d[i];
const isOB = (i) => S[L.ty[i]] === 'UE' && (/^OB\b/i.test(S[L.hdr[i]] || '') || L.d[i] === OB0),
  OBTAG = '<span class="obt" title="Opening balance (UE) – stays in this bucket until it is reallocated in SAP">OB</span>';
const R = {};
globalThis.R = R;
globalThis.__ST = ST;
globalThis.__BK = BK;
globalThis.__OVR = () => OVR; // the line codes typed over (tests)
globalThis.__D = { L, S, N }; // results of compute() (also readable from the browser console)
const SRC = L.src.map((x) => S[x]);
// codes per WBS (Mapping rules › WBS rules): a code on a WBS row wins over the item's code, line by line, live;
// a line you typed over yourself (SAP transaction lines) keeps yours. WBC[i] = { pkg?, mnl?, ce? } or undefined.
const WBPAY = ['Salaries', 'Wages', 'Bonus'];
let WBC = [];
// the lines one WBS row catches: 'WBS|PAY' = a built-in payroll WBS (Salaries · Wages · Bonus); 'WBS|GL name' = your rule
const wbcRule = (k) => {
  const [w, cen] = k.split('|');
  return cen === 'PAY' ? null : ST.rules.find((r) => (r.wbs || '') === w && (r.cen || '') === cen && !r.ce && !r.type) || null;
};
function wbcLines(k) {
  const [w, cen] = k.split('|'),
    idx = [];
  if (cen === 'PAY') {
    for (let i = 0; i < N; i++) if (S[L.wbs[i]] === w && WBPAY.includes(S[L.cen[i]])) idx.push(i);
    return idx;
  }
  const r = wbcRule(k);
  if (r && r.wbs) for (let i = 0; i < N; i++) if (ruleMatch(r, i)) idx.push(i);
  return idx;
}
function wbcBuild() {
  WBC = new Array(N);
  const ks = Object.keys(ST.wbsc || {}).filter((k) => {
    const c = ST.wbsc[k];
    return c && (c.pkg || c.mnl || c.ce);
  });
  // your rules first (in their order), then the built-in payroll rows; the first row that codes a line wins
  ks.sort((a, b) => (a.endsWith('|PAY') ? 1 : 0) - (b.endsWith('|PAY') ? 1 : 0));
  ks.forEach((k) => {
    const c = ST.wbsc[k],
      o = {};
    ['pkg', 'mnl', 'ce'].forEach((f) => c[f] && (o[f] = c[f]));
    wbcLines(k).forEach((i) => {
      if (!WBC[i]) WBC[i] = o;
    });
  });
}
// a line's own codes: your typing on the line, then the WBS codes (both over the item's codes)
const lnO = (i) => {
  const w = WBC[i],
    o = OVR[L.id[i]];
  return w ? (o ? { ...w, ...o } : w) : o;
};
globalThis.__WB = { lnO: (i) => lnO(i), change: (l, t) => change(l, t), undo: () => doUndo() }; // for the checks (test/run.js)
// owner-supplied: yes when you said Yes for the material; else no when you said No, or a rule takes out the line's SAP cost element (GL)
const ownOn = (i) => {
  if (!isOwn(i)) return false;
  const s = ST.ownSet[BK[L.b[i]].items[L.it[i]].k];
  return s === 'yes' || (s !== 'no' && !ST.ownGl.includes(S[L.ce[i]]));
};
// the source of a counted line in Expenses: CJI3, or an adjustment that is the whole line (owner material at your rate, not yet in CJI3)
const ADJK = {
  vat: 'VAT in',
  own: 'Owner material',
  ord: 'Order not yet settled',
  cert: 'Pending subcontractor invoice',
  exc: 'Excluded',
  dep: 'Depreciation out',
  cd: 'Client deduction',
};
const adjKind = (i) =>
  UNS[i] ? (L.b[i] === SUBI ? ADJK.cert : ADJK.ord) : HASOWN && ownOn(i) && ST.own[BK[L.b[i]].items[L.it[i]].k] > 0 ? ADJK.own : '';
// the 'Client deductions' bucket is in BK while some months are counted; the codes come from ST.cdx.codes
function cdSync() {
  if (!HASCD) return;
  const want = ST.cdx.mode === 'all' || (ST.cdx.mode === 'pick' && (ST.cdx.pick || []).length > 0),
    has = BK.length > CDI;
  if (want && !has) BK.push(CDB);
  else if (!want && has) {
    BK.pop();
    if (ST.bk === CDI) ST.bk = Math.max(0, MATI);
    if (ST.sumBk === CDI) ST.sumBk = null;
  }
  const cc = ST.cdx.codes || {};
  CDB.items.forEach((it) => {
    const c = cc[it.k];
    if (c) ['pkg', 'mnl', 'ce', 'inc'].forEach((f) => c[f] !== undefined && (it[f] = c[f]));
  });
}
function compute() {
  cdSync();
  wbcBuild();
  const cutI = +ST.cut.replace(/-/g, ''),
    fromI = ST.vatFrom ? +ST.vatFrom.replace(/-/g, '') : 0,
    rep = PER.indexOf(monLab(ST.cut));
  R.rep = rep;
  R.repLab = monLab(ST.cut);
  R.cutI = cutI;
  const per = (R.per = new Int16Array(N)),
    amt = (R.amt = new Float64Array(N)),
    vin = (R.vin = new Float64Array(N));
  let openVin = 0,
    offRow = -1,
    ownIn = 0;
  for (let i = 0; i < N; i++) {
    const m = L.m[i];
    per[i] = m === 0 ? 0 : m < 0 || !L.d[i] || L.d[i] > cutI ? NP - 1 : m;
    let v = 0;
    if (L.b[i] === SUBI) {
      if (L.vat[i] === -1) offRow = i;
      else if (L.vat[i] && (SRC[i] === 'Certificate' || SRC[i] === 'Opening certificate')) {
        v =
          ST.vat === 'Include VAT'
            ? L.vat[i]
            : ST.vat === 'Include VAT before date'
              ? (L.cd[i] ? fromI && L.cd[i] < fromI : SRC[i] === 'Opening certificate')
                ? L.vat[i]
                : 0
              : 0;
        if (SRC[i] === 'Opening certificate') openVin += v;
      }
    }
    vin[i] = v;
    amt[i] = L.amt[i] + v;
    if (HASOWN && ownOn(i)) {
      const rt = ST.own[BK[L.b[i]].items[L.it[i]].k];
      if (rt > 0) {
        amt[i] = L.qty[i] * rt;
        ownIn += amt[i];
      }
    } // owner-supplied material, valued at your rate
  }
  if (offRow >= 0) {
    vin[offRow] = -openVin;
    amt[offRow] = L.amt[offRow] - openVin;
  }
  // effective codes per line + aggregates per item
  const ek = (R.ek = new Array(N));
  R.hand = new Uint8Array(N);
  R.wbc = new Uint8Array(N); // 1 = the line has codes from its WBS (Mapping rules › WBS rules)
  R.inc = new Uint8Array(N);
  BK.forEach((b) =>
    b.items.forEach((it) => {
      it.p = new Float64Array(NP);
      it.q = new Float64Array(NP);
      it.exc = 0;
      it.n = 0;
      it.nh = 0;
      it.nw = 0;
      it.ua = null;
      it.da = null;
    })
  );
  R.bkP = BK.map(() => new Float64Array(NP));
  R.bkExc = BK.map(() => 0);
  R.bkUns = BK.map(() => 0);
  R.vatIn = 0;
  R.unsIn = 0;
  R.unsExc = 0;
  R.unsMk = { o: new Map(), c: new Map() };
  R.unsInK = { o: 0, c: 0 };
  R.unsExcK = { o: 0, c: 0 };
  R.depExc = 0;
  R.depM = new Map();
  const dpk = new Set(ST.depx.pick || []),
    depOff = (k) => ST.depx.mode === 'all' || (ST.depx.mode === 'pick' && dpk.has(k)),
    // one cost element in one month (key 'month|item', owner 12 Dec 2026: "per item, line over line")
    depOffL = (k, ik) => depOff(k) || (ST.depx.mode === 'pick' && dpk.has(k + '|' + ik));
  R.depOff = depOff;
  R.depOffL = depOffL;
  const pkK = { o: new Set(ST.uns.pick || []), c: new Set(ST.unsc.pick || []) },
    stK = { o: ST.uns, c: ST.unsc },
    mStart = (k) => {
      const [mn, yy] = PER[+k].split('-');
      return (2000 + +yy) * 10000 + (MON.indexOf(mn) + 1) * 100 + 1;
    },
    cutM = Math.floor(cutI / 100) * 100 + 1, // the first day of the cut month
    // 'Add all': orders up to the month before the cut month (ZINTC1 settles the cut month itself at month end), certificates up to the cut date
    keyOnK = (v, k) =>
      stK[v].mode === 'cut'
        ? k !== 'a' && (v === 'o' ? mStart(k) < cutM : mStart(k) <= cutI)
        : stK[v].mode === 'pick'
          ? pkK[v].has(String(k))
          : false;
  R.keyOnK = keyOnK;
  // the pivot on Data adjustment: a line's keys from the top – month › bucket › order (orders) or month › type of works ›
  // subcontractor › certificate › service (certificates). A tick at any level is one key; a line counts when any of its keys is ticked.
  const ORDL = L.ord || [];
  const unsPath = (v, i, k) => {
    const it = BK[L.b[i]].items[L.it[i]];
    if (v === 'o') {
      const g = BK[L.b[i]].id,
        o = S[ORDL[i]] || itemCode(it);
      return [k, k + '|' + g, k + '|' + g + '|' + o, 'L:' + L.id[i]];
    }
    const g = it.vals[0] || '(no type of works)',
      o = S[L.sup[i]] || '(no subcontractor)',
      c = S[L.cert[i]] || '(no certificate)',
      p3 = k + '|' + g + '|' + o + '|' + c;
    return [k, k + '|' + g, k + '|' + g + '|' + o, p3, p3 + '|' + itemCode(it)];
  };
  R.unsPath = unsPath;
  // 'Add all' on the subcontractor invoices takes the approved certificates only (owner, 5.26); a not-approved one you tick yourself
  const keyOnL = (v, i, k) =>
    stK[v].mode === 'pick' ? unsPath(v, i, k).some((x) => pkK[v].has(x)) : keyOnK(v, k) && !(v === 'c' && SRC[i] === 'Not approved');
  R.keyOnL = keyOnL;
  R.exp = new Map();
  R.expPo = new Map();
  R.exps = new Map();
  R.expPoS = new Map();
  for (let i = 0; i < N; i++) {
    const b = L.b[i],
      it = BK[b].items[L.it[i]],
      ov = OVR[L.id[i]],
      o = lnO(i),
      hv = (f) => (ov && ov[f] !== undefined ? ov[f] : it[f]);
    const pkg = o && o.pkg !== undefined ? o.pkg : it.pkg,
      mnl = o && o.mnl !== undefined ? o.mnl : it.mnl,
      ce = o && o.ce !== undefined ? o.ce : it.ce,
      inc = o && o.inc !== undefined ? o.inc : it.inc;
    const hand = !!ov && ((hv('pkg') !== it.pkg && b !== SUBI) || hv('mnl') !== it.mnl || hv('ce') !== it.ce); // a subcontractor package set per PO is not hand-coding
    R.hand[i] = hand ? 1 : 0;
    R.wbc[i] = WBC[i] ? 1 : 0;
    it.n++;
    if (hand) it.nh++;
    if (WBC[i] && codeF(b).every((f) => ({ pkg, mnl, ce })[f])) it.nw++; // coded by its WBS
    if (UNS[i]) {
      // not yet in CJI3 (ZINTC1 order charge 'o' / subcontractor certificate 'c'): counted only when its month is switched on (Unsettled tab) and not excluded
      const v = b === SUBI ? 'c' : 'o',
        k = L.m[i] > 0 ? String(L.m[i]) : 'a',
        on = keyOnL(v, i, k) && inc !== 'No';
      let e = R.unsMk[v].get(k);
      if (!e) R.unsMk[v].set(k, (e = { all: 0, on: 0 }));
      e.all += amt[i];
      if (on) e.on += amt[i];
      if (!it.ua) it.ua = new Map();
      it.ua.set(k, (it.ua.get(k) || 0) + amt[i]);
      if (!on) {
        it.exc += amt[i];
        R.inc[i] = 0;
        R.unsExc += amt[i];
        R.unsExcK[v] += amt[i];
        continue;
      }
      R.unsIn += amt[i];
      R.unsInK[v] += amt[i];
      R.bkUns[b] += amt[i];
    } else if (b === DEPI) {
      // depreciation in CJI3: the Depreciation tab can take whole months out (shown on the Summary as its own line)
      const k = L.m[i] >= 0 ? String(L.m[i]) : 'a';
      let e = R.depM.get(k);
      if (!e) R.depM.set(k, (e = { all: 0, off: 0 }));
      e.all += amt[i];
      if (!it.da) it.da = new Map();
      it.da.set(k, (it.da.get(k) || 0) + amt[i]);
      if (depOffL(k, it.k)) {
        e.off += amt[i];
        it.exc += amt[i];
        R.inc[i] = 0;
        R.depExc += amt[i];
        continue;
      }
      if (inc === 'No') {
        it.exc += amt[i];
        R.inc[i] = 0;
        R.bkExc[b] += amt[i];
        continue;
      }
    } else if (inc === 'No') {
      it.exc += amt[i];
      R.inc[i] = 0;
      R.bkExc[b] += amt[i];
      continue;
    }
    R.inc[i] = 1;
    const p = per[i];
    it.p[p] += amt[i];
    it.q[p] += L.qty[i];
    R.bkP[b][p] += amt[i];
    R.vatIn += vin[i];
    // Expenses: one row per item + codes + source – CJI3 (the pure CJI3 amount) and each adjustment on its own row, in the line's month
    const put = (M, MP, k, src, a, q) => {
      let e = M.get(k);
      if (!e) M.set(k, (e = { b, ii: L.it[i], pkg, mnl, ce, hand, src, p: new Float64Array(NP), q: new Float64Array(NP) }));
      if (!e.po && b !== SUBI && S[L.po[i]]) e.po = S[L.po[i]]; // an internal order: its order number in the PO column
      e.p[p] += a;
      e.q[p] += q;
      if (hand) e.hand = true;
      if (b === SUBI) {
        const po = S[L.po[i]] || '(no PO)',
          k2 = k + '\u0001' + po;
        let f = MP.get(k2);
        if (!f)
          MP.set(
            k2,
            (f = { b, ii: L.it[i], pkg, mnl, ce, hand, src, po, sup: S[L.sup[i]] || '', p: new Float64Array(NP), q: new Float64Array(NP) })
          );
        f.p[p] += a;
        f.q[p] += q;
        if (hand) f.hand = true;
      }
    }; // Expenses per month: one row per PO
    const k0 = b + '\u0001' + L.it[i] + '\u0001' + pkg + '\u0001' + mnl + '\u0001' + ce;
    put(R.exp, R.expPo, k0, '', amt[i], L.qty[i]); // item + codes (reports, Excel register)
    const add = (src, a, q) => put(R.exps, R.expPoS, k0 + '\u0001' + src, src, a, q); // Expenses pages: + the source
    const ak = adjKind(i);
    if (ak) add(ak, amt[i], L.qty[i]);
    else {
      add('CJI3', amt[i] - vin[i], L.qty[i]);
      if (vin[i]) add('VAT in', vin[i], 0);
    }
  }
  // client deductions (REV, not 4xxxxxxx): kept with revenue unless counted on Data adjustment › Client deductions – then they
  // are the items of the bucket 'Client deductions' (one per GL), in To date, Expenses and the reports like any coded item
  const cpk = new Set(ST.cdx.pick || []),
    cdOn = (k) => ST.cdx.mode === 'all' || (ST.cdx.mode === 'pick' && cpk.has(k)),
    // one GL in one month counted (key 'month|GL', owner 12 Dec 2026: per item, as depreciation)
    cdOnL = (k, gl) => cdOn(k) || (ST.cdx.mode === 'pick' && cpk.has(k + '|' + gl));
  R.cdOn = cdOn;
  R.cdOnL = cdOnL;
  R.cdM = new Map(); // month key › { all, on }
  R.cdG = new Map(); // GL › { name, gl, m: Map(month key › amount) }
  let cdOut = 0;
  if (HASCD) {
    if (BK.length <= CDI)
      CDB.items.forEach((it) => {
        it.p = new Float64Array(NP);
        it.q = new Float64Array(NP);
        it.exc = 0;
        it.n = 0;
        it.nh = 0;
        it.nw = 0;
      });
    const byK = new Map(CDB.items.map((it) => [it.k, it]));
    for (const x of REV) {
      if (x[3]) continue;
      const k = x[1] >= 0 ? String(x[1]) : 'a',
        p = x[1] === 0 ? 0 : x[1] < 0 || !x[0] || x[0] > cutI ? NP - 1 : x[1],
        gk = S[x[4]] + '\u0001' + S[x[5]];
      let e = R.cdM.get(k);
      if (!e) R.cdM.set(k, (e = { all: 0, on: 0 }));
      e.all += x[2];
      let g = R.cdG.get(gk);
      if (!g) R.cdG.set(gk, (g = { gl: S[x[4]] || '', name: S[x[5]] || '', m: new Map() }));
      g.m.set(k, (g.m.get(k) || 0) + x[2]);
      if (!cdOnL(k, S[x[4]] || '') || BK.length <= CDI) {
        cdOut += x[2];
        continue;
      }
      e.on += x[2];
      const it = byK.get('CD:' + S[x[4]]);
      it.n++;
      if (it.inc === 'No') {
        it.exc += x[2];
        R.bkExc[CDI] += x[2];
        continue;
      }
      it.p[p] += x[2];
      R.bkP[CDI][p] += x[2];
      const { pkg, mnl, ce } = it,
        k0 = CDI + '\u0001' + it.ii + '\u0001' + pkg + '\u0001' + mnl + '\u0001' + ce;
      [
        [R.exp, k0, ''],
        [R.exps, k0 + '\u0001CJI3', 'CJI3'],
      ].forEach(([M, kk, src]) => {
        let r = M.get(kk);
        if (!r) M.set(kk, (r = { b: CDI, ii: it.ii, pkg, mnl, ce, hand: false, src, p: new Float64Array(NP), q: new Float64Array(NP) }));
        r.p[p] += x[2];
      });
    }
  }
  const td = (arr) => {
    let s = 0;
    for (let p = 0; p < NP - 1; p++) s += arr[p];
    return s;
  };
  BK.forEach((b) =>
    b.items.forEach((it) => {
      it.td = r2(td(it.p));
      it.tm = rep > 0 ? r2(it.p[rep]) : 0;
      it.qtd = td(it.q);
      it.pe = r2(it.p[NP - 1]);
    })
  );
  R.tot = new Float64Array(NP);
  R.bkP.forEach((a) =>
    a.forEach((v, p) => {
      R.tot[p] += v;
    })
  );
  R.toDate = r2(td(R.tot));
  R.thisM = rep > 0 ? r2(R.tot[rep]) : 0;
  R.pend = r2(R.tot[NP - 1]);
  R.excl = r2(R.bkExc.reduce((s, v) => s + v, 0));
  R.rev4 = 0;
  R.cd = 0;
  R.revPend = 0;
  for (const [d, m, a, is4] of REV) {
    const p = m === 0 ? 0 : m < 0 || !d || d > cutI ? NP - 1 : m;
    if (p === NP - 1) {
      R.revPend += -a;
      continue;
    }
    if (is4) R.rev4 += -a;
    else R.cd += a;
  }
  // client deductions to the cut, by GL (name + number) – shown on the Summary
  R.cdBy = new Map();
  for (const x of REV) {
    const p = x[1] === 0 ? 0 : x[1] < 0 || !x[0] || x[0] > cutI ? NP - 1 : x[1];
    if (x[3] || p === NP - 1) continue;
    const k = S[x[5]] + ' ' + S[x[4]];
    R.cdBy.set(k, (R.cdBy.get(k) || 0) + x[2]);
  }
  R.cdAll = REV.filter((x) => !x[3]).reduce((s, x) => s + x[2], 0);
  R.cdOut = r2(cdOut); // not counted: kept with revenue, in the CJI3 total
  R.cdIn = r2(R.cdAll - R.cdOut); // counted as cost (the bucket 'Client deductions')
  R.cdP = BK.length > CDI && CDI >= 0 ? R.bkP[CDI] : new Float64Array(NP);
  R.cdInCut = r2(td(R.cdP)); // counted up to the cut date
  R.unsIn = r2(R.unsIn);
  R.unsExc = r2(R.unsExc);
  R.depExc = r2(R.depExc);
  R.ownIn = r2(ownIn);
  R.diff = r2(META.cost - R.toDate - R.pend - R.excl - R.depExc - R.cdOut + R.vatIn + R.unsIn + R.ownIn);
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  monLab = (iso) => MON[+iso.slice(5, 7) - 1] + '-' + iso.slice(2, 4);
