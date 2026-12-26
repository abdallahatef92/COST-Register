// =====================================================================================  state: cut date, VAT, codes, line overrides, undo
const LSK = 'cost-register:' + META.project + ':' + (META.buildId || META.built),
  OVR = Object.assign({}, L.ovr);
const ST = {
  cby: { ...(META.cbyState || {}) }, // coded by hand (owner, 12 Dec 2026): '<bucket>|<item key>' → the date you typed it
  own: { ...((META.typedIn || {}).own || {}) },
  roll: (META.typedIn || {}).roll === true, // month preview: earlier years as one Previous years block
  ownSet: { ...((META.typedIn || {}).ownSet || {}) },
  ownGl: [],
  indgl: null, // your indirect list (GL → cost element); null = the built-in one
  tfiles: META.tfState ? JSON.parse(JSON.stringify(META.tfState)) : null, // team files sent and read back (05-zz-month.js)
  indOff: !!META.indOffState,
  log: (META.logState || []).slice(-3000),
  crules: { ...(META.cruleState || {}) },
  pk: (META.pkState || []).map((x) => ({ ...x })),
  pkTick: new Set(),
  depx: META.depState || { mode: 'none', pick: [] },
  cdx: META.cdState || { mode: 'none', pick: [] }, // client deductions counted as cost: none (default, as before) · all · pick (months)
  uns: META.unsState || { mode: 'none', pick: [] },
  unsc: META.unscState || { mode: 'none', pick: [] },
  unsView: 'o',
  rules: (META.rules || []).map((r) => ({ ...r })),
  resx: {}, // Reports › Resources: items left out of the group rate ('<bucket>:<item key>' → 1)
  resmap: {}, // Reports › Resources: actual group → budget group ('M|M0302' → 'M|M0303', '-' = not a resource)
  wbsc: { ...((META.typedIn || {}).wbsc || {}) }, // codes per WBS rule (Mapping rules › WBS rules): 'WBS|GL name' → { pkg, mnl, ce }
  xbk: -1,
  glMode: 'ce',
  cut: META.cut,
  vat: (META.typedIn || {}).vat || META.vat.mode || 'Exclude VAT',
  vatFrom: (META.typedIn || {}).vatFrom || META.vat.from || '',
  tab: 'cod',
  grpSel: {},
  bk: Math.max(0, MATI),
  sub: 'pkg',
  pkView: 'alloc',
  pmMode: 'Amount',
};
let undo = [],
  redo = [];
