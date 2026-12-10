#!/usr/bin/env node
'use strict';
// Register Builder (add-on) – end-to-end checks on the masked SBAY + SUTH files, two projects in one register.
// usage: node test/builder.js [work dir]   (npm run test:builder)
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  XLSX = require('xlsx');
const E = require('../addon/builder/engine'),
  X = require('../addon/builder/export');
const ROOT = path.join(__dirname, '..'),
  W = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'builder-'));
fs.mkdirSync(W, { recursive: true });
let pass = 0,
  fail = 0;
const ok = (c, msg) => {
  if (c) pass++;
  else {
    fail++;
    console.log('  ✗ ' + msg);
  }
};
const eq = (a, b, msg) => ok(Math.abs(a - b) < 0.005, `${msg}: ${a} ≠ ${b}`);
const t0 = Date.now();

// a CJI3 download cut by posting date (keeps the header row), optional amount change on one line
function cutCji(src, from, to, out, change) {
  const wb = XLSX.readFile(src, { cellDates: true }),
    ws = wb.Sheets[wb.SheetNames[0]],
    rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r.some((c) => c === 'Document Number')),
    iD = rows[h].indexOf('Posting Date'),
    iA = rows[h].indexOf('Val/COArea Crcy'),
    iN = rows[h].indexOf('Document Number');
  const d = (v) => (v instanceof Date ? new Date(v.getTime() + 12 * 3600e3).toISOString().slice(0, 10) : '');
  let changed = false;
  const keep = rows.slice(h + 1).filter((r) => r[iN] && (!from || d(r[iD]) >= from) && (!to || d(r[iD]) <= to));
  if (change)
    for (const r of keep)
      if (!changed && d(r[iD]) < change && r[iA]) {
        r[iA] = r[iA] + 100;
        changed = true;
      }
  const nb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(nb, XLSX.utils.aoa_to_sheet([rows[h], ...keep], { cellDates: true }), 'Data');
  XLSX.writeFile(nb, out);
  return keep.length;
}
const full = {};
for (const [p, f] of [
  ['SBAY', 'test/data-sbay/cji3.xlsx'],
  ['SUTH', 'test/data/cji3.xlsx'],
]) {
  const c = E.readCji3(path.join(ROOT, f));
  full[p] = {
    n: c.lines.length,
    sum: E.r2(c.lines.reduce((a, l) => a + l.amt, 0)),
    ids: new Set(c.lines.map((l) => l.id)),
    lines: c.lines,
  };
}
const side = [
  'test/data-sbay/zscprg01.xlsx',
  'test/data-sbay/zscd04.xlsx',
  'test/data-sbay/zscsrv1.xlsx',
  'test/data-sbay/mb52.xlsx',
  'test/data-sbay/zintc1.xlsx',
  'test/data/zscsrv1.xlsx',
].map((f) => E.readFile(path.join(ROOT, f)));
const readAll = (fs_) => fs_.map((f) => E.readFile(f));
// Expenses (as at export): each project's total expenses + revenue = its CJI3 total; Indirect report total = every PKG Indirect line
const tieReports = (wb, P, tag) => {
  const ex = XLSX.utils.sheet_to_json(wb.Sheets.Expenses, { header: 1, defval: null });
  const h = ex[3],
    cT = h.indexOf('To date');
  for (const p of P.projects) {
    const i = ex.findIndex((r) => r[0] === p + ' – total expenses');
    if (i < 0) continue;
    const j = ex.findIndex((r, k) => k > i && (r[0] === 'Revenue' || String(r[0] || '').endsWith('– total expenses')));
    const rev = j > 0 && ex[j][0] === 'Revenue' ? ex[j][cT] : 0;
    eq(ex[i][cT] + rev, P.stats.get(p).total, `${tag}: Expenses ${p} total expenses + revenue = CJI3`);
    const nt = ex.find((r, k) => k > i && r[0] === 'Net = CJI3 total');
    eq(nt[cT], P.stats.get(p).total, `${tag}: Expenses ${p} Net row = CJI3`);
  }
  const ir = XLSX.utils.sheet_to_json(wb.Sheets['Indirect report'], { header: 1, defval: null });
  const t = ir.find((r) => r[0] === 'Total indirect'),
    cI = ir[4].indexOf('To date');
  eq(
    t[cI],
    P.lines.filter((l) => l.pkg === 'Indirect').reduce((a, l) => a + l.amt, 0),
    `${tag}: Indirect report total = every PKG Indirect line`
  );
  const heads = ir.filter((r, k) => k > 4 && r[0] && ir[k + 1] && r[1] && / codes?$/.test(r[1]));
  const nc = ir.find((r) => r[0] === '⚠ No code'),
    oc = ir.find((r) => r[0] === 'Other codes');
  eq(heads.reduce((a, r) => a + r[cI], 0) + nc[cI] + oc[cI], t[cI], `${tag}: Indirect report heads + other + no code = total`);
};
(async () => {
  // ---------------------------------------------------------------- 1. recognition
  console.log('1 recognise the files');
  const kinds = side.map((f) => f.kind);
  ok(kinds.join() === 'zscprg01,zscd04,zscsrv1,mb52,zintc1,zscsrv1', 'side files recognised: ' + kinds.join());
  ok(
    side[0].raw.rows.every((r) => r[0] === 'SBAY'),
    'ZSCPRG01 rows get Project SBAY'
  );

  // ---------------------------------------------------------------- 2. month 1: SBAY to 30.09.2026, SUTH to 31.08.2026
  console.log('2 first build (no register yet)');
  const a1 = path.join(W, 'sbay_m1.xlsx'),
    b1 = path.join(W, 'suth_m1.xlsx');
  const nA1 = cutCji(path.join(ROOT, 'test/data-sbay/cji3.xlsx'), '', '2026-09-30', a1),
    nB1 = cutCji(path.join(ROOT, 'test/data/cji3.xlsx'), '', '2026-08-31', b1);
  const P1 = E.plan([...readAll([a1, b1]), ...side], { today: '2026-10-05' });
  ok(P1.projects.join() === 'SBAY,SUTH', 'two projects: ' + P1.projects.join());
  eq(P1.stats.get('SBAY').lines, nA1, 'SBAY lines month 1');
  eq(P1.stats.get('SUTH').lines, nB1, 'SUTH lines month 1');
  eq(P1.stats.get('SBAY').cjiDiff, 0, 'SBAY difference to CJI3');
  eq(P1.stats.get('SUTH').cjiDiff, 0, 'SUTH difference to CJI3');
  ok(P1.stats.get('SUTH').behind.join() === '2026-09', 'SUTH behind the cut: no Sep 2026 yet');
  ok(
    P1.notes.some((n) => /SUTH: no CJI3 lines yet for Sep 2026/.test(n)),
    'note: SUTH has no Sep 2026 yet'
  );
  ok(!P1.stats.get('SBAY').behind.length, 'SBAY not behind');
  const tc = P1.lines.filter((l) => l.proj === 'SBAY' && !l.pkg && l.bucket !== 'Revenue');
  ok(
    tc.every((l, i) => !i || Math.abs(tc[i - 1].amt) >= Math.abs(l.amt)),
    'lines to code: largest amount first'
  );
  ok(P1.fileName === 'Register_ALL_2026-09.xlsx', 'file name from the cut: ' + P1.fileName);
  ok(P1.next.from === '01.09.2026' && P1.next.to === '31.10.2026', `next run ${P1.next.from} – ${P1.next.to}`);
  const r1 = path.join(W, P1.fileName);
  fs.writeFileSync(r1, await X.exportBook(P1));
  const wb1 = XLSX.readFile(r1, { cellFormula: true });
  ok(
    [
      'Check',
      'Reports',
      'PO register',
      'Lines',
      'Maps',
      'Budget',
      'Log',
      'Certificates',
      'Services',
      'Deductions',
      'Orders',
      'Stock',
    ].every((n) => wb1.SheetNames.includes(n)),
    'sheets: ' + wb1.SheetNames.join(', ')
  );
  ok(wb1.SheetNames[0] === 'Check', 'Check is the first sheet');
  const L1 = XLSX.utils.sheet_to_json(wb1.Sheets.Lines, { defval: '' });
  eq(L1.length, nA1 + nB1, 'Lines rows');
  eq(
    E.r2(L1.reduce((a, r) => a + r.Amount, 0)),
    E.r2(P1.stats.get('SBAY').total + P1.stats.get('SUTH').total),
    'Lines amount = register total'
  );
  ok(/XLOOKUP/.test(wb1.Sheets.Lines.E2.f || ''), 'Bucket is a live XLOOKUP on Maps: ' + (wb1.Sheets.Lines.E2.f || '').slice(0, 60));
  ok(
    L1.every((r) => r['Line ID'].split('|').length === 4),
    'Line ID = company | document | row | year'
  );
  // Check sheet: live formulas
  ok(/SUMIFS\(Lines\[Amount\]/.test(wb1.Sheets.Check.C6.f || ''), 'Check › Amount now is live');
  // saved filter: the lines still to code are shown, the coded / revenue rows hidden
  const zip = await require('jszip').loadAsync(fs.readFileSync(r1));
  const tx = await zip.file('xl/tables/table1.xml').async('string');
  ok(/<filters blank="1"\/>/.test(tx) && /notEqual" val="Revenue"/.test(tx), 'Lines opens filtered: PKG blank, not revenue');

  // ---------------------------------------------------------------- 3. coding in Excel (simulated) + month 2 with overlap and one changed amount
  console.log('3 second build: last register + new CJI3 (from the 1st of the previous month)');
  const ws = wb1.Sheets.Lines,
    rng = XLSX.utils.decode_range(ws['!ref']),
    hdr = {};
  for (let c = 0; c <= rng.e.c; c++) hdr[ws[XLSX.utils.encode_cell({ r: 0, c })].v] = c;
  const coded = new Map();
  for (let r = 1; r <= 150; r++) {
    const id = ws[XLSX.utils.encode_cell({ r, c: hdr['Line ID'] })].v;
    const pk = 'PKG-' + String(r % 7).padStart(2, '0');
    ws[XLSX.utils.encode_cell({ r, c: hdr.PKG })] = { t: 's', v: pk };
    coded.set(id, pk);
  }
  const r1c = path.join(W, 'Register_ALL_2026-09_coded.xlsx');
  XLSX.writeFile(wb1, r1c);
  const a2 = path.join(W, 'sbay_m2.xlsx'),
    b2 = path.join(W, 'suth_m2.xlsx');
  const nA2 = cutCji(path.join(ROOT, 'test/data-sbay/cji3.xlsx'), '2026-09-01', '', a2, '2026-09-30'), // one September line changed +100
    nB2 = cutCji(path.join(ROOT, 'test/data/cji3.xlsx'), '2026-08-01', '', b2);
  const P2 = E.plan([...readAll([r1c, a2, b2]), ...side], { today: '2026-11-04' });
  const S2 = P2.stats.get('SBAY'),
    U2 = P2.stats.get('SUTH');
  eq(S2.lines, full.SBAY.n, 'SBAY lines after month 2 = full CJI3');
  eq(U2.lines, full.SUTH.n, 'SUTH lines after month 2 = full CJI3');
  eq(U2.total, full.SUTH.sum, 'SUTH total = full CJI3');
  eq(S2.total, E.r2(full.SBAY.sum + 100), 'SBAY total = full CJI3 + the changed line (+100)');
  eq(S2.chg, 1, 'SBAY: 1 changed amount found');
  ok(P2.changed.length === 1 && P2.changed[0].now - P2.changed[0].was === 100, 'changed line listed with was / now');
  const sepA = full.SBAY.lines.filter((l) => l.date >= '2026-09-01' && l.date <= '2026-09-30').length;
  eq(S2.dup, sepA - 1, 'SBAY duplicates = September lines read twice (less the changed one)');
  eq(S2.nw, nA2 - sepA, 'SBAY new = lines after September');
  eq(S2.cjiDiff, 0, 'SBAY difference to CJI3 (months in the new file)');
  eq(U2.cjiDiff, 0, 'SUTH difference to CJI3');
  eq(S2.codes + U2.codes, 150, 'codes carried from the register: 150');
  const byId = new Map(P2.lines.map((l) => [l.id, l]));
  ok(
    [...coded].every(([id, pk]) => byId.get(id) && byId.get(id).pkg === pk),
    'every typed PKG is on its line again'
  );
  ok(!S2.gaps.length && !U2.gaps.length, 'no month gaps');
  const r2f = path.join(W, P2.fileName);
  fs.writeFileSync(r2f, await X.exportBook(P2));
  const L2 = XLSX.utils.sheet_to_json(XLSX.readFile(r2f).Sheets.Lines, { defval: '' });
  eq(L2.length, full.SBAY.n + full.SUTH.n, 'month 2 workbook rows');
  ok(
    XLSX.utils.sheet_to_json(XLSX.readFile(r2f).Sheets.Log, { header: 1 }).filter((r) => /^Built/.test(r[2] || '')).length === 2,
    'Log keeps both builds'
  );

  // ---------------------------------------------------------------- 4. warnings: a month gap, a register changed in Excel
  console.log('4 warnings');
  const a3 = path.join(W, 'sbay_gap.xlsx');
  cutCji(path.join(ROOT, 'test/data-sbay/cji3.xlsx'), '2026-10-01', '', a3);
  const g1 = path.join(W, 'sbay_to_aug.xlsx');
  cutCji(path.join(ROOT, 'test/data-sbay/cji3.xlsx'), '', '2026-08-31', g1);
  const Pg = E.plan(readAll([g1, a3]), { today: '2026-11-04' });
  ok(Pg.stats.get('SBAY').gaps.join() === '2026-09', 'gap September found: ' + Pg.stats.get('SBAY').gaps.join());
  ok(
    Pg.notes.some((n) => /From = 01\.09\.2026/.test(n)),
    'gap note tells the SAP From date'
  );
  const wbx = XLSX.readFile(r1c);
  const wsx = wbx.Sheets.Lines;
  wsx[XLSX.utils.encode_cell({ r: 5, c: hdr.Amount })].v += 1234; // an amount typed over in Excel
  const r1x = path.join(W, 'Register_typed_over.xlsx');
  XLSX.writeFile(wbx, r1x);
  const Pn = E.plan(readAll([r1c, a3]), { today: '2026-11-04' });
  ok(Pn.stats.get('SUTH').noFile, 'SUTH: no CJI3 this time is flagged');
  ok(
    Pn.notes.some((n) => /SUTH: no CJI3 for this project/.test(n)),
    'note: SUTH no CJI3 this time'
  );
  const Px = E.plan(readAll([r1x]), { today: '2026-11-04' });
  ok(
    Px.notes.some((n) => /differs from its export by 1,234\.00/.test(n)),
    'amount typed over in Excel is reported: ' + Px.notes.join(' | ')
  );

  // ---------------------------------------------------------------- 5. Maps.xlsx: a GL moved to another bucket, for one project only
  console.log('5 Maps.xlsx');
  const gl = P2.lines.find((l) => l.proj === 'SBAY' && l.rb === 'Material').ce;
  const mb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    mb,
    XLSX.utils.aoa_to_sheet([
      ['Project', 'GL', 'GL name', 'Bucket'],
      ['SBAY', gl, '', 'Other direct cost'],
    ]),
    'Maps'
  );
  const mf = path.join(W, 'Maps.xlsx');
  XLSX.writeFile(mb, mf);
  const Pm = E.plan(readAll([r2f, mf]), { today: '2026-11-05' });
  ok(
    Pm.lines.filter((l) => l.proj === 'SBAY' && l.ce === gl).every((l) => l.bucket === 'Other direct cost'),
    'SBAY lines on GL ' + gl + ' moved to Other direct cost'
  );
  ok(
    Pm.lines.filter((l) => l.proj === 'SUTH' && l.ce === gl).every((l) => l.bucket === l.rb),
    'SUTH lines on that GL keep the built-in rule'
  );
  const rm = path.join(W, 'maps_reg.xlsx');
  fs.writeFileSync(rm, await X.exportBook(Pm));
  const Mrows = XLSX.utils.sheet_to_json(XLSX.readFile(rm).Sheets.Maps, { range: 2, defval: '' });
  ok(
    Mrows.some((r) => r.Project === 'SBAY' && String(r.GL) === gl && r.Bucket === 'Other direct cost' && r.Key === 'SBAY|' + gl),
    'Maps sheet keeps the override with its Key'
  );

  // ---------------------------------------------------------------- 6. earlier fiscal years summarised (hidden lines keep the codes)
  // ---------------------------------------------------------------- 7. indirect mapping (pre-fill like the Tool, Indirect sheet, Maps.xlsx master)
  console.log('7 indirect mapping');
  const sal = P2.lines.filter((l) => l.ce === '30301100' && l.pre);
  ok(
    sal.length > 0 && sal.every((l) => l.pkg === 'Indirect' && l.mnl === 'OTHER' && l.ind === 'SF-01'),
    'GL 30301100 lines pre-filled: Indirect · OTHER · SF-01 (' + sal.length + ')'
  );
  ok(
    P2.lines.filter((l) => l.bucket === 'Equipment / fuel' && l.pre).every((l) => l.mnl === 'EQU'),
    'equipment lines pre-filled with MNL EQU'
  );
  ok(
    [...coded.keys()].every((id) => byId.get(id).ind === '' || !byId.get(id).pre.split('|')[0]),
    'a PKG you typed is never replaced by the pre-fill'
  );
  eq(
    P2.stats.get('SBAY').indNo + P2.stats.get('SUTH').indNo,
    P2.lines.filter(
      (l) =>
        !l.ind &&
        (l.pkg === 'Indirect' ||
          (!l.pkg && ['G&A', 'Equipment / fuel', 'Fleet / transportation', 'House rent', 'Asset depreciation'].includes(l.bucket)))
    ).length,
    'Indirect – no code counted'
  );
  const wb2 = XLSX.readFile(r2f, { cellFormula: true });
  ok(wb2.SheetNames.includes('Indirect codes'), 'Indirect codes sheet in the workbook');
  {
    // a GL moved to another code (only its Code changed): the code keeps its own name and head
    const mv = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      mv,
      XLSX.utils.aoa_to_sheet([
        ['Head', 'Code', 'Code name', 'GL'],
        ['Personnel and Manning', 'SF-02', 'Staff Salaries', '30301200'],
        ['Personnel and Manning', 'SF-02', 'In-Direct Labor', '30301300'],
        ['Personnel and Manning', 'SF-02', 'In-Direct Labor', '30301600'],
      ]),
      'Indirect codes'
    );
    XLSX.utils.book_append_sheet(mv, XLSX.utils.aoa_to_sheet([['Project', 'GL', 'GL name', 'Bucket']]), 'Maps');
    const mvf = path.join(W, 'Maps_move.xlsx');
    XLSX.writeFile(mv, mvf);
    const m = E.readFile(mvf).ind.find((x) => x.code === 'SF-02');
    ok(
      m && m.name === 'In-Direct Labor' && m.gls === '30301200 30301300 30301600',
      'a GL moved by its Code: the code keeps its name, takes the GL'
    );
  }
  {
    const ic = XLSX.utils.sheet_to_json(wb2.Sheets['Indirect codes'], { header: 1, defval: null }),
      h = ic.find((r) => r.includes('Code') && r.includes('GL'));
    const sf = ic.filter((r) => r[h.indexOf('Code')] === 'SF-01').map((r) => String(r[h.indexOf('GL')]));
    ok(sf.includes('30301100') && sf.includes('30301200') && sf.length === 4, 'Indirect codes: one row per GL (SF-01 × 4 GLs)');
    const r1 = ic.find((r) => String(r[h.indexOf('GL')]) === '30301100');
    ok(
      r1[h.indexOf('GL name')] === 'Salaries' && /^3030 /.test(r1[h.indexOf('Account group')]),
      'GL name and account group from the SAP GL tree'
    );
    eq(
      r1[h.indexOf('Amount (at export)')],
      P2.lines.filter((l) => l.ind === 'SF-01' && l.ce === '30301100').reduce((a, l) => a + l.amt, 0),
      'Indirect codes: amount per code and GL'
    );
  }
  const lh = XLSX.utils.sheet_to_json(wb2.Sheets.Lines, { header: 1 })[0];
  const cN = lh.indexOf('Indirect name');
  ok(
    cN > 0 &&
      /XLOOKUP\(Lines\[\[#This Row\],\[Indirect code\]\],IndirectCodes\[Code\]/.test(
        wb2.Sheets.Lines[XLSX.utils.encode_cell({ r: 1, c: cN })].f || ''
      ),
    'Indirect name is a live lookup on the Indirect sheet'
  );
  ok(
    !XLSX.utils.sheet_to_json(wb2.Sheets.Reports, { header: 1 }).some((r) => r[0] === 'Indirect by code (Indirect sheet)'),
    'Reports › Indirect block moved to the Indirect report sheet'
  );
  ok(
    wb2.SheetNames.indexOf('Indirect report') === 2 && wb2.SheetNames.indexOf('Expenses') === 3,
    'Indirect report and Expenses come after Reports'
  );
  tieReports(wb2, P2, 'month 2');
  ok(XLSX.utils.sheet_to_json(wb2.Sheets.Check, { header: 1 })[4].includes('Indirect – no code'), 'Check › Indirect – no code');
  // type over one pre-filled code; then a Maps.xlsx moves GL 30301100 from SF-01 to SF-02
  const L2s = wb2.Sheets.Lines,
    r2r = XLSX.utils.decode_range(L2s['!ref']),
    col = (n) => lh.indexOf(n);
  let typedId = '',
    ruleId = '';
  for (let rr = 1; rr <= r2r.e.r && (!typedId || !ruleId); rr++) {
    const g = L2s[XLSX.utils.encode_cell({ r: rr, c: col('GL') })];
    if (!g || String(g.v) !== '30301100') continue;
    const id = L2s[XLSX.utils.encode_cell({ r: rr, c: col('Line ID') })].v;
    if (!typedId) {
      L2s[XLSX.utils.encode_cell({ r: rr, c: col('Indirect code') })] = { t: 's', v: 'SP-28' };
      typedId = id;
    } else ruleId = id;
  }
  const r2t = path.join(W, 'Register_typed_ind.xlsx');
  XLSX.writeFile(wb2, r2t);
  const mi = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(mi, XLSX.utils.aoa_to_sheet([['Project', 'GL', 'GL name', 'Bucket']]), 'Maps');
  XLSX.utils.book_append_sheet(
    mi,
    XLSX.utils.aoa_to_sheet([
      ['Code', 'Name', 'Group', 'GLs'],
      ['SF-01', 'Staff Salaries', 'Personnel and Manning', '30301200 30301500 30301400'],
      ['SF-02', 'In-Direct Labor', 'Personnel and Manning', '30301300 30301100'],
    ]),
    'Indirect'
  );
  const mif = path.join(W, 'Maps_ind.xlsx');
  XLSX.writeFile(mi, mif);
  const Pi = E.plan(readAll([r2t, mif]), { today: '2026-11-08' });
  const bi = new Map(Pi.lines.map((l) => [l.id, l]));
  ok(bi.get(typedId).ind === 'SP-28', 'a code you typed over the pre-fill is kept');
  ok(bi.get(ruleId).ind === 'SF-02', 'a pre-filled code follows the new rule from Maps.xlsx (SF-02)');
  eq(Pi.stats.get('SUTH').total, full.SUTH.sum, 'totals unchanged by the indirect mapping');

  // Excel repairs a sheet whose rows or cells are out of order (LibreOffice and SheetJS do not mind)
  const zx = await require('jszip').loadAsync(fs.readFileSync(r2f));
  let order = 0;
  for (const f of Object.keys(zx.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f))) {
    const x = await zx.file(f).async('string');
    let pr = 0;
    for (const m of x.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/g)) {
      if (+m[1] <= pr) order++;
      pr = +m[1];
      let pc = 0;
      for (const c of m[2].matchAll(/<c r="([A-Z]+)(\d+)"/g)) {
        const n = [...c[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
        if (c[2] !== m[1] || n <= pc) order++;
        pc = n;
      }
    }
  }
  eq(order, 0, 'every sheet: rows and cells in order (Excel opens without repair)');

  console.log('6 earlier fiscal years');
  const Pe = E.plan(readAll([r2f]), { today: '2026-11-06', early: 'sum' });
  const nEarly = Pe.lines.filter((l) => l.early).length;
  ok(nEarly > 0, 'earlier-year lines summarised: ' + nEarly);
  const re = path.join(W, 'early.xlsx');
  fs.writeFileSync(re, await X.exportBook(Pe));
  const we = XLSX.readFile(re);
  ok(we.SheetNames.includes('Earlier years') && we.SheetNames.includes('Earlier lines'), 'Earlier years + hidden Earlier lines');
  tieReports(XLSX.readFile(re, { cellFormula: true }), Pe, 'earlier years summarised');
  const Pe2 = E.plan(readAll([re]), { today: '2026-11-07', early: 'sum' });
  eq(Pe2.stats.get('SUTH').total, full.SUTH.sum, 'SUTH total kept through the summary');
  eq(Pe2.lines.length, full.SBAY.n + full.SUTH.n, 'all lines kept through the summary');
  const byE = new Map(Pe2.lines.map((l) => [l.id, l]));
  ok(
    [...coded].every(([id, pk]) => byE.get(id).pkg === pk),
    'codes of summarised lines kept'
  );

  console.log(`\nRegister Builder: ${pass} passed · ${fail} failed · ${Math.round((Date.now() - t0) / 1000)} s   (files in ${W})`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
