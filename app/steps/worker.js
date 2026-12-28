'use strict';
// The Cost Register page's worker: reads the SAP files, splits, adjusts, writes the Excel files. It keeps the files it has
// read, so nothing is read twice. The codes and choices belong to the page and come with every job – the worker can be
// thrown away and started again at any time.
const { prepare } = require('../../src/prepare');
const { sniffInfo } = require('../../src/sniff');
const { readCji3 } = require('../../src/cji3');
const { applyCodes } = require('../../src/codes');
const { classifyOne } = require('../../src/rules');
const { zipFiles } = require('../../src/lean');
const { FILES, teamData, teamBooks } = require('../../src/teamfiles');
const { readTeamFile, toPrev } = require('../../src/teamread');
const { reportBook } = require('../../src/report');
const { addHistory, historyCodes } = require('../../src/history');
const { prevFromJson, mergePrev, setCodes } = require('../../src/codesfile');
const { IND_GL, EQ_GL, CE_NAMES, isCharge, glMap } = require('../../src/indirect');
const { r2, ymLabel } = require('../../src/util');

const SUB = 'Subcontractor',
  DEP = 'Asset depreciation',
  XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const fileOf = new Map(FILES.flatMap((f) => f.buckets.map((b) => [b, f.id])));
const store = new Map(); // file id → { name, kind, data }
let teamIn = [], // coded files that came with the SAP files, before the first split
  P = null, // the register as prepared
  Pkey = '',
  T = null; // the files' figures of the last view

const dataErr = (e) => {
  const m = String((e && e.message) || e);
  return /password|encrypt/i.test(m)
    ? 'it is protected (a password or a sensitivity label). Open it in Excel, save it without protection, and add it again'
    : m;
};

// ---------------------------------------------------------------- reading
function read({ id, name, data }) {
  const f = { name, data };
  let si;
  try {
    si = sniffInfo(f);
  } catch (e) {
    throw new Error(dataErr(e));
  }
  const out = { kind: si.kind, proj: si.proj, summary: !!si.summary };
  if (si.kind === 'ignore' || si.kind === 'zsdps') return { ...out, kind: 'ignore' };
  if (si.kind === 'cji3') {
    const c = readCji3([f]),
      x = c.files[0];
    Object.assign(out, { n: x.lines, first: x.first, last: x.last, sum: x.sum, grand: x.grand });
    out.months = Object.keys(c.cov).sort();
    if (si.summary) out.codes = historyCodes(f);
  } else if (si.kind === 'prev' && /\.json$/i.test(name)) out.codes = JSON.parse(new TextDecoder().decode(data));
  store.set(id, { name, kind: si.kind, data });
  return out;
}
const drop = (ids) => ids.forEach((id) => store.delete(id));

// ---------------------------------------------------------------- the register from the files and the codes
function filesFor(ids) {
  const files = {};
  for (const id of ids) {
    const f = store.get(id);
    if (f) (files[f.kind] || (files[f.kind] = [])).push(f);
  }
  return files;
}
function ready(ids, codes, cut, firstTime) {
  const key = JSON.stringify([ids, cut, codes.rules || []]);
  let prev = prevFromJson(codes);
  if (P && key === Pkey && !firstTime) setCodes(P, prev);
  else {
    const { team, prev: old, ...files } = filesFor(ids);
    if (firstTime) {
      // a report of the older tool, then the coded files that came back late: only once, then they are part of the codes
      const book = (old || []).find((f) => !/\.json$/i.test(f.name));
      if (book) prev = mergePrev(require('../../src/prev').readPrev(book), prev);
      if (codes.at) prev.fromReport = true;
      teamIn = (team || []).map((f) => Object.assign(readTeamFile(f), { name: f.name }));
      if (teamIn.length) prev = mergePrev(prev, toPrev(teamIn));
    }
    P = prepare({ ...files, project: '', cut, prevObj: prev });
    Pkey = key;
  }
  P.roll = codes.roll === true;
  for (const b of P.model.buckets) {
    if (b.def.id === SUB) for (const it of b.items) if (it.div === 'INDIRECT') it.div = 'Indirect'; // one spelling, as the PKG
    applyCodes(b, P.prev.over);
  }
  return P;
}
// the codes as they now are, on top of what the page had (a code of an item that is not in these files is kept)
function snapshot(codes) {
  const items = { ...(codes.codes || {}) },
    lines = { ...(codes.lines || {}) };
  for (const [id, c] of (P.prev && P.prev.over.get(SUB)) || []) lines[id] = c;
  for (const b of P.model.buckets) {
    const m = (items[b.def.id] = { ...items[b.def.id] });
    for (const it of b.items)
      m[it.key] = {
        pkg: it.pkg || '',
        mnl: it.mnl || '',
        ce: it.ce || '',
        inc: it.inc || 'Yes',
        ...(b.def.id === SUB ? { div: it.div } : {}),
      };
  }
  const tf = codes.tfiles || {},
    names = (P.prev && P.prev.names) || { pkg: {}, ce: {} };
  return {
    ...codes,
    project: P.project,
    cut: P.model.cut,
    codes: items,
    lines,
    rules: P.rules || [],
    indgl: (P.prev && P.prev.indgl) || null,
    tfiles: { sent: {}, back: {}, ...tf, names },
  };
}

