'use strict';
// Register Builder – reading the files and merging them into one register for all projects.
// Reuses the Tool's file recognition and bucket rules (src/sniff, src/rules) without changing them.
const { XLSX, readBook: rb0, baseName } = require('../../src/io');
// fast read: dense sheets, no formatted text (a 47k-line CJI3 reads in about half the time)
const readBook = (src, o = {}) => rb0(src, { dense: true, cellText: false, cellHTML: false, ...o });
const { sniffInfo } = require('../../src/sniff');
const { classify } = require('../../src/rules');
const IND = require('./indirect');

const VERSION = '0.31';
const NO_MAP = '⚠ no map';
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v) => {
  if (typeof v === 'number') return v;
  const n = parseFloat(str(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
// a date cell (Date, Excel day number, dd.mm.yyyy or ISO text) as yyyy-mm-dd
function iso(v) {
  if (v instanceof Date) return new Date(v.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = str(v);
  let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
  if (m) return m[0];
  m = /^(\d\d)\.(\d\d)\.(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}
// the project of a SAP value: R-SBAY / I-SUTH.01-02 → SBAY / SUTH
const projOf = (v) => {
  const m = /^[A-Z]-([A-Z0-9]{2,8})(?:[.\-]|$)/.exec(str(v).toUpperCase());
  return m ? m[1] : '';
};

// ---------------------------------------------------------------- the columns of the Lines sheet
// [header, field, width, kind]   kind: amt | qty | date | in (you type) | f (formula)
const LC = [
  ['Project', 'proj', 9],
  ['Month', 'ym', 9],
  ['GL', 'ce', 10],
  ['GL name', 'cen', 24],
  ['Bucket', 'bucket', 20, 'f'],
  ['Amount', 'amt', 15, 'amt'],
  ['PKG', 'pkg', 11, 'in'],
  ['MNL', 'mnl', 9, 'in'],
  ['Indirect code', 'ind', 12, 'in'],
  ['Indirect name', 'indName', 30, 'f'],
  ['Note', 'note', 22, 'in'],
  ['Name / vendor', 'name', 24],
  ['Text', 'text', 32],
  ['PO', 'po', 12],
  ['Material', 'mat', 11],
  ['Material description', 'matDesc', 28],
  ['Qty', 'qty', 10, 'qty'],
  ['Unit', 'unit', 6],
  ['WBS', 'wbs', 20],
  ['Order', 'order', 11],
  ['Doc type', 'type', 8],
  ['Posting date', 'date', 11, 'date'],
  ['Rule bucket', 'rb', 20],
  ['Line ID', 'id', 26],
  ['Year', 'fy', 6],
  ['Source file', 'src', 22],
  ['Added', 'added', 11, 'date'],
  ['Pre-filled', 'pre', 22],
];
// the hidden sheet that keeps the lines of earlier fiscal years once they are summarised (with their codes)
const EC = [
  'Project',
  'Month',
  'GL',
  'GL name',
  'Bucket',
  'Amount',
  'PKG',
  'MNL',
  'Indirect code',
  'Note',
  'PO',
  'Material',
  'WBS',
  'Doc type',
  'Posting date',
  'Rule bucket',
  'Line ID',
  'Year',
  'Source file',
  'Added',
  'Pre-filled',
];
const EF = [
  'proj',
  'ym',
  'ce',
  'cen',
  'bucket',
  'amt',
  'pkg',
  'mnl',
  'ind',
  'note',
  'po',
  'mat',
  'wbs',
  'type',
  'date',
  'rb',
  'id',
  'fy',
  'src',
  'added',
  'pre',
];

// ---------------------------------------------------------------- CJI3 (all projects)
function readCji3(src) {
  const wb = readBook(src, { cellDates: true }),
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r && r.some((c) => str(c) === 'Document Number'));
  if (h < 0) throw new Error('CJI3: no "Document Number" column');
  const ix = new Map();
  rows[h].forEach((c, i) => {
    const k = str(c);
    if (k && !ix.has(k)) ix.set(k, i);
  });
  for (const n of ['Document Number', 'Posting Row', 'Fiscal Year', 'Posting Date', 'Cost Element', 'Val/COArea Crcy'])
    if (!ix.has(n)) throw new Error('CJI3: column "' + n + '" is missing');
  const g = (r, n) => (ix.has(n) ? r[ix.get(n)] : null),
    name = baseName(src),
    lines = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const doc = str(g(r, 'Document Number'));
    if (!doc) continue; // subtotal / total rows
    const date = iso(g(r, 'Posting Date')),
      wbs = str(g(r, 'WBS Element')),
      cc = str(g(r, 'Company Code')),
      row = str(g(r, 'Posting Row')),
      fy = str(g(r, 'Fiscal Year'));
    lines.push({
      id: (cc ? cc + '|' : '') + doc + '|' + row + '|' + fy,
      proj: projOf(g(r, 'Project definition')) || projOf(wbs) || 'Unassigned',
      ym: date.slice(0, 7),
      date,
      fy,
      type: str(g(r, 'Document Type')) || '(blank)',
      ce: str(g(r, 'Cost Element')),
      cen: str(g(r, 'Cost element name')),
      amt: r2(num(g(r, 'Val/COArea Crcy'))),
      wbs,
      po: str(g(r, 'Purchasing Document')),
      mat: str(g(r, 'Material')),
      matDesc: str(g(r, 'Material Description')),
      qty: num(g(r, 'Total quantity')),
      unit: str(g(r, 'Unit of Measure')) || str(g(r, 'Posted unit of meas.')),
      name: str(g(r, 'Name')) || str(g(r, 'Name of offsetting account')),
      text: str(g(r, 'Document Header Text')) || str(g(r, 'Purchase Order Text')),
      order: str(g(r, 'Partner Object')),
      src: name,
    });
  }
  return { name, lines, last: lines.reduce((m, l) => (l.date > m ? l.date : m), '') };
}

// ---------------------------------------------------------------- the other SAP files: kept as they are, with a Project column in front
// the column that every real row has (a blank one is a SAP subtotal row) and the PO column (to give a row without WBS its project)
const KEY_COL = { zscprg01: 'Pur. Doc.', zscsrv1: 'Purchase Order', zscd04: 'Purchasing Document', zintc1: 'Order', mb52: 'Material' };
const PO_COL = { zscprg01: 'Pur. Doc.', zscsrv1: 'Purchase Order', zscd04: 'Purchasing Document' };
const PROJ_COLS = [
  'Project definition',
  'Project Definition',
  'WBS Element',
  'WBS',
  'Plant',
  'Plnt',
  'Profit Ctr',
  'Profit Center',
  'Charged Profit Center',
];
function readRaw(src, kind) {
  const wb = readBook(src, { cellDates: true }),
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r && r.filter((c) => str(c)).length >= 4);
  if (h < 0) throw new Error(kind + ': no header row');
  // unique headers (SAP repeats BUn, Date …)
  const seen = new Map(),
    head = rows[h].map((c, i) => {
      let k = str(c) || 'Column ' + (i + 1);
      const n = (seen.get(k) || 0) + 1;
      seen.set(k, n);
      return n > 1 ? `${k} (${n})` : k;
    });
  const pc = PROJ_COLS.map((n) => head.indexOf(n)).filter((i) => i >= 0),
    kc = head.indexOf(KEY_COL[kind]),
    out = [];
  let sub = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => c === null || str(c) === '')) continue;
    // SAP subtotal rows ("SBAY (1,094)", or no key: no PO / order / material) are not data
    if (r.some((c) => /^\S* ?\([\d,]+\)$/.test(str(c))) || (kc >= 0 && !str(r[kc]))) {
      sub++;
      continue;
    }
    let p = '';
    for (const j of pc) {
      const v = str(r[j]);
      p = projOf(v) || (/^(Plant|Plnt)$/.test(head[j]) && /^[A-Z0-9]{2,8}$/.test(v) ? v : '');
      if (p) break;
    }
    out.push([p || 'Unassigned', ...head.map((_, j) => (r[j] instanceof Date ? r[j] : r[j] === undefined ? null : r[j]))]);
  }
  return { name: baseName(src), head, rows: out, sub, poCol: PO_COL[kind] ? head.indexOf(PO_COL[kind]) + 1 : 0 };
}

