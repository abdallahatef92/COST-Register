'use strict';
// Reads the team files back (the other half of src/teamfiles.js). Taken from each file: the codes on the Coding rows, the codes
// typed over on Data lines, the Mapping (G&A file) and the code names (Lists). Amounts are never read – CJI3 stays the truth.
// A code is the team's own when its cell has no formula and differs from the default the Tool wrote; a default keeps following
// the mapping. The result has the shape of a "last report", so prepare({ …, prevObj }) applies it.
const { XLSX, readBook } = require('./io');
const { str, num } = require('./util');
const { normText } = require('./subcontract');
const { divOfService } = require('./codes');
const { BUCKETS } = require('./model');
const { IND_GL, isCharge, glMap } = require('./indirect');

const CODES = { PKG: 'pkg', MNL: 'mnl', 'Cost element': 'ce', DIV: 'div' };
const DEF = { pkg: 'Default PKG', mnl: 'Default MNL', ce: 'Default CE', div: 'Default DIV' };

// the sheet as rows of cells, with the header row found by one of its headers → { rows, col: header → column, from: first data row }
function grid(ws, mustHave) {
  if (!ws || !ws['!ref']) return null;
  const rng = XLSX.utils.decode_range(ws['!ref']);
  const cell = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
  for (let r = 0; r <= Math.min(rng.e.r, 20); r++) {
    const col = {};
    for (let c = 0; c <= rng.e.c; c++) {
      const v = cell(r, c);
      if (v && v.v !== undefined && col[str(v.v)] === undefined) col[str(v.v)] = c;
    }
    if (mustHave.every((h) => col[h] !== undefined)) return { col, from: r + 1, to: rng.e.r, cell };
  }
  return null;
}
const val = (g, r, h) => {
  const c = g.col[h] === undefined ? null : g.cell(r, g.col[h]);
  return c ? str(c.v) : '';
};
const isFormula = (g, r, h) => {
  const c = g.col[h] === undefined ? null : g.cell(r, g.col[h]);
  return !!(c && c.f !== undefined);
};
const norm = (c, v) => (c === 'mnl' ? v.toUpperCase() : v);