// ---------------------------------------------------------------- Adjust: what is added, taken out or valued
const monthNo = (l) => (l.open ? 0 : l.ym ? P.model.months.indexOf(l.ym) + 1 || -1 : -1);
const base = (l, bucket) => (bucket === SUB ? r2(l.net !== undefined ? l.net : l.amt) : l.amt);
// the keys a tick can have, from the month down to the one invoice or order (the same keys as the Tool, so old ticks are kept)
function pathOf(v, l, it, k) {
  if (v === 'o') return [k, `${k}|${l.bucket}`, `${k}|${l.bucket}|${l.order || it.vals[0]}`, 'L:' + l.id];
  const g = `${k}|${it.vals[0] || '(no type of works)'}`,
    s = `${g}|${l.sup || '(no subcontractor)'}`,
    c = `${s}|${l.cert || '(no certificate)'}`;
  return [k, g, s, c, `${c}|${it.vals[1]}`];
}
function adjust(codes) {
  const cut = P.model.cut,
    add = new Set(),
    out = new Set(),
    set = new Map(),
    vat = codes.vat || 'Exclude VAT',
    from = codes.vatFrom || '',
    mode = { c: codes.unsc || {}, o: codes.uns || {} },
    pick = { c: new Set(mode.c.pick), o: new Set(mode.o.pick) },
    dep = codes.depx || {},
    depPick = new Set(dep.pick),
    own = codes.own || {},
    ownSet = codes.ownSet || {};
  const docs = { c: new Map(), o: new Map() },
    depM = new Map(),
    ownI = new Map();
  let openVat = 0,
    offset = null;
  const amts = new Map();
  for (const b of P.model.buckets) {
    const id = b.def.id;
    for (const it of b.items)
      for (const l of it.lines) {
        let a = base(l, id);
        if (id === SUB) {
          if (l.offsetVat) offset = l;
          else if (l.vat && (l.source === 'Certificate' || l.source === 'Opening certificate')) {
            const open = l.source === 'Opening certificate',
              on = vat === 'Include VAT' || (vat === 'Include VAT before date' && (l.cdate ? !!from && l.cdate < from : open));
            if (on) a += l.vat;
            if (on && open) openVat += l.vat;
          }
        }
        // quantity only: the owner's material, valued at your rate
        if (Math.abs(base(l, id)) < 0.005 && Math.abs(l.qty || 0) > 1e-9) {
          let o = ownI.get(it.key);
          if (!o)
            ownI.set(
              it.key,
              (o = { k: it.key, name: it.vals.slice(0, 3).filter(Boolean).join(' · '), unit: l.unit || '', qty: 0, amt: 0 })
            );
          if (l.per !== 'Pending') o.qty += l.qty;
          const rate = own[it.key] > 0 && ownSet[it.key] !== 'no' ? own[it.key] : 0;
          if (rate) {
            a = l.qty * rate;
            if (l.per !== 'Pending') o.amt += a;
          }
        }
        amts.set(l, a);
      }
  }
  if (offset) amts.set(offset, base(offset, SUB) - openVat);
  for (const b of P.model.buckets) {
    const id = b.def.id;
    for (const it of b.items)
      for (const l of it.lines) {
        const m = monthNo(l),
          a = amts.get(l);
        if (l.uns) {
          const v = id === SUB ? 'c' : 'o',
            k = m > 0 ? String(m) : 'a',
            path = pathOf(v, { ...l, bucket: id }, it, k),
            notOk = l.source === 'Not approved',
            on =
              l.inc !== 'No' &&
              (mode[v].mode === 'cut'
                ? k !== 'a' && P.model.months[m - 1] <= cut.slice(0, 7) && !notOk
                : mode[v].mode === 'pick' && path.some((x) => pick[v].has(x))),
            key = path[v === 'c' ? 3 : 2];
          let d = docs[v].get(key);
          if (!d)
            docs[v].set(
              key,
              (d = {
                key,
                ym: m > 0 ? P.model.months[m - 1] : '',
                group: v === 'c' ? it.vals[0] || '(no type of works)' : id,
                doc: v === 'c' ? l.cert || '(no number)' : l.order || '',
                who: (v === 'c' ? l.sup : l.orderName) || '',
                notOk: false,
                late: l.per === 'Pending', // after the cut date: listed, cannot be added yet
                amt: 0,
                on: 0,
              })
            );
          d.amt += a;
          d.notOk = d.notOk || notOk;
          if (on) {
            if (!d.late) d.on += a;
            add.add(l.id);
          } else continue;
        } else {
          if (id === DEP) {
            const k = m >= 0 ? String(m) : 'a',
              off = dep.mode === 'all' || (dep.mode === 'pick' && (depPick.has(k) || depPick.has(k + '|' + it.key)));
            const d = depM.get(k) || depM.set(k, { k, ym: m > 0 ? P.model.months[m - 1] : '', amt: 0, off: 0 }).get(k);
            d.amt += a;
            if (off) d.off += a;
            if (off) {
              out.add(l.id);
              continue;
            }
          }
          if (l.inc === 'No') {
            out.add(l.id);
            continue;
          }
        }
        if (Math.abs(a - base(l, id)) > 0.004) set.set(l.id, a);
      }
  }
  const list = (m) =>
    [...m.values()]
      .map((d) => ({ ...d, amt: r2(d.amt), on: r2(d.on) }))
      .sort((a, b) => (a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : 0) || Math.abs(b.amt) - Math.abs(a.amt));
  return {
    adj: { add, out, set },
    c: list(docs.c),
    o: list(docs.o),
    dep: [...depM.values()].map((d) => ({ ...d, amt: r2(d.amt), off: r2(d.off) })).sort((a, b) => a.k - b.k),
    own: [...ownI.values()].map((o) => ({ ...o, qty: Math.round(o.qty * 1e3) / 1e3, amt: r2(o.amt) })),
  };
}