// ---------------------------------------------------------------- Maps.xlsx (shared GL → bucket overrides)
function readMapsSheet(wb, sheetName) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r && r.some((c) => str(c) === 'GL') && r.some((c) => str(c) === 'Bucket'));
  if (h < 0) return null;
  const ix = (n) => rows[h].findIndex((c) => str(c) === n),
    iP = ix('Project'),
    iG = ix('GL'),
    iN = ix('GL name'),
    iB = ix('Bucket'),
    maps = [];
  for (const r of rows.slice(h + 1)) {
    if (!r) continue;
    const gl = str(r[iG]),
      b = str(r[iB]);
    if (gl && b)
      maps.push({ proj: iP >= 0 ? str(r[iP]).toUpperCase().replace(/^ALL$/, '') : '', gl, cen: iN >= 0 ? str(r[iN]) : '', bucket: b });
  }
  return maps;
}

// ---------------------------------------------------------------- the Indirect sheet (Code, Name, Group, GLs) of Maps.xlsx or of a register
function readIndSheet(wb) {
  // 'Indirect codes' (one row per GL: Head, Code, Code name, GL …) or the older 'Indirect' (Code, Name, Group, GLs)
  const sh = wb.Sheets['Indirect codes'] || wb.Sheets.Indirect;
  if (!sh) return null;
  const rows = XLSX.utils.sheet_to_json(sh, { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r && r.some((c) => str(c) === 'Code') && r.some((c) => str(c) === 'GLs' || str(c) === 'GL'));
  if (h < 0) return null;
  const ix = (...n) => rows[h].findIndex((c) => n.includes(str(c))),
    iC = ix('Code'),
    iN = ix('Code name', 'Name'),
    iG = ix('Head', 'Group'),
    iL = ix('GLs', 'GL'),
    byCode = new Map(),
    out = [];
  for (const r of rows.slice(h + 1)) {
    if (!r || !str(r[iC])) continue;
    const code = str(r[iC]),
      gl = iL >= 0 ? str(r[iL]) : '';
    let x = byCode.get(code);
    if (!x) {
      byCode.set(code, (x = { code, names: new Map(), groups: new Map(), gls: '' }));
      out.push(x);
    }
    // a GL moved to another code keeps the old name / head on its row until the build: the most common one wins
    const nm = iN >= 0 ? str(r[iN]) : '',
      gp = iG >= 0 ? str(r[iG]) : '';
    if (nm) x.names.set(nm, (x.names.get(nm) || 0) + 1);
    if (gp) x.groups.set(gp, (x.groups.get(gp) || 0) + 1);
    if (gl) x.gls = x.gls ? x.gls + ' ' + gl : gl;
  }
  const top = (m) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  return out.map((x) => ({ code: x.code, name: top(x.names), group: top(x.groups), gls: x.gls }));
}

// ---------------------------------------------------------------- last month's register (Register_ALL_….xlsx)
function sheetRows(wb, n) {
  return wb.Sheets[n] ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) : null;
}
function readRegister(src, wb) {
  wb = wb || readBook(src, { cellDates: true });
  const take = (rows, fields, heads) => {
    if (!rows || !rows.length) return [];
    const h = rows.findIndex((r) => r && r.some((c) => str(c) === 'Line ID'));
    if (h < 0) return [];
    const ix = heads.map((n) => rows[h].findIndex((c) => str(c) === n));
    const out = [];
    for (const r of rows.slice(h + 1)) {
      if (!r) continue;
      const l = {};
      fields.forEach((f, k) => {
        const v = ix[k] >= 0 ? r[ix[k]] : null;
        l[f] =
          f === 'amt' || f === 'qty'
            ? num(v)
            : f === 'date' || f === 'added'
              ? iso(v)
              : f === 'ym'
                ? iso(v).slice(0, 7) || str(v).slice(0, 7)
                : str(v);
      });
      if (!l.id) continue;
      l.amt = r2(l.amt);
      if (!l.ym && l.date) l.ym = l.date.slice(0, 7);
      out.push(l);
    }
    return out;
  };
  const lines = take(
      sheetRows(wb, 'Lines'),
      LC.map((c) => c[1]),
      LC.map((c) => c[0])
    ),
    early = take(sheetRows(wb, 'Earlier lines'), EF, EC);
  early.forEach((l) => (l.early = true));
  // Meta: the totals at export (to tell rows deleted or amounts typed over in Excel)
  const meta = {};
  (sheetRows(wb, 'Meta') || []).forEach((r) => r && str(r[0]) && (meta[str(r[0])] = r[1]));
  const budget = [];
  const br = sheetRows(wb, 'Budget');
  if (br) {
    const h = br.findIndex((r) => r && r.some((c) => str(c) === 'Budget') && r.some((c) => str(c) === 'Bucket'));
    if (h >= 0) {
      const iP = br[h].findIndex((c) => str(c) === 'Project'),
        iB = br[h].findIndex((c) => str(c) === 'Bucket'),
        iV = br[h].findIndex((c) => str(c) === 'Budget');
      br.slice(h + 1).forEach((r) => r && str(r[iP]) && budget.push({ proj: str(r[iP]), bucket: str(r[iB]), budget: num(r[iV]) }));
    }
  }
  const log = [];
  const lr = sheetRows(wb, 'Log');
  if (lr) {
    const h = lr.findIndex((r) => r && str(r[0]) === 'When');
    if (h >= 0) {
      const ix = ['When', 'Built by', 'What', 'Files'].map((n) => lr[h].findIndex((c) => str(c) === n));
      lr.slice(h + 1).forEach((r) => r && str(r[0]) && log.push(ix.map((i) => (i >= 0 ? str(r[i]) : ''))));
    }
  }
  return {
    name: baseName(src),
    lines: [...lines, ...early],
    maps: wb.Sheets.Maps ? readMapsSheet(wb, 'Maps') || [] : [],
    ind: readIndSheet(wb),
    meta,
    budget,
    log,
  };
}