// The coded workbooks of the two older tools (Material Cost Report, Subcontract Cost Report) – the teams' codes must not be lost.
// They carry their name on the hidden _Meta sheet; rows are matched by material number / service code + description, a line by
// its Line ID (subcontractors) or material document + material + amount (material: the old tool numbered lines from MB51).
const OLD_TOOLS = { 'Material Cost Report': 'material', 'Subcontract Cost Report': 'subs' };
function oldTool(wb) {
  const ws = wb.Sheets._Meta;
  if (!ws || !wb.Sheets.Coding || !wb.Sheets.Data) return null;
  const m = new Map(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }).map((r) => [str(r[0]), str(r[1])]));
  const id = OLD_TOOLS[m.get('Tool')];
  return id ? { id, tool: m.get('Tool'), version: m.get('Version') || '', project: m.get('Plant') || '' } : null;
}
function namesFrom(wb, names) {
  const ws = wb.Sheets.Lists;
  if (!ws) return;
  // the code names: "PKG code | PKG name" (Material, Subcontractors) or "PKG | Name" (the other files)
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }),
    h = rows.findIndex((r) => r.some((v) => str(v) === 'PKG' || str(v) === 'PKG code'));
  if (h < 0) return;
  for (const [list, ...heads] of [
    ['pkg', 'PKG', 'PKG code'],
    ['ce', 'Cost element', 'Cost element code'],
  ]) {
    const c = rows[h].findIndex((v) => heads.includes(str(v)));
    if (c >= 0) for (const r of rows.slice(h + 1)) if (str(r[c]) && str(r[c + 1])) names[list][str(r[c])] = str(r[c + 1]);
  }
}
function readOldFile(wb, meta) {
  const mat = meta.id === 'material',
    bucket = mat ? 'Material' : 'Subcontractor',
    coding = grid(wb.Sheets.Coding, ['PKG', 'MNL', 'Cost element', mat ? 'Material' : 'Service']),
    data = grid(wb.Sheets.Data, ['PKG', 'MNL', 'Cost element', 'Line ID']);
  if (!coding || !data) throw new Error(`This ${meta.tool} file has no Coding or Data sheet as the old tool writes them.`);
  const out = {
    ...meta,
    old: `${meta.tool} ${meta.version}`.trim(),
    cut: '',
    codes: {},
    lines: {},
    items: new Set(),
    map: null,
    names: { pkg: {}, ce: {} },
  };
  const itemNo = new Map(); // the old Coding ID → the codes its row shows
  for (let r = coding.from; r <= coding.to; r++) {
    const no = val(coding, r, 'ID'),
      item = mat ? val(coding, r, 'Material') : val(coding, r, 'Service') + '|' + normText(val(coding, r, 'Description'));
    if (!no || !item) continue;
    out.items.add(bucket + '¦' + item);
    const own = {},
      shown = {};
    for (const [h, c] of Object.entries(CODES)) {
      if (coding.col[h] === undefined) continue;
      const v = norm(c, val(coding, r, h));
      shown[c] = v;
      // what the old tool filled by itself is not the team's code
      const auto = c === 'mnl' ? (mat ? 'MAT' : 'SUB') : c === 'div' ? divOfService(val(coding, r, 'Service')) : '';
      if (v && v !== auto) own[c] = v;
    }
    itemNo.set(no, shown);
    if (Object.keys(own).length) (out.codes[bucket] = out.codes[bucket] || {})[item] = own;
  }
  for (let r = data.from; r <= data.to; r++) {
    const own = {},
      shown = itemNo.get(val(data, r, 'Coding ID')) || {};
    for (const [h, c] of Object.entries(CODES)) {
      if (c === 'div' || data.col[h] === undefined || isFormula(data, r, h)) continue;
      const v = norm(c, val(data, r, h));
      if (v && v !== shown[c]) own[c] = v;
    }
    if (!Object.keys(own).length) continue;
    const id = mat
      ? `~${val(data, r, 'Material doc.')}|${val(data, r, 'Material')}|${num(val(data, r, 'Amount')).toFixed(2)}`
      : val(data, r, 'Line ID');
    if (id) out.lines[id] = own;
  }
  namesFrom(wb, out.names);
  return out;
}

function readTeamFile(file) {
  const wb = readBook(file, { cellFormula: true });
  const info = {};
  const tool = wb.Sheets._tool;
  if (tool) for (const [k, v] of XLSX.utils.sheet_to_json(tool, { header: 1, raw: true })) info[str(k)] = str(v);
  const coding = grid(wb.Sheets.Coding, ['No.', 'Key', 'Default PKG']),
    data = grid(wb.Sheets.Data, ['No.', 'Line id']);
  const old = info.kind !== 'team-file' && oldTool(wb);
  if (old) return readOldFile(wb, old);
  if (info.kind !== 'team-file' || !coding || !data)
    throw new Error('This is not a source file of the Tool (its Coding and Data sheets or its mark are missing).');
  const out = {
    id: info.file,
    project: info.project,
    cut: info.cut,
    codes: {}, // bucket → item key → { pkg, mnl, ce, div } (only the team's own)
    lines: {}, // line id → the codes typed over on that line
    items: new Set(), // every item key still on the Coding sheet
    map: null,
    names: { pkg: {}, ce: {} },
  };
  const itemNo = new Map(); // item no. → the codes the row shows (to tell a real line override)
  for (let r = coding.from; r <= coding.to; r++) {
    const key = val(coding, r, 'Key');
    if (!key) continue;
    out.items.add(key);
    const at = key.indexOf('¦'),
      bucket = key.slice(0, at),
      item = key.slice(at + 1),
      own = {},
      shown = {};
    for (const [h, c] of Object.entries(CODES)) {
      if (coding.col[h] === undefined) continue;
      const v = norm(c, val(coding, r, h));
      shown[c] = v;
      if (v && !isFormula(coding, r, h) && v !== val(coding, r, DEF[c])) own[c] = v;
    }
    itemNo.set(val(coding, r, 'No.'), shown);
    if (Object.keys(own).length) (out.codes[bucket] = out.codes[bucket] || {})[item] = own;
  }
  for (let r = data.from; r <= data.to; r++) {
    const id = val(data, r, 'Line id');
    if (!id) continue;
    const shown = itemNo.get(val(data, r, 'No.')) || {},
      own = {};
    for (const [h, c] of Object.entries(CODES)) {
      if (c === 'div' || data.col[h] === undefined || isFormula(data, r, h)) continue;
      const v = norm(c, val(data, r, h));
      if (v && v !== shown[c]) own[c] = v;
    }
    if (Object.keys(own).length) out.lines[id] = own;
  }
  const map = grid(wb.Sheets.Mapping, ['SAP cost element', 'Cost element']) || grid(wb.Sheets.Mapping, ['Charge code', 'Cost element']);
  if (map) {
    const code = map.col['Charge code'] !== undefined ? 'Charge code' : 'SAP cost element';
    out.map = []; // [SAP cost element or charge code, cost element code]
    for (let r = map.from; r <= map.to; r++) {
      const gl = val(map, r, code),
        ce = val(map, r, 'Cost element');
      if (gl && ce) out.map.push([gl, ce]);
    }
  }
  namesFrom(wb, out.names);
  return out;
}

