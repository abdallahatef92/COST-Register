'use strict';
// The codes of a register as a plain file (JSON): read as "last report", joined with coded files, put on a prepared register.
// Used by the Tool (app/engine-entry.js) and by the Cost Register page (app/steps/worker.js).
const { BUCKETS } = require('./model');
const { teamOver } = require('./history');
const { divOfService } = require('./codes');
// a saved codes file (JSON from the app) as "last report": same shape as readPrev()
function prevFromJson(s) {
  const coding = new Map(),
    lines = new Map(Object.entries(s.lines || {}));
  let items = 0;
  for (const [b, m] of Object.entries(s.codes || {})) {
    const mm = new Map();
    for (const [k, c] of Object.entries(m)) {
      mm.set(k, { pkg: c.pkg || '', mnl: c.mnl || '', ce: c.ce || '', inc: c.inc || '', ...(c.div !== undefined ? { div: c.div } : {}) });
      items++;
    }
    coding.set(b, mm);
  }
  const names = { pkg: {}, ce: {} },
    psg = s.psg || {},
    nm = (o, c, n) => n && (o[c] = n);
  Object.entries(psg.names || {}).forEach(([c, n]) => nm(names.pkg, c, n));
  (s.pk || []).forEach((x) => nm(names.pkg, x.c, x.n));
  Object.entries(psg.pkgs || {}).forEach(([c, x]) => nm(names.pkg, c, x && x.n));
  Object.entries(psg.ces || {}).forEach(([k, x]) => nm(names.ce, k.slice(k.indexOf('|') + 1), x && x.n));
  const tf = s.tfiles || {};
  Object.assign(names.pkg, (tf.names || {}).pkg);
  Object.assign(names.ce, (tf.names || {}).ce);
  return {
    coding,
    names,
    heads: (psg.indirect || []).length ? psg.indirect : null,
    indgl: s.indgl || null,
    tfiles: s.tfiles || null,
    over: new Map(BUCKETS.map((b) => [b.id, lines])),
    items,
    typed: lines.size,
    file: 'codes',
    cby: s.cby || null,
    cdx: s.cdx || null,
    typedIn: {
      roll: s.roll === true,
      own: s.own || {},
      ownSet: s.ownSet || {},
      wbsc: s.wbsc || {},
      vat: s.vat || '',
      vatFrom: s.vatFrom || '',
    },
    rules: s.rules || [],
    uns: s.uns || null,
    unsc: s.unsc || null,
    pk: s.pk || null,
    depx: s.depx || null,
    crules: s.crules || null,
    log: s.log || null,
  };
}
// last month's five team files added to the codes already there: what the codes have wins, the files fill the gaps
function mergePrev(base, team) {
  if (!base) return team;
  if (base.fromReport) return teamOver(base, team, BUCKETS[0].id);
  for (const [b, m] of team.coding) {
    const x = base.coding.get(b) || base.coding.set(b, new Map()).get(b);
    for (const [k, c] of m) {
      const y = x.get(k);
      if (!y) x.set(k, c);
      else for (const f of ['pkg', 'mnl', 'ce']) y[f] = y[f] || c[f];
    }
  }
  const lines = base.over.get(BUCKETS[0].id);
  for (const [id, c] of team.over.get(BUCKETS[0].id)) if (!lines.has(id)) lines.set(id, c);
  base.indgl = base.indgl || team.indgl;
  base.names = { pkg: { ...team.names.pkg, ...base.names.pkg }, ce: { ...team.names.ce, ...base.names.ce } };
  base.typed = lines.size;
  return base;
}
// the codes on screen onto a register already prepared (the same rule as src/model.js)
function setCodes(P, prev) {
  P.prev = prev;
  for (const b of P.model.buckets)
    for (const it of b.items) {
      const c = prev.coding.get(b.def.id) && prev.coding.get(b.def.id).get(it.key);
      it.pkg = c ? c.pkg : '';
      it.mnl = c && c.mnl ? c.mnl : b.def.mnl;
      it.ce = c ? c.ce : '';
      it.inc = c && c.inc ? c.inc : 'Yes';
      if (b.def.id === 'Subcontractor') it.div = c && c.div !== undefined ? c.div : divOfService(it.vals[1]);
    }
}
module.exports = { prevFromJson, mergePrev, setCodes };