// ---------------------------------------------------------------- recognise a dropped file
const KIND_LABEL = {
  cji3: 'CJI3 cost lines',
  zscprg01: 'ZSCPRG01 – subcontractor certificates',
  zscsrv1: 'ZSCSRV1 – PO services',
  zscd04: 'ZSCD04 – deductions',
  zintc1: 'ZINTC1 – internal orders',
  mb52: 'MB52 – stock',
  maps: 'Maps – GL → bucket + Indirect codes',
  register: "Last month's register (codes)",
  ignore: 'Not used',
};
function readFile(src) {
  const nm = baseName(src);
  let wb;
  try {
    wb = readBook(src, { sheetRows: 5, bookSheets: false });
  } catch (e) {
    return { name: nm, kind: 'ignore', err: 'not an Excel file' };
  }
  if (wb.SheetNames.includes('Lines') && wb.SheetNames.includes('Check') && wb.SheetNames.includes('Meta')) {
    const x = readRegister(src);
    return { name: nm, kind: 'register', reg: x, rows: x.lines.length };
  }
  if (wb.SheetNames.includes('Maps') || /maps/i.test(nm)) {
    const full = readBook(src);
    const m = readMapsSheet(full, full.SheetNames.includes('Maps') ? 'Maps' : full.SheetNames[0]);
    if (m) return { name: nm, kind: 'maps', maps: m, ind: readIndSheet(full), rows: m.length };
  }
  const k = sniffInfo(src).kind;
  if (k === 'cji3') {
    const c = readCji3(src);
    return { name: nm, kind: 'cji3', cji: c, rows: c.lines.length };
  }
  if (['zscprg01', 'zscsrv1', 'zscd04', 'zintc1', 'mb52'].includes(k)) {
    const x = readRaw(src, k);
    return { name: nm, kind: k, raw: x, rows: x.rows.length };
  }
  return { name: nm, kind: 'ignore', rows: 0 };
}

