'use strict';
// Browser entry of the register engine: SAP files in (ArrayBuffers), app data out. Bundled by tools/build-app.js.
const { prepare } = require('../src/prepare');
const { toAppData } = require('../src/appdata');
const { BUCKETS } = require('../src/model');
const { sniff, sniffInfo, KINDS } = require('../src/sniff');
const { zipFiles } = require('../src/lean');
const { FILES, teamData, teamBooks } = require('../src/teamfiles');
const { readTeamFile, toPrev } = require('../src/teamread');
const { reportBook } = require('../src/report');
const { addLinks } = require('../src/links');
const { addHistory, historyCodes, teamOver } = require('../src/history');
const { readCji3 } = require('../src/cji3');
const { wbsProject } = require('../src/io');
const { divOfService } = require('../src/codes');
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
// the SAP files of the register read once for the team files and the report (about 30 s), then kept while files, cut and rules stay
let kept = null;
function teamP(files, codes, cut) {
  const key = JSON.stringify([
    cut,
    codes.rules || [],
    Object.entries(files).map(([k, v]) => [k, [].concat(v).map((f) => f.name + ':' + f.data.length)]),
  ]);
  const prev = prevFromJson(codes);
  if (!kept || kept.key !== key) kept = { key, P: prepare({ ...files, project: '', cut, prevObj: prev }) };
  setCodes(kept.P, prev);
  kept.P.roll = codes.roll === true; // earlier years as one Previous years block
  return kept.P;
}
// Adjust as the screen has it: lines added that are not in CJI3 yet, lines taken out, amounts changed (your rate, VAT)
const adjSets = (a) => (a ? { add: new Set(a.add), out: new Set(a.out), set: new Map(a.set) } : null);
// the months a CJI3 / ZINTC1 / ZSCPRG01 file covers (to tell which old file a new one replaces)
function peek(f, kind) {
  const ym = (d) => String(d || '').slice(0, 7);
  if (kind === 'cji3') {
    // + the cost per month, to tell a part download (fewer WBS) from a full one
    const c = require('../src/cji3').readCji3([f]),
      x = c.files[0],
      cov = {};
    Object.entries(c.cov).forEach(([m, v]) => {
      cov[m] = v.amt;
    });
    // + each line's id and amount: to count new lines and duplicates, and to tell an old file whose every line is in a new one (5.44)
    const ids = new Map();
    c.lines.forEach((l) => ids.set(l.id, [Math.round(l.amt * 100), l.ym, l.ce[0] !== '4'])); // [amount in cents, posting month, cost (not revenue 4xxxxxxx)]
    const proj = new Map(); // project code → [lines, cost]: one register is for one project
    c.lines.forEach((l) => {
      const k = wbsProject(l.wbs);
      if (!k) return;
      const p = proj.get(k) || proj.set(k, [0, 0]).get(k);
      p[0]++;
      if (l.ce[0] !== '4') p[1] += l.amt;
    });
    return {
      first: ym(x.first),
      last: ym(x.last),
      lastDate: x.last,
      rows: x.lines,
      ids,
      cov,
      wbs: require('../src/datalog').cjiWbs(c.lines),
      projects: [...proj].map(([k, v]) => [k, v[0], Math.round(v[1])]).sort((a, b) => b[1] - a[1]),
    };
  }
  if (kind === 'zintc1') {
    const x = require('../src/zintc1').readZint([f]).files[0];
    return { first: x.first, last: x.last };
  }
  if (kind === 'zscprg01') {
    const x = require('../src/subcontract').readProg([f]).files[0];
    return { first: ym(x.first), last: ym(x.last) };
  }
  return { first: '', last: '' };
}
globalThis.Engine = {
  peek(f, kind) {
    try {
      return peek(f, kind);
    } catch (e) {
      return { first: '', last: '', err: String(e.message || e) };
    }
  },
  KINDS,
  sniff(f) {
    try {
      return sniff(f);
    } catch (e) {
      return 'ignore';
    }
  },
  sniffInfo(f) {
    try {
      return sniffInfo(f);
    } catch (e) {
      return { kind: 'ignore', proj: '' };
    }
  },
  build(files, opts = {}) {
    // files: { cji3, mb52, zscprg01, zscsrv1, prev } each { name, data }; team = last month's team files
    const o = { project: opts.project || '', ...files, step: opts.step, log: opts.log, ...(opts.rules ? { rules: opts.rules } : {}) };
    if (files.prev && /\.json$/i.test(files.prev.name)) {
      o.prevObj = prevFromJson(JSON.parse(new TextDecoder().decode(files.prev.data)));
      delete o.prev;
    }
    const tfiles = o.prevObj && o.prevObj.tfiles,
      cby = o.prevObj && o.prevObj.cby,
      cdx = o.prevObj && o.prevObj.cdx,
      typedIn = o.prevObj && o.prevObj.typedIn;
    const report = !!(o.prevObj && files.prev && files.prev.report);
    if (report) o.prevObj.fromReport = true;
    if (files.team && files.team.length) {
      o.prevObj = mergePrev(o.prevObj, toPrev(files.team.map(readTeamFile)));
      delete o.team;
    }
    const data = toAppData(prepare(o), o);
    if (tfiles) data.META.tfState = tfiles;
    if (cby) data.META.cbyState = cby;
    if (cdx) data.META.cdState = cdx;
    if (report) Object.assign(data.META, { fromReport: true, typedIn }); // the owner's rates, the VAT choice and the WBS rule codes
    if (files.team && files.team.length) data.META.teamIn = files.team.length;
    return data;
  },
  // the five team files and the combined report, from the SAP files of the register and the codes on screen
  FILES: FILES.map(({ id, name, buckets }) => ({ id, name, buckets })),
  readTeam: (f) => readTeamFile(f),
  teamBooks(ExcelJS, files, codes, cut, ids, adj, hint) {
    return teamBooks(ExcelJS, Object.assign(teamP(files, codes, cut), { adj: adjSets(adj) }), { ids, lean: true, hint });
  },
  // slim: for a download only – the Data rows are written as text and are not in the workbook for the screen (src/lean.js)
  // link { hint }: the codes come live from the source files in the same folder (out.links: their names)
  report(ExcelJS, files, codes, cut, reads, adj, slim, link) {
    const P = Object.assign(teamP(files, codes, cut), { adj: adjSets(adj) });
    const only = onlyCji3(files);
    const out = reportBook(ExcelJS, teamData(P), P, { reads, roll: P.roll, lean: !!slim, only, link: only ? null : link });
    if (!only) addHistory(out.wb, readCji3(files.cji3).lines, codes);
    return out;
  },
  addLinks: (buf, names) => addLinks(buf, names),
  // several files as one ZIP: the pieces of it, for a Blob
  zip: (files) => zipFiles(files),
  // the codes a Cost Report carries, as a codes file; null when the file is not one
  reportCodes(f) {
    const c = historyCodes(f);
    return c && new TextEncoder().encode(JSON.stringify(c));
  },
};

