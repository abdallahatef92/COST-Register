'use strict';
// Browser entry of the register engine: SAP files in (ArrayBuffers), app data out. Bundled by tools/build-app.js.
const { prepare } = require('../src/prepare');
const { toAppData } = require('../src/appdata');
const { sniff, sniffInfo, KINDS } = require('../src/sniff');
const { zipFiles } = require('../src/lean');
const { FILES, teamData, teamBooks } = require('../src/teamfiles');
const { readTeamFile, toPrev } = require('../src/teamread');
const { reportBook } = require('../src/report');
const { addHistory, historyCodes } = require('../src/history');
const { prevFromJson, mergePrev, setCodes } = require('../src/codesfile');
const { readCji3 } = require('../src/cji3');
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
    return {
      first: ym(x.first),
      last: ym(x.last),
      lastDate: x.last,
      rows: x.lines,
      ids,
      cov,
      wbs: require('../src/datalog').cjiWbs(c.lines),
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
  teamBooks(ExcelJS, files, codes, cut, ids, adj) {
    return teamBooks(ExcelJS, Object.assign(teamP(files, codes, cut), { adj: adjSets(adj) }), { ids, lean: true });
  },
  // slim: for a download only – the Data rows are written as text and are not in the workbook for the screen (src/lean.js)
  report(ExcelJS, files, codes, cut, reads, adj, slim) {
    const P = Object.assign(teamP(files, codes, cut), { adj: adjSets(adj) });
    const out = reportBook(ExcelJS, teamData(P), P, { reads, roll: P.roll, lean: !!slim });
    addHistory(out.wb, readCji3(files.cji3).lines, codes);
    return out;
  },
  // several files as one ZIP: the pieces of it, for a Blob
  zip: (files) => zipFiles(files),
  // the codes a Cost Report carries, as a codes file; null when the file is not one
  reportCodes(f) {
    const c = historyCodes(f);
    return c && new TextEncoder().encode(JSON.stringify(c));
  },
};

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
  async files([o], step) {
    const X = globalThis.ExcelJS,
      made = [],
      total = o.ids.length + (o.report ? 1 : 0);
    const one = async (i, name, make) => {
      const at = (x) => 0.12 + (0.83 * (i + x)) / total,
        which = total > 1 ? `File ${i + 1} of ${total}: ${name}` : name;
      step(`${which} – filling the sheets`, at(0));
      let b = make();
      step(`${which} – writing the Excel file`, at(0.5));
      const data = await b.wb.xlsx.writeBuffer();
      if (b.free) b.free();
      b = null;
      made.push({ name, data: new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength) });
    };
    step('Reading the CJI3 and splitting it', 0.05);
    if (o.ids.length) {
      const books = Engine.teamBooks(X, o.files, o.codes, o.cut, o.ids, o.adj);
      for (let i = 0; i < books.length; i++) await one(i, books[i].fileName, () => books[i]);
    }
    if (o.report) await one(o.ids.length, o.reportName, () => Engine.report(X, o.files, o.codes, o.cut, o.reads, o.adj, true));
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
      postMessage({ ok: await JOBS[job](args, (...s) => postMessage({ step: s })) });
    } catch (e) {
      fail(e);
    }
  });
}