// ---------------------------------------------------------------- months helpers
const addM = (ym, k) => {
  let y = +ym.slice(0, 4),
    m = +ym.slice(5, 7) + k;
  while (m > 12) {
    m -= 12;
    y++;
  }
  while (m < 1) {
    m += 12;
    y--;
  }
  return y + '-' + String(m).padStart(2, '0');
};
const monthsBetween = (a, b) => {
  const out = [];
  for (let m = a; m && m <= b; m = addM(m, 1)) out.push(m);
  return out;
};

// ---------------------------------------------------------------- merge everything into one register
// files: the results of readFile(); opts: { today: 'yyyy-mm-dd', early: 'auto' | 'keep' | 'sum', limit }
function plan(files, opts = {}) {
  const today = opts.today || new Date().toISOString().slice(0, 10),
    LIMIT = opts.limit || 500000,
    AUTO = opts.auto || 300000;
  const regs = files.filter((f) => f.kind === 'register'),
    reg = regs.length ? regs[regs.length - 1].reg : null,
    cjis = files.filter((f) => f.kind === 'cji3').map((f) => f.cji),
    notes = [];
  if (regs.length > 1) notes.push(`Two registers dropped – using the last one: ${regs[regs.length - 1].name}.`);
  // maps: the shared Maps.xlsx, then the register's own Maps sheet (your edits in Excel win on the same project + GL)
  const mapsF = files.filter((f) => f.kind === 'maps');
  const mapKey = new Map(),
    mapRow = new Map();
  [...mapsF.flatMap((f) => f.maps), ...(reg ? reg.maps : [])].forEach((m) => {
    const k = (m.proj || 'ALL') + '|' + m.gl;
    mapKey.set(k, m.bucket);
    mapRow.set(k, m);
  });
  const maps = [...mapRow.values()];
  const bucketOf = (l) => mapKey.get(l.proj + '|' + l.ce) || mapKey.get('ALL|' + l.ce) || l.rb;

  // the register so far
  const byId = new Map();
  if (reg) for (const l of reg.lines) byId.set(l.id, { ...l, carried: true });
  const P = new Map(); // project → stats
  const st = (p) => {
    let s = P.get(p);
    if (!s)
      P.set(
        p,
        (s = {
          proj: p,
          read: 0,
          nw: 0,
          dup: 0,
          chg: 0,
          carried: 0,
          codes: 0,
          lines: 0,
          total: 0,
          toCode: 0,
          toCodeAmt: 0,
          noMap: 0,
          indNo: 0,
          preset: 0,
          fileM: new Map(),
          months: new Set(),
          gaps: [],
          cjiDiff: 0,
          missing: [],
          early: 0,
          earlyAmt: 0,
          regDiff: null,
        })
      );
    return s;
  };
  if (reg)
    for (const l of reg.lines) {
      const s = st(l.proj);
      s.carried++;
      const pv = String(l.pre || '').split('|');
      if ((l.pkg && l.pkg !== pv[0]) || (l.mnl && l.mnl !== pv[1]) || (l.ind && l.ind !== pv[2]) || l.note) s.codes++;
    }
  // register changed in Excel since its export? (Meta keeps the totals)
  if (reg)
    for (const [k, v] of Object.entries(reg.meta)) {
      const m = /^total\|(.+)$/.exec(k);
      if (!m) continue;
      const now = r2(reg.lines.filter((l) => l.proj === m[1]).reduce((a, l) => a + l.amt, 0));
      st(m[1]).regDiff = r2(now - num(v));
    }
  // new CJI3 lines: oldest file first, so a later download wins
  const changed = [];
  const fresh = new Map();
  cjis
    .slice()
    .sort((a, b) => (a.last < b.last ? -1 : 1))
    .forEach((c) => c.lines.forEach((l) => fresh.set(l.id, l)));
  for (const l of fresh.values()) {
    const s = st(l.proj);
    s.read++;
    s.fileM.set(l.ym, r2((s.fileM.get(l.ym) || 0) + l.amt));
    const o = byId.get(l.id);
    if (!o) {
      byId.set(l.id, { ...l, pkg: '', mnl: '', note: '', added: today });
      s.nw++;
    } else if (Math.round(o.amt * 100) === Math.round(l.amt * 100)) s.dup++;
    else {
      changed.push({ proj: l.proj, id: l.id, was: o.amt, now: l.amt, ce: l.ce, cen: l.cen, ym: l.ym });
      byId.set(l.id, { ...o, ...l, pkg: o.pkg, mnl: o.mnl, note: o.note, added: o.added, early: o.early });
      s.chg++;
    }
  }
  const all = [...byId.values()];
  // the built-in rules give every line its rule bucket (all lines together: ZY reversals pair across months)
  classify(all);
  for (const l of all) {
    l.rb = l.bucket === 'Unclassified' ? NO_MAP : l.bucket;
    l.bucket = bucketOf(l);
  }
  // indirect mapping: the Indirect list = the template, then the register's sheet, then Maps.xlsx (the master wins on the same code)
  const indRow = new Map();
  [IND.TEMPLATE, (reg && reg.ind) || [], ...mapsF.map((f) => f.ind || [])].forEach((rows) =>
    rows.forEach((r) => indRow.set(r.code, { ...(indRow.get(r.code) || {}), ...r }))
  );
  const indRows = [...indRow.values()];
  const gm = IND.glMap(indRows);
  // equipment names: per order, the ZINTC1 activity with the largest amount (else the CJI3 texts)
  const eqName = new Map();
  for (const f of files.filter((x) => x.kind === 'zintc1' && x.raw)) {
    const h = f.raw.head,
      io = h.indexOf('Order') + 1,
      ia = h.indexOf('Activity Type Descripti') + 1,
      iv = h.indexOf('Actual') + 1;
    if (io < 1 || ia < 1) continue;
    const best = new Map();
    for (const row of f.raw.rows) {
      const o = str(row[io]),
        v = Math.abs(num(row[iv]));
      if (o && (!best.has(o) || best.get(o)[1] < v)) best.set(o, [str(row[ia]), v]);
    }
    best.forEach((x, o) => eqName.set(o, x[0]));
  }
  // pre-fill empty cells only; a value still equal to what the rule wrote last time is the rule's, so it follows the rule again
  for (const l of all) {
    const pv = String(l.pre || '').split('|');
    ['pkg', 'mnl', 'ind'].forEach((f, k) => {
      if (pv[k] && l[f] === pv[k]) l[f] = '';
    });
    const p = IND.preset(l, gm, (eqName.get(l.order) || '') + ' ' + l.name + ' ' + l.text);
    const got = ['', '', ''];
    if (p) {
      if (!l.pkg) l.pkg = got[0] = p.pkg;
      if (!l.mnl) l.mnl = got[1] = p.mnl;
      if (!l.ind && p.ind && IND.isIndPkg(l.pkg)) l.ind = got[2] = p.ind;
    }
    l.pre = got.some(Boolean) ? got.join('|') : '';
  }
  const indName = new Map(indRows.map((r) => [r.code, r.name]));
  for (const l of all) l.indName = l.ind ? indName.get(l.ind) || '' : '';
  // earlier fiscal years: kept as lines, or summarised (their lines go to a hidden sheet, with the codes)
  const fyMax = all.reduce((m, l) => (l.fy > m ? l.fy : m), '');
  const mode = opts.early || 'auto',
    summarise = mode === 'sum' || (mode === 'auto' && all.length > AUTO);
  for (const l of all) l.early = summarise && l.fy && l.fy < fyMax;
  // per project figures
  const ymAll = new Map();
  for (const l of all) {
    const s = st(l.proj);
    s.lines++;
    s.total += l.amt;
    if (l.ym) s.months.add(l.ym);
    if (l.early) {
      s.early++;
      s.earlyAmt += l.amt;
    } else {
      if (!l.pkg && l.bucket !== 'Revenue') {
        s.toCode++;
        s.toCodeAmt += Math.abs(l.amt);
      }
      if (l.bucket === NO_MAP) s.noMap++;
      if (!l.ind && (IND.isIndPkg(l.pkg) || (!l.pkg && IND.IND_BK.includes(l.bucket)))) s.indNo++;
      if (l.pre) s.preset++;
    }
    if (l.ym) ymAll.set(l.proj + '|' + l.ym, r2((ymAll.get(l.proj + '|' + l.ym) || 0) + l.amt));
  }
  for (const s of P.values()) {
    s.total = r2(s.total);
    s.earlyAmt = r2(s.earlyAmt);
    s.toCodeAmt = r2(s.toCodeAmt);
    const ms = [...s.months].sort();
    if (ms.length) s.gaps = monthsBetween(ms[0], ms[ms.length - 1]).filter((m) => !s.months.has(m));
    s.first = ms[0] || '';
    s.last = ms[ms.length - 1] || '';
    // CJI3 tie: for the months in the new file, the register holds exactly the file's amount
    let d = 0;
    for (const [m, a] of s.fileM) d += (ymAll.get(s.proj + '|' + m) || 0) - a;
    s.cjiDiff = r2(d);
    if (Math.abs(s.cjiDiff) >= 0.005)
      s.missing = all
        .filter((l) => l.proj === s.proj && s.fileM.has(l.ym) && !fresh.has(l.id))
        .map((l) => ({ id: l.id, ym: l.ym, amt: l.amt, ce: l.ce, cen: l.cen }));
    s.fileMonths = [...s.fileM.keys()].sort();
  }
  const projects = [...P.keys()].sort((a, b) => (a === 'Unassigned') - (b === 'Unassigned') || (a < b ? -1 : 1));
  // order: project, then lines still to code first – the largest amount first (code what matters most) – then month (newest first), then GL
  all.sort(
    (a, b) =>
      projects.indexOf(a.proj) - projects.indexOf(b.proj) ||
      (a.pkg || a.bucket === 'Revenue' ? 1 : 0) - (b.pkg || b.bucket === 'Revenue' ? 1 : 0) ||
      (!a.pkg && a.bucket !== 'Revenue' ? Math.abs(b.amt) - Math.abs(a.amt) : 0) ||
      (a.ym < b.ym ? 1 : a.ym > b.ym ? -1 : 0) ||
      (a.ce < b.ce ? -1 : a.ce > b.ce ? 1 : 0) ||
      (a.id < b.id ? -1 : 1)
  );
  const cut = all.reduce((m, l) => (l.date > m ? l.date : m), '');
  // a project behind the cut (its CJI3 ends before the cut month), or with no CJI3 this time
  for (const s of P.values()) {
    s.behind = s.last && cut && s.last < cut.slice(0, 7) ? monthsBetween(addM(s.last, 1), cut.slice(0, 7)) : [];
    s.noFile = cjis.length > 0 && s.read === 0 && s.proj !== 'Unassigned';
  }
  const live = all.filter((l) => !l.early).length;
  if (live > LIMIT)
    notes.push(
      `⚠ ${live.toLocaleString('en-US')} lines – above the ${LIMIT.toLocaleString('en-US')}-line limit for one workbook. Choose "Summarise earlier fiscal years".`
    );
  // rows of the other SAP files without WBS / plant: the project of their PO (from CJI3 or another row)
  const poProj = new Map();
  for (const l of all) if (l.po && l.proj !== 'Unassigned' && !poProj.has(l.po)) poProj.set(l.po, l.proj);
  for (const f of files.filter((x) => x.raw && x.raw.poCol))
    for (const row of f.raw.rows) {
      const k = str(row[f.raw.poCol]);
      if (k && row[0] !== 'Unassigned' && !poProj.has(k)) poProj.set(k, row[0]);
    }
  for (const f of files.filter((x) => x.raw && x.raw.poCol))
    for (const row of f.raw.rows)
      if (row[0] === 'Unassigned' && poProj.has(str(row[f.raw.poCol]))) row[0] = poProj.get(str(row[f.raw.poCol]));
  // the other SAP files: all files of one kind together (columns matched by name)
  const raw = {};
  for (const f of files.filter((x) => x.raw)) {
    const r = raw[f.kind];
    if (!r) raw[f.kind] = { head: f.raw.head.slice(), rows: f.raw.rows.slice(), names: [f.name] };
    else {
      const map = f.raw.head.map((h) => {
        let i = r.head.indexOf(h);
        if (i < 0) {
          r.head.push(h);
          i = r.head.length - 1;
        }
        return i;
      });
      for (const row of f.raw.rows) {
        const o = new Array(r.head.length + 1).fill(null);
        o[0] = row[0];
        map.forEach((i, j) => (o[i + 1] = row[j + 1]));
        r.rows.push(o);
      }
      r.names.push(f.name);
    }
  }
  // GLs seen (for the Maps sheet): most frequent rule bucket and name per GL
  const gls = new Map();
  for (const l of all) {
    const g = gls.get(l.ce) || { gl: l.ce, cen: l.cen, rb: new Map(), n: 0 };
    g.n++;
    g.rb.set(l.rb, (g.rb.get(l.rb) || 0) + 1);
    gls.set(l.ce, g);
  }
  const glList = [...gls.values()]
    .map((g) => ({ gl: g.gl, cen: g.cen, rb: [...g.rb].sort((a, b) => b[1] - a[1])[0][0], mixed: g.rb.size > 1 }))
    .sort((a, b) => (a.gl < b.gl ? -1 : 1));
  for (const p of projects) {
    const s = P.get(p);
    if (s.regDiff !== null && Math.abs(s.regDiff) >= 0.005)
      notes.push(
        `⚠ ${p}: last month's register differs from its export by ${s.regDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })} – rows deleted or amounts typed over in Excel?`
      );
    if (s.noFile) notes.push(`⚠ ${p}: no CJI3 for this project in the files dropped this time – its lines are last month's only.`);
    if (s.behind.length)
      notes.push(
        `⚠ ${p}: no CJI3 lines yet for ${s.behind.map(ymLong).join(', ')} (the cut is ${sapDate(cut)}). If the project posted cost then, run CJI3N for ${p} with Posting date From = ${sapDate(s.behind[0] + '-01')}.`
      );
    if (s.gaps.length)
      notes.push(
        `⚠ ${p}: no CJI3 lines in ${s.gaps.map(ymLong).join(', ')}. Run CJI3N again with Posting date From = ${sapDate(s.gaps[0] + '-01')}.`
      );
    if (Math.abs(s.cjiDiff) >= 0.005)
      notes.push(
        `⚠ ${p}: ${s.missing.length} lines in the register are not in the new CJI3 for the same months (${s.cjiDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })}) – was the new file started on the 1st of the month?`
      );
    if (s.chg) notes.push(`${p}: ${s.chg} line${s.chg === 1 ? '' : 's'} changed amount since last month – listed on the Check sheet.`);
  }
  return {
    version: VERSION,
    today,
    now: opts.now || '',
    who: opts.who || '',
    cut,
    projects,
    stats: P,
    lines: all,
    changed,
    maps,
    mapsFrom: [...mapsF.map((f) => f.name), ...(reg && reg.maps.length ? [reg.name + ' (its Maps sheet)'] : [])].join(' + '),
    glList,
    indRows,
    eqName,
    raw,
    reg,
    summarise,
    fyMax,
    budget: reg ? reg.budget : [],
    log: reg ? reg.log : [],
    files: files.map((f) => ({ name: f.name, kind: f.kind, rows: f.rows || 0 })),
    notes,
    fileName: `Register_ALL_${(cut || today).slice(0, 7)}.xlsx`,
    next: nextRun(cut || today),
  };
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymLong = (ym) => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
const sapDate = (d) => d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4);
// next month's SAP run: From = 1st of the cut month, To = end of the next month
function nextRun(cut) {
  const ym = cut.slice(0, 7),
    n = addM(ym, 1),
    end = new Date(Date.UTC(+n.slice(0, 4), +n.slice(5, 7), 0)).toISOString().slice(0, 10);
  return { from: sapDate(ym + '-01'), to: sapDate(end) };
}
module.exports = {
  readFile,
  readCji3,
  readRaw,
  readRegister,
  plan,
  LC,
  EC,
  EF,
  NO_MAP,
  KIND_LABEL,
  VERSION,
  addM,
  ymLong,
  sapDate,
  monthsBetween,
  r2,
};