// the CJI3 is the only SAP file: there is nothing to make source files from
const onlyCji3 = (files) => Object.keys(files).every((k) => k === 'cji3' || !(files[k] || []).length);

// ---------------------------------------------------------------- the jobs of app/js/24-worker.js: plain data in, plain data out
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const JOBS = {
  // one file as it is added: what it is, the codes of a Cost Report, the months of a CJI3
  read([f, months]) {
    const si = Engine.sniffInfo(f);
    return { si, codes: si.summary ? Engine.reportCodes(f) : null, span: months && si.kind === 'cji3' ? Engine.peek(f, 'cji3') : null };
  },
  build: ([files, opts]) => Engine.build(files, opts),
  // the source files (ids) and / or the Cost Register: made, written and let go one after the other; one file, or a ZIP
  async files([o], step, hand) {
    const X = globalThis.ExcelJS,
      made = [],
      only = onlyCji3(o.files),
      ids = only ? [] : o.ids,
      hint = new Map(), // the row of each line on its source file's Data sheet
      total = ids.length + (o.report || only ? 1 : 0);
    const one = async (i, name, make) => {
      const at = (x) => 0.12 + (0.83 * (i + x)) / total,
        which = total > 1 ? `File ${i + 1} of ${total}: ${name}` : name;
      step(`${which} – filling the sheets`, at(0));
      let b = make();
      step(`${which} – writing the Excel file`, at(0.5));
      let data = await b.wb.xlsx.writeBuffer();
      if (b.links && b.links.length) data = await Engine.addLinks(data, b.links);
      if (b.free) b.free();
      b = null;
      const file = { name, data: new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength) };
      if (o.each)
        hand(file); // saved into a folder: each file goes to the page as soon as it is made, and is not kept here
      else made.push(file);
    };
    step('Reading the CJI3 and splitting it', 0.05);
    if (ids.length) {
      const books = Engine.teamBooks(X, o.files, o.codes, o.cut, ids, o.adj, hint);
      for (let i = 0; i < books.length; i++) await one(i, books[i].fileName, () => books[i]);
    }
    if (o.report || only)
      await one(ids.length, o.reportName, () => Engine.report(X, o.files, o.codes, o.cut, o.reads, o.adj, true, { hint }));
    if (o.each) return { count: total };
    if (total === 1) return { name: made[0].name, blob: new Blob([made[0].data], { type: XLSX_TYPE }) };
    step('Packing them into one ZIP', 0.96);
    return { name: o.zipName, blob: new Blob(Engine.zip(made), { type: 'application/zip' }) };
  },
};
Engine.jobs = JOBS;
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  const fail = (e) => postMessage({ err: String((e && (e.message || e)) || 'out of memory') });
  addEventListener('unhandledrejection', (e) => fail(e.reason)); // a failure inside the Excel library, where no one is waiting
  addEventListener('message', async ({ data: { job, args } }) => {
    try {
      const hand = (file) => {
        // the bytes are handed over, not copied
        const d = file.data.byteLength === file.data.buffer.byteLength ? file.data : file.data.slice();
        postMessage({ file: { name: file.name, data: d } }, [d.buffer]);
      };
      postMessage({ ok: await JOBS[job](args, (...s) => postMessage({ step: s }), hand) });
    } catch (e) {
      fail(e);
    }
  });
}
