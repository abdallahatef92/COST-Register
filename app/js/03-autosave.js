// =====================================================================================  Auto-save: the codes go to a file the user chose once (Chrome / Edge); the file is linked per project, so next month's build finds it
const AS = { h: null, st: 'none', at: '', asked: false, ready: false, t: 0, ok: typeof window.showSaveFilePicker === 'function' }; // st: none | ok | perm | err
const asKey = () => 'codesFile:' + META.project,
  asName = () => (AS.h && AS.h.name) || META.project + '_codes.json';
async function asWrite() {
  if (DBF.db) return dbSave();
  if (!AS.h || AS.st !== 'ok') return;
  try {
    const w = await AS.h.createWritable();
    await w.write(JSON.stringify(snapshot()));
    await w.close();
    AS.at = new Date().toTimeString().slice(0, 5);
    setDirty(0);
  } catch (e) {
    AS.st = 'perm';
  }
  renderStatus();
  navBadges();
}
const asSoon = () => {
  if (DBF.db) {
    if (DBF.ro) return;
    clearTimeout(DBF.t);
    DBF.t = setTimeout(dbSave, 1200);
    return;
  }
  if (!AS.h || AS.st !== 'ok') return;
  clearTimeout(AS.t);
  AS.t = setTimeout(asWrite, 800);
};
async function asPick() {
  // create the data file (needs a click); this build and the codes go into it
  if (!DBF.db) {
    if (!(await dbPickCreate(META.project))) return;
    DBF.cur = await dbAddBuild(DATA, '__VER__');
    dbFillLines();
    await dbSave();
    render();
    toast(
      DBF.h ? 'Data file ' + DBF.name + ' – every change is saved to it' : 'Data file ready – this browser downloads it (Save data file)'
    );
    return;
  }
  if (!AS.ok) {
    $('bSave').click();
    return;
  }
  try {
    AS.h = await window.showSaveFilePicker({
      suggestedName: META.project + '_codes.json',
      types: [{ description: 'Codes file', accept: { 'application/json': ['.json'] } }],
    });
  } catch (e) {
    return;
  } // cancelled
  AS.st = 'ok';
  try {
    await idbSet(asKey(), AS.h);
  } catch (e) {
    /* kept for this session only */
  }
  await asWrite();
  toast('Auto-save on: every change goes to ' + asName());
}
async function asAllow() {
  if (DBF.pendH) return dbConnect();
  if (DBF.db && DBF.h) {
    try {
      if ((await DBF.h.requestPermission({ mode: 'readwrite' })) === 'granted') await dbSave();
    } catch (e) {
      /* none */
    }
    renderStatus();
    return;
  }
  if (!AS.h) return asPick();
  try {
    const p = await AS.h.requestPermission({ mode: 'readwrite' });
    if (p === 'granted') {
      AS.st = 'ok';
      await asWrite();
    }
  } catch (e) {
    AS.st = 'err';
  }
  renderStatus();
}
// the Tool opens: find the linked file; when it holds newer codes than this browser (e.g. next month's build), load them
async function asStart() {
  if (DBF.db) return dbStart();
  if (DBF.pendH) return dbWait();
  let h = null;
  try {
    h = await idbGet(asKey());
  } catch (e) {
    /* none */
  }
  AS.ready = true;
  if (!h || !h.queryPermission) {
    renderStatus();
    return;
  }
  AS.h = h;
  let p = 'prompt';
  try {
    p = await h.queryPermission({ mode: 'readwrite' });
  } catch (e) {
    /* ask */
  }
  AS.st = p === 'granted' ? 'ok' : 'perm';
  if (AS.st === 'ok') {
    try {
      const f = JSON.parse(await (await h.getFile()).text());
      let loc = null;
      try {
        loc = JSON.parse(localStorage.getItem(LSK) || 'null');
      } catch (e) {
        /* none */
      }
      if (f && f.codes && (!f.project || f.project === META.project) && (!AS.locAt || (f.at || '') > AS.locAt)) {
        const n = applySnap(f, true);
        undo = [];
        redo = [];
        persist();
        compute();
        render();
        toast('Codes of ' + n + ' items loaded from ' + asName());
      }
    } catch (e) {
      /* an empty / new file */
    }
  }
  renderStatus();
}
// the first coding of a session, with no file linked yet: ask – calmly (owner, 5.39). A small bar at the bottom right, shown only
// after 30 s without typing, never while a cell is being edited and never over another question; "Not now" = quiet for 50 changes.
const ASK_IDLE = () => (typeof window.__ASK_IDLE === 'number' ? window.__ASK_IDLE : 30000),
  ASK_QUIET = 50;
// another question or panel is open: the data-file question waits for it
const asBusy = () =>
  !!document.querySelector(
    '#updm:not([hidden]), #pkask:not([hidden]), #pkl:not([hidden]), .fpop:not([hidden]), #pop.show, #mjob:not([hidden]), .bmd, #drawer.open, #gloss:not([hidden])'
  );