// ---------------------------------------------------------------- what the page shows: the same figures the Excel files get
const sum = (list, f) => r2(list.reduce((s, x) => s + f(x), 0));
function view(codes) {
  const A = adjust(codes),
    cut = P.model.cut;
  P.adj = A.adj;
  T = teamData(P);
  const repKey = +cut.slice(0, 7).replace('-', ''),
    gls = new Map(),
    own = new Map((codes.rules || []).filter((r) => r.ce && !r.cen && !r.type && !r.wbs).map((r) => [r.ce, r]));
  const files = T.files.map((f) => {
    for (const l of f.lines) {
      const k = f.id + '|' + l.ce;
      let g = gls.get(k);
      if (!g) gls.set(k, (g = { file: f.id, gl: l.ce, name: '', n: 0, td: 0, mo: 0 }));
      g.name = g.name || l.cen;
      g.n++;
      g.td += l.amt;
      if (l.pk === repKey) g.mo += l.amt;
    }
    const b = (codes.tfiles && codes.tfiles.back && codes.tfiles.back[f.id]) || null;
    return {
      id: f.id,
      name: f.name,
      td: f.td,
      mo: f.mo,
      items: f.items.length,
      toCode: f.items.filter((o) => !(o.pkg && o.mnl && o.ce)).length,
      back: !!b && b.cut === cut,
    };
  });
  // the tie to CJI3, from the CJI3 lines themselves
  const raw = P.cji.lines,
    late = (l) => !l.open && (!l.date || l.date > cut),
    cost = raw.filter((l) => l.bucket !== 'Revenue'),
    inCut = sum(cost, (l) => (late(l) ? 0 : l.amt)),
    td = sum(T.files, (f) => f.td),
    added = sum(T.files, (f) => f.added),
    taken = sum(T.files, (f) => f.taken);
  const last = P.lastDate.slice(0, 7);
  return {
    project: P.project,
    cut,
    label: ymLabel(cut.slice(0, 7)),
    cuts: P.model.months.filter((m) => m <= last).map((m) => P.monthEnd(m)),
    older: P.model.months.some((m) => m.slice(0, 4) < cut.slice(0, 4)),
    files,
    td,
    mo: sum(T.files, (f) => f.mo),
    tie: {
      sap: sum(raw, (l) => l.amt),
      revenue: sum(raw, (l) => (l.ce[0] === '4' ? l.amt : 0)),
      deductions: sum(raw, (l) => (l.bucket === 'Revenue' && l.ce[0] !== '4' ? l.amt : 0)),
      late: sum(cost, (l) => (late(l) ? l.amt : 0)),
      added,
      taken,
      diff: r2(inCut + added - taken - td),
      // the total row SAP put in each download against its lines
      bad: P.cji.files
        .filter((f) => f.grand !== null && Math.abs(f.grand - f.sum) > 0.005)
        .map((f) => ({ name: f.name, grand: f.grand, sum: f.sum })),
      n: raw.length,
      dropped: P.cji.dropped,
      conflicts: P.cji.conflicts.length,
    },
    gls: [...gls.values()]
      .map((g) => ({ ...g, td: r2(g.td), mo: r2(g.mo), own: own.has(g.gl) }))
      .sort((a, b) => Math.abs(b.td) - Math.abs(a.td) || (a.gl < b.gl ? -1 : 1)),
    unmapped: cost.filter((l) => l.bucket === 'Unclassified').length,
    adj: { c: A.c, o: A.o, dep: A.dep, own: A.own },
  };
}
const build = ({ ids, codes, cut, first }) => {
  ready(ids, codes, cut, first);
  const now = snapshot(codes),
    names = [];
  if (first)
    for (const r of teamIn) {
      names.push(r.name);
      if (!r.old && r.project === P.project && r.cut === P.model.cut)
        now.tfiles.back = {
          ...now.tfiles.back,
          [r.id]: { at: new Date().toISOString(), cut: r.cut, name: r.name, lines: r.lines, items: [...r.items] },
        };
    }
  return { teamIn: names, codes: now, view: view(now) };
};
// the rule for "this GL goes to that file": the built-in kind of cost when it already belongs there
function ruleFor({ gl, name, file }) {
  const [b, s] = classifyOne({ ce: gl, cen: name, type: '', wbs: '', mat: '', amt: -1 }),
    f = FILES.find((x) => x.id === file);
  if (f.buckets.includes(b)) return { ce: gl, cen: '', type: '', wbs: '', bucket: b, sub: s };
  const bucket =
    file === 'orders' && /rent|hous|accom/i.test(name)
      ? 'House rent'
      : file === 'orders' && /fleet|trans/i.test(name)
        ? 'Fleet / transportation'
        : f.buckets[0];
  return { ce: gl, cen: '', type: '', wbs: '', bucket, sub: '' };
}
// the largest lines behind one GL of one file
function lines({ ids, codes, cut, file, gl }) {
  if (!T) build({ ids, codes, cut });
  const all = T.files.find((f) => f.id === file).lines.filter((l) => l.ce === gl);
  return {
    n: all.length,
    top: all
      .sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))
      .slice(0, 30)
      .map((l) => ({
        date: l.date,
        type: l.docType,
        doc: l.docNo,
        wbs: l.wbs,
        who: l.subName || l.offset || '',
        text: l.matDesc || l.desc || l.lineName || l.headerText || '',
        amt: l.amt,
      })),
  };
}