function logIt(label, n) {
  const x = { at: new Date().toISOString(), label: String(label), n, cut: ST.cut };
  if (SUI && typeof teamRoleName === 'function') {
    x.role = teamRoleName(); // steps preview: who changed it (the role picked on the chip) and in which part
    const p = ST.tab === 'cod' || ST.tab === 'lines' ? STP_PARTS[stpPart(ST.bk)] : teamPart();
    if (p) x.part = p.n;
  }
  ST.log.push(x);
  if (ST.log.length > 3000) ST.log.splice(0, ST.log.length - 3000);
} // the change log: kept with your codes and exported
// changes not yet saved to a file (Save codes or Export Excel) – kept across reloads, warned about before closing
let DIRTY = 0;
try {
  DIRTY = +localStorage.getItem(LSK + ':dirty') || 0;
} catch (e) {
  /* none */
}
const setDirty = (n) => {
  DIRTY = n;
  try {
    localStorage.setItem(LSK + ':dirty', String(n));
  } catch (e) {
    /* none */
  }
};
addEventListener('beforeunload', (e) => {
  if (DIRTY > 0 && !(MUI && !DBF.db)) {
    e.preventDefault();
    e.returnValue = '';
  }
});
// a change: {t:'item', bi, ii, f, v} or {t:'line', i, f, v}  (v undefined = remove override)
function getC(c) {
  if (c.t === 'bx' || c.t === 'bd') return budGet(c);
  if (c.t === 'own') return ST.own[c.k];
  if (c.t === 'ownset') return ST.ownSet[c.k];
  if (c.t === 'cby') return ST.cby[c.k];
  if (c.t === 'owngl') return JSON.stringify(ST.ownGl);
  if (c.t === 'indgl') return JSON.stringify(ST.indgl || null);
  if (c.t === 'wbsc') return JSON.stringify(ST.wbsc || {});
  if (c.t === 'resmap') return JSON.stringify(ST.resmap || {});
  if (c.t === 'resx') return JSON.stringify(ST.resx || {});
  if (c.t === 'uns') return JSON.stringify(ST.uns);
  if (c.t === 'unsc') return JSON.stringify(ST.unsc);
  if (c.t === 'depx') return JSON.stringify(ST.depx);
  if (c.t === 'cdx') return JSON.stringify(ST.cdx);
  if (c.t === 'item') return BK[c.bi].items[c.ii][c.f];
  const o = OVR[L.id[c.i]];
  return o ? o[c.f] : undefined;
}
function setC(c, v) {
  if (c.t === 'bx' || c.t === 'bd') return budSet(c, v);
  if (c.t === 'cby') {
    if (v === undefined) delete ST.cby[c.k];
    else ST.cby[c.k] = v;
    return;
  }
  if (c.t === 'ownset') {
    if (v === undefined) delete ST.ownSet[c.k];
    else ST.ownSet[c.k] = v;
    return;
  }
  if (c.t === 'owngl') {
    ST.ownGl = JSON.parse(v);
    return;
  }
  if (c.t === 'indgl') {
    ST.indgl = JSON.parse(v);
    return;
  }
  if (c.t === 'wbsc') {
    ST.wbsc = JSON.parse(v);
    return;
  }
  if (c.t === 'resmap') {
    ST.resmap = JSON.parse(v);
    return;
  }
  if (c.t === 'resx') {
    ST.resx = JSON.parse(v);
    return;
  }
  if (c.t === 'own') {
    if (v === undefined || v === null || v === '' || !(+v > 0)) delete ST.own[c.k];
    else ST.own[c.k] = +v;
    return;
  }
  if (c.t === 'uns') {
    ST.uns = JSON.parse(v);
    return;
  }
  if (c.t === 'unsc') {
    ST.unsc = JSON.parse(v);
    return;
  }
  if (c.t === 'depx') {
    ST.depx = JSON.parse(v);
    return;
  }
  if (c.t === 'cdx') {
    ST.cdx = JSON.parse(v);
    return;
  }
  if (c.t === 'item') {
    BK[c.bi].items[c.ii][c.f] = v;
    if (c.bi === CDI) {
      // the client-deduction codes live in ST.cdx too – the bucket comes and goes with counting (5.37)
      const cc = ST.cdx.codes || (ST.cdx.codes = {}),
        k = BK[c.bi].items[c.ii].k;
      (cc[k] || (cc[k] = {}))[c.f] = v;
    }
    return;
  }
  const id = L.id[c.i];
  const o = OVR[id] || (OVR[id] = {});
  if (v === undefined || v === null) delete o[c.f];
  else o[c.f] = v;
  if (!Object.keys(o).length) delete OVR[id];
}
// codes in one spelling: a known code keeps its own (Indirect, Sponsorship, SF-02 …), anything else in capitals – sf-02 → SF-02
const CODEF = new Set(['pkg', 'mnl', 'ce', 'div']);
let KNOWN = null;
const canon = (f, v) => {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (!t) return t;
  if (!KNOWN) {
    KNOWN = new Map();
    [IND_PKG, ...Object.keys(PS_NAMES)].forEach((k) => KNOWN.set(k.toLowerCase(), k));
  }
  return KNOWN.get(t.toLowerCase()) || t.toUpperCase();
};
const canonCh = (c) => ((c.t === 'item' || c.t === 'line') && CODEF.has(c.f) && typeof c.v === 'string' ? { ...c, v: canon(c.f, c.v) } : c);
// the same for your lists in the PKG summary (PKG names, cost element names, the codes in the groups)
function canonCfg() {
  const c = ST.psg;
  if (!c) return;
  const re = (o, fn) => {
    if (!o) return o;
    const n = {};
    Object.entries(o).forEach(([k, v]) => {
      const k2 = fn(k);
      n[k2] = n[k2] && n[k2].n ? n[k2] : v;
    });
    return n;
  };
  c.pkgs = re(c.pkgs, (k) => canon('pkg', k));
  c.ces = re(c.ces, (k) => {
    const i = k.indexOf('|');
    return i < 0 ? canon('ce', k) : canon('pkg', k.slice(0, i)) + '|' + canon('ce', k.slice(i + 1));
  });
  ['direct', 'indirect'].forEach((s) =>
    (c[s] || []).forEach((g) => {
      g.c = [...new Set(g.c.map((x) => canon(s === 'direct' ? 'pkg' : 'ce', x)))];
    })
  );
}
// rows you code while a filter is on stay in the list (marked) until the filter changes – see renderTable
const PIN = { it: new Set(), ln: new Set(), sig: null, shown: new Set() };
// the pins hold while the page and its filters stay the same
function pinSync() {
  const S0 = vs(),
    sig = JSON.stringify([ST.tab, ST.bk, ST.next, ST.xpPage, ST.sub, S0.q, S0.st, S0.f]);
  if (sig !== PIN.sig) {
    PIN.sig = sig;
    PIN.it.clear();
    PIN.ln.clear();
  }
}
const pinIt = (it) => PIN.it.has(it.bi + ':' + it.ii);
function change(list, label) {
  list = list.map(canonCh);
  // a code typed, pasted or picked in the table: remember the item was coded by hand, and when (Undo takes it back with the code)
  if (HANDCH && !AS.boot) {
    const d = new Date().toISOString().slice(0, 10),
      ks = new Set(
        list
          .filter((c) => c.t === 'item' && ['pkg', 'mnl', 'ce'].includes(c.f) && c.v)
          .map((c) => BK[c.bi].id + '|' + BK[c.bi].items[c.ii].k)
      );
    ks.forEach((k) => list.push({ t: 'cby', k, v: d }));
  }
  const newPk = AS.boot
    ? ''
    : (list.find((c) => c.f === 'pkg' && c.v && !isIndPkg(c.v) && !pkgLabel(c.v) && !(R.pkgs || []).includes(c.v)) || {}).v;
  if (newPk) setTimeout(() => pkAsk(newPk), 50); // a new PKG with no name: ask for it
  const rec = list.map((c) => ({ ...c, old: getC(c) })).filter((c) => c.old !== c.v);
  if (!rec.length) return;
  rec.forEach((c) => setC(c, c.v));
  rec.forEach((c) => {
    if (c.t === 'item') PIN.it.add(c.bi + ':' + c.ii);
    else if (c.t === 'line') PIN.ln.add(c.i);
  });
  undo.push({ rec, label });
  redo = [];
  setDirty(DIRTY + 1);
  logIt(label, rec.length);
  if (!AS.boot) asAsk(); // waits until you stop typing (5.39)
  after(label + ' · ' + rec.length + ' change' + (rec.length > 1 ? 's' : ''));
}
// HANDCH: true while an event in the code table (or its code list) is being handled – its changes are "by hand"
let HANDCH = false;
['keydown', 'change', 'paste', 'click', 'mousedown'].forEach((t) =>
  document.addEventListener(
    t,
    (e) => {
      const el = e.target && e.target.closest ? e.target : null;
      if (!el || !((['cod', 'lines'].includes(ST.tab) && el.closest('#tb')) || el.closest('#pkl'))) return;
      HANDCH = true;
      setTimeout(() => (HANDCH = false), 0);
    },
    true
  )
);
function doUndo() {
  const u = undo.pop();
  if (!u) return;
  u.rec.forEach((c) => setC(c, c.old));
  redo.push(u);
  setDirty(DIRTY + 1);
  logIt('Undone: ' + u.label, u.rec.length);
  if ($('pkask')) $('pkask').hidden = true; // a "name the new PKG" question raised by the change goes with it
  after('Undone: ' + u.label);
}
function doRedo() {
  const u = redo.pop();
  if (!u) return;
  u.rec.forEach((c) => setC(c, c.v));
  undo.push(u);
  setDirty(DIRTY + 1);
  logIt('Redone: ' + u.label, u.rec.length);
  after('Redone: ' + u.label);
}
function after(msg) {
  persist();
  compute();
  render();
  if (msg && !(typeof AS !== 'undefined' && AS.boot)) toast(msg); // an automatic fill on opening stays quiet (it is in the Changes log)
}
function snapshot() {
  const codes = {};
  BK.forEach((b) => {
    codes[b.id] = {};
    b.items.forEach((it) => {
      codes[b.id][it.k] = { pkg: it.pkg, mnl: it.mnl, ce: it.ce, inc: it.inc, ...(isSub(it.bi) ? { div: it.div } : {}) };
    });
  });
  return {
    project: META.project,
    cut: ST.cut,
    vat: ST.vat,
    vatFrom: ST.vatFrom,
    at: new Date().toISOString(),
    tool: '__VER__',
    codes,
    lines: OVR,
    rules: ST.rules,
    wbsc: ST.wbsc,
    resmap: ST.resmap,
    resx: ST.resx,
    rlist: ST.rlist || null, // a newer Resource List you read (Mapping › Resource List)
    res: ST.res || null, // the resource budget read from the ZSDPS (Reports › Resources)
    uns: ST.uns,
    unsc: ST.unsc,
    depx: ST.depx,
    cdx: ST.cdx,
    pk: ST.pk,
    crules: ST.crules,
    log: ST.log,
    psg: ST.psg || null,
    indOff: ST.indOff,
    own: ST.own,
    roll: ST.roll,
    ownSet: ST.ownSet,
    cby: ST.cby,
    ownGl: ST.ownGl,
    indgl: ST.indgl || null, // your indirect list (Mapping rules › 2)
    bud: ST.bud || null, // Budget: the cost report read, the progress and the typed figures
    bdone: ST.bdone || null,
    ...(ST.xlBack ? { xlBack: ST.xlBack } : {}), // steps preview: the last live register read back – what changed where (22-topbar-live-export.js)
    ...(ST.team ? { team: ST.team } : {}), // steps preview: each part's Done for the cut (05-zz-steps-team.js)
    bx: ST.bx || null,
    ...(ST.tfiles ? { tfiles: ST.tfiles } : {}),
    budMaps: ST.budMaps || null, // Budget: the columns you matched, per cost report layout
  };
}
function setSaved(t) {
  $('saved').textContent = t;
  $('bSave').title = 'Save all codes (and line overrides) as a small file · ' + t;
}
function persist() {
  asSoon();
  try {
    localStorage.setItem(LSK, JSON.stringify(snapshot()));
    setSaved('Saved in this browser ' + new Date().toLocaleTimeString());
  } catch (e) {
    setSaved('Not saved here – use Save codes');
  }
}