// the files read → one "last report" for prepare()
function toPrev(reads) {
  const coding = new Map(),
    lines = new Map(),
    names = { pkg: {}, ce: {} };
  let items = 0,
    gls = null, // the G&A file's list: SAP cost elements
    charges = null; // the Orders file's list: ZINTC1 charge types
  for (const f of reads) {
    for (const [bucket, m] of Object.entries(f.codes)) {
      const x = coding.get(bucket) || coding.set(bucket, new Map()).get(bucket);
      for (const [k, c] of Object.entries(m)) {
        x.set(k, { pkg: c.pkg || '', mnl: c.mnl || '', ce: c.ce || '', inc: '', ...(c.div ? { div: c.div } : {}) });
        items++;
      }
    }
    for (const [id, c] of Object.entries(f.lines)) lines.set(id, c);
    if (f.map && f.id === 'orders') charges = f.map;
    else if (f.map) gls = f.map;
    Object.assign(names.pkg, f.names.pkg);
    Object.assign(names.ce, f.names.ce);
  }
  // one list again: a half that did not come back stays the built-in one
  let indgl = null;
  if (gls || charges) {
    const builtIn = [...glMap(IND_GL)],
      all = [...(gls || builtIn).filter(([g]) => !isCharge(g)), ...(charges || builtIn).filter(([g]) => isCharge(g))],
      m = {};
    for (const [g, ce] of all) (m[ce] = m[ce] || []).push(g);
    indgl = Object.fromEntries(Object.entries(m).map(([ce, list]) => [ce, list.join(' ')]));
  }
  return {
    coding,
    over: new Map(BUCKETS.map((b) => [b.id, lines])),
    items,
    typed: lines.size,
    file: 'source files',
    rules: [],
    indgl,
    names,
  };
}

// what came back, file by file, against what the Tool made (T = teamData of the merged build)
function checkTeamFiles(T, reads) {
  return T.files.map((f) => {
    const r = reads.filter((x) => x.id === f.id).pop();
    const toCode = f.items.filter((o) => !(o.pkg && o.mnl && o.ce)).length;
    return {
      id: f.id,
      name: f.name,
      received: !!r,
      rows: f.items.length,
      toCode,
      lineCodes: r ? Object.keys(r.lines).length : 0,
      missingRows: r ? f.items.filter((o) => !r.items.has(o.key)).length : 0,
      wrongMonth: !!r && (r.project !== T.project || r.cut !== T.cut),
      td: f.td,
      diff: Math.round((f.td - f.cji) * 100) / 100,
    };
  });
}
module.exports = { readTeamFile, toPrev, checkTeamFiles };