// ---------------------------------------------------------------- the coded files back
const FIELDS = ['pkg', 'mnl', 'ce', 'div'];
const KNOWN = new Map(['Indirect', ...Object.keys(CE_NAMES)].map((k) => [k.toLowerCase(), k]));
const canon = (v) => KNOWN.get(String(v).trim().toLowerCase()) || String(v).trim().toUpperCase();
// what the team changed – against what its file was made with – comes in; the rest stays as it is
function team({ ids, codes, cut, files }) {
  ready(ids, codes, cut);
  const msg = [],
    reads = [],
    now = JSON.parse(JSON.stringify(snapshot(codes))),
    tf = now.tfiles,
    long = (d) => ymLabel(d.slice(0, 7));
  for (const f of files) {
    let r;
    try {
      r = readTeamFile(f);
    } catch (e) {
      msg.push(['bad', `${f.name}: ${dataErr(e)}`]);
      continue;
    }
    if (!r.old && r.project !== P.project) msg.push(['bad', `${f.name} is of project ${r.project}, not ${P.project} – not read`]);
    else if (!r.old && r.cut !== P.model.cut)
      msg.push([
        'bad',
        `${f.name} is for ${long(r.cut)}, not ${long(P.model.cut)} – not read. Change the cut date on top if this is the month you want`,
      ]);
    else reads.push(Object.assign(r, { name: f.name }));
  }
  let n = 0,
    lost = 0;
  const byRef = new Map(),
    all = new Set();
  for (const b of P.model.buckets)
    for (const it of b.items)
      for (const l of it.lines) {
        all.add(String(l.id));
        if (l.mat && l.refDoc) {
          const k = `~${l.refDoc}|${l.mat}|${l.amt.toFixed(2)}`;
          (byRef.get(k) || byRef.set(k, []).get(k)).push(l.id);
        }
      }
  for (const r of reads) {
    const sent = !r.old && tf.sent[r.id] && tf.sent[r.id].cut === r.cut ? tf.sent[r.id] : null;
    for (const [bucket, m] of Object.entries(r.codes))
      for (const [k, c] of Object.entries(m)) {
        const it = now.codes[bucket] && now.codes[bucket][k];
        if (!it) {
          lost++;
          continue;
        }
        const was = sent && sent.items[bucket + '¦' + k];
        FIELDS.forEach((f, j) => {
          if (!c[f] || (f === 'div' && bucket !== SUB)) return;
          const v = canon(c[f]);
          if (v === (it[f] || '') || (was && v === was[j])) return;
          it[f] = v;
          n++;
        });
      }
    const before = (!r.old && tf.back[r.id] && tf.back[r.id].lines) || {};
    for (const [id, c] of Object.entries(r.lines))
      for (const at of all.has(id) ? [id] : byRef.get(id) || [])
        for (const f of ['pkg', 'mnl', 'ce']) {
          if (!c[f]) continue;
          const v = canon(c[f]),
            o = now.lines[at] || {};
          if (o[f] === v) continue;
          now.lines[at] = { ...o, [f]: v };
          n++;
        }
    // a line the team took back follows its item again
    for (const [id, c] of Object.entries(before))
      for (const f of Object.keys(c))
        if (!(r.lines[id] && r.lines[id][f]) && now.lines[id] && now.lines[id][f] === canon(c[f])) {
          delete now.lines[id][f];
          if (!Object.keys(now.lines[id]).length) delete now.lines[id];
          n++;
        }
    for (const k of ['pkg', 'ce']) for (const [c, name] of Object.entries(r.names[k])) tf.names[k][canon(c)] = name;
    // the Mapping sheet: G&A holds the SAP cost elements, Orders the charge types – each replaces its half of the list
    if (r.map && r.map.length) {
      const mine = r.id === 'orders',
        keep = [...glMap(now.indgl || IND_GL)].filter(([g]) => isCharge(g) !== mine || g === EQ_GL),
        m = {};
      for (const [g, ce] of [...keep, ...r.map.filter(([g]) => isCharge(g) === mine && g !== EQ_GL)]) (m[ce] = m[ce] || []).push(g);
      const flat = (x) => JSON.stringify([...glMap(x)].sort((a, b) => (a[0] < b[0] ? -1 : 1))),
        next = Object.fromEntries(Object.entries(m).map(([ce, g]) => [ce, g.join(' ')]));
      now.indgl = flat(next) === flat(IND_GL) ? null : next;
    }
    if (!r.old) tf.back[r.id] = { at: new Date().toISOString(), cut: r.cut, name: r.name, lines: r.lines, items: [...r.items] };
  }
  if (reads.length)
    msg.push([
      'ok',
      `Read ${reads.map((r) => FILES.find((f) => f.id === r.id).name).join(', ')}: ${n.toLocaleString('en-US')} code${n === 1 ? '' : 's'} came in${lost ? ` · ${lost} coded item${lost === 1 ? ' is' : 's are'} not in this data` : ''}`,
    ]);
  return { msg, ...build({ ids, codes: now, cut }) };
}