function asAsk() {
  if (MUI) return; // month: no data file – the Cost Report carries the history
  if (!AS.ready || AS.h || AS.asked || DBF.db || DBF.pendH || $('asm')) return;
  if (AS.quiet && DIRTY < AS.quiet) return; // "Not now": quiet for the next 50 changes
  clearTimeout(AS.askT);
  AS.askT = setTimeout(function wait() {
    if (AS.h || DBF.db || DBF.pendH || $('asm')) return;
    if (asBusy()) {
      AS.askT = setTimeout(wait, Math.min(ASK_IDLE(), 5000) || 300);
      return;
    }
    AS.askT = 0;
    asShow();
  }, ASK_IDLE());
}
// typing anywhere starts the quiet time again: the question comes only once you stop
document.addEventListener(
  'keydown',
  () => {
    if (AS.askT && !$('asm')) asAsk();
  },
  true
);
function asShow() {
  AS.asked = true;
  const m = document.createElement('div');
  m.className = 'asm asbar';
  m.id = 'asm';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-label', 'Keep your work in a data file?');
  m.innerHTML = `<div class="bx"><h3>Keep your work in a data file?</h3><div class="d">Your changes are only in this browser now. A data file keeps your codes, the update history and the checks on your computer: <b>${esc(META.project)}_register.db</b>.</div>
    <div class="bt"><button class="pri" id="asPick">Create data file…</button><button id="asLater">Not now</button><span class="q">ask again after ${ASK_QUIET} more changes</span></div></div>`;
  document.body.appendChild(m);
  $('asLater').onclick = () => {
    m.remove();
    AS.asked = false;
    AS.quiet = DIRTY + ASK_QUIET;
  };
  $('asPick').onclick = () => {
    m.remove();
    asPick();
  };
}
function applySnap(s, replaceLines) {
  let n = 0;
  BK.forEach((b) => {
    const m = s.codes && s.codes[b.id];
    if (!m) return;
    b.items.forEach((it) => {
      const c = m[it.k];
      if (!c) return;
      n++;
      ['pkg', 'mnl', 'ce', 'inc', 'div'].forEach((f) => {
        if (c[f] !== undefined && (f !== 'div' || isSub(it.bi))) it[f] = c[f];
      });
    });
  });
  if (s.lines && replaceLines) {
    for (const k of Object.keys(OVR)) delete OVR[k];
    Object.assign(OVR, s.lines);
  }
  if (Array.isArray(s.rules)) ST.rules = s.rules.map((r) => ({ ...r }));
  ST.wbsc = s.wbsc && typeof s.wbsc === 'object' ? JSON.parse(JSON.stringify(s.wbsc)) : {};
  if (s.uns && s.uns.mode) ST.uns = { mode: s.uns.mode, pick: (s.uns.pick || []).map(String) };
  if (s.unsc && s.unsc.mode) ST.unsc = { mode: s.unsc.mode, pick: (s.unsc.pick || []).map(String) };
  if (Array.isArray(s.pk)) ST.pk = s.pk.map((x) => ({ c: String(x.c), n: x.n || '' }));
  if (s.cdx && s.cdx.mode) ST.cdx = { mode: s.cdx.mode, pick: (s.cdx.pick || []).map(String), codes: s.cdx.codes || {} };
  if (s.depx && s.depx.mode) ST.depx = { mode: s.depx.mode, pick: (s.depx.pick || []).map(String) };
  if (s.crules && typeof s.crules === 'object') ST.crules = { ...ST.crules, ...s.crules };
  if (Array.isArray(s.log) && s.log.length >= ST.log.length) ST.log = s.log.slice(-3000);
  if (s.xlBack && typeof s.xlBack === 'object') ST.xlBack = s.xlBack; // steps preview: the last live register read back
  if (s.team && typeof s.team === 'object') ST.team = { done: s.team.done || {}, chk: s.team.chk || {} }; // steps preview
  if (s.psg && Array.isArray(s.psg.direct)) ST.psg = s.psg;
  if (s.indOff !== undefined) ST.indOff = !!s.indOff;
  if (s.own && typeof s.own === 'object') ST.own = { ...s.own };
  if (s.ownSet && typeof s.ownSet === 'object') ST.ownSet = { ...s.ownSet };
  if (s.cby && typeof s.cby === 'object') ST.cby = { ...s.cby };
  if (Array.isArray(s.ownGl)) ST.ownGl = s.ownGl.map(String);
  if (s.indgl && typeof s.indgl === 'object') ST.indgl = { ...s.indgl };
  if (s.tfiles && typeof s.tfiles === 'object') ST.tfiles = s.tfiles;
  if (s.bud && Array.isArray(s.bud.res)) ST.bud = s.bud;
  if (s.res && Array.isArray(s.res.r)) ST.res = s.res;
  ST.resmap = s.resmap && typeof s.resmap === 'object' ? { ...s.resmap } : {};
  ST.resx = s.resx && typeof s.resx === 'object' ? { ...s.resx } : {};
  ST.rlist = s.rlist && s.rlist.d ? s.rlist : null;
  if (typeof rlApply === 'function') rlApply();
  if (s.bdone && typeof s.bdone === 'object') ST.bdone = s.bdone;
  if (s.bx && typeof s.bx === 'object') ST.bx = s.bx;
  if (s.budMaps && typeof s.budMaps === 'object') ST.budMaps = s.budMaps;
  return n;
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(LSK) || 'null');
    AS.locAt = (s && s.at) || '';
    if (!s) return;
    applySnap(s, true);
    if (s.cut && META.cuts.includes(s.cut) && (typeof CUTS === 'undefined' || CUTS.includes(s.cut))) ST.cut = s.cut;
    if (s.vat) {
      ST.vat = s.vat;
      ST.vatFrom = s.vatFrom || '';
    }
    setSaved('Restored ' + new Date(s.at).toLocaleString());
  } catch (e) {}
}