// ---------------------------------------------------------------- the Excel files: made one after the other, one file or a ZIP
async function make({ ids, codes, cut, which, report }, step) {
  const X = globalThis.ExcelJS,
    made = [],
    total = which.length + (report ? 1 : 0);
  step('Preparing', 0.03);
  ready(ids, codes, cut);
  P.adj = adjust(codes).adj;
  const label = ymLabel(P.model.cut.slice(0, 7)),
    one = async (name, get) => {
      const at = (x) => 0.05 + (0.93 * (made.length + x)) / total,
        text = total > 1 ? `${made.length + 1} of ${total}: ${name}` : name;
      step(text, at(0));
      let b = get();
      step(text, at(0.5));
      const d = await b.wb.xlsx.writeBuffer();
      if (b.free) b.free();
      b = null;
      made.push({ name, data: new Uint8Array(d.buffer || d, d.byteOffset || 0, d.byteLength) });
    };
  if (which.length) for (const b of teamBooks(X, P, { ids: which, lean: true })) await one(b.fileName, () => b);
  if (report) {
    const reads = Object.entries((codes.tfiles && codes.tfiles.back) || {})
      .filter(([, b]) => b.cut === P.model.cut)
      .map(([id, b]) => ({ id, project: P.project, cut: b.cut, lines: b.lines || {}, items: new Set(b.items || []) }));
    await one(`${P.project} Cost Register ${label}.xlsx`, () => {
      const out = reportBook(X, teamData(P), P, { reads, roll: P.roll, lean: true });
      addHistory(out.wb, readCji3(filesFor(ids).cji3).lines, codes);
      return out;
    });
  }
  // what each file was made with, to tell what the team changed when it comes back
  const sent = { ...((codes.tfiles && codes.tfiles.sent) || {}) };
  for (const id of which) {
    const f = FILES.find((x) => x.id === id),
      items = {},
      lines = {};
    for (const b of P.model.buckets)
      if (f.buckets.includes(b.def.id))
        for (const it of b.items) {
          items[b.def.id + '¦' + it.key] = [it.pkg || '', it.mnl || '', it.ce || '', it.div || ''];
          for (const l of it.lines) if (codes.lines && codes.lines[l.id]) lines[l.id] = codes.lines[l.id];
        }
    sent[id] = { at: new Date().toISOString(), cut: P.model.cut, items, lines };
  }
  if (total === 1) return { name: made[0].name, blob: new Blob([made[0].data], { type: XLSX_TYPE }), sent };
  step('Packing the ZIP', 0.98);
  return { name: `${P.project} Cost Register ${label}.zip`, blob: new Blob(zipFiles(made), { type: 'application/zip' }), sent };
}

const JOBS = { read, drop, build, rule: ruleFor, lines, team, make };
globalThis.CRJobs = JOBS;
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let id = 0;
  const fail = (e) => postMessage({ id, err: String((e && (e.message || e)) || 'out of memory') });
  addEventListener('unhandledrejection', (e) => fail(e.reason)); // a failure inside the Excel library, where no one is waiting
  addEventListener('message', async ({ data }) => {
    id = data.id;
    try {
      postMessage({ id: data.id, ok: await JOBS[data.job](data.args, (text, part) => postMessage({ id: data.id, step: [text, part] })) });
    } catch (e) {
      console.error(e);
      fail(e);
    }
  });
}
