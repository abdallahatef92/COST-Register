'use strict';
// Register Builder – writes Register_ALL_yyyy-mm.xlsx (Excel 365) from a plan (engine.plan).
const { Book, S, colL } = require('./xlsxw');
const { LC, EC, EF, NO_MAP, KIND_LABEL, VERSION, addM, ymLong, r2 } = require('./engine');
const { BUCKET_IDS } = require('../../src/rules');
const IND = require('./indirect');

const NAVY = '1F3864',
  GOLD = 'BF8F00',
  GREY = '7F7F7F';
const COST_BUCKETS = BUCKET_IDS.filter((b) => b !== 'Revenue' && b !== 'Unclassified');
const RAW_SHEETS = [
  ['zscprg01', 'Certificates', 'ZSCPRG01 – subcontractor certificates'],
  ['zscsrv1', 'Services', 'ZSCSRV1 – PO services (ordered quantities and prices)'],
  ['zscd04', 'Deductions', 'ZSCD04 – subcontractor deductions'],
  ['zintc1', 'Orders', 'ZINTC1 – internal orders (equipment, fuel, fleet, house rent)'],
  ['mb52', 'Stock', 'MB52 – stock'],
];
const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q = (s) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : `'${s.replace(/'/g, "''")}'`);
const fq = (s) => '"' + String(s).replace(/"/g, '""') + '"';

async function exportBook(P, type = 'nodebuffer') {
  const B = new Book(),
    projects = P.projects,
    live = P.lines.filter((l) => !l.early),
    early = P.lines.filter((l) => l.early),
    hasEarly = early.length > 0;
  const ci = (f) => LC.findIndex((c) => c[1] === f); // 0-based column in Lines
  const T = (f) => `Lines[${LC[ci(f)][0]}]`;
  const TR = (f) => `Lines[[#This Row],[${LC[ci(f)][0]}]]`;
  const IND_NAME_F = `_xlfn.XLOOKUP(${TR('ind')},Indirect[Code],Indirect[Name],"")`;
  const BUCKET_F = `_xlfn.XLOOKUP(${TR('proj')}&"|"&${TR('ce')},Maps[Key],Maps[Bucket],_xlfn.XLOOKUP("ALL|"&${TR('ce')},Maps[Key],Maps[Bucket],${TR('rb')}))`;

  // ------------------------------------------------ Check (opens first)
  const ck = B.sheet('Check', { tab: NAVY, grid: false, active: true, cols: [16, 11, 18, 18, 14, 16, 10, 10, 30] });
  // ------------------------------------------------ Reports, PO register
  const rp = B.sheet('Reports', {
    tab: NAVY,
    grid: false,
    cols: [26, 16, ...new Array(12).fill(13), 15, 16, 15, 9],
    freeze: { x: 1, y: 0 },
  });
  const po = B.sheet('PO register', { tab: NAVY, freeze: { x: 2, y: 4 }, cols: [9, 13, 30, 26, 16, 16, 15, 16, 16, 16] });
  // ------------------------------------------------ Lines
  const ln = B.sheet('Lines', { tab: GOLD, freeze: { x: 1, y: 1 }, cols: LC.map((c) => c[2]) });
  const maps = B.sheet('Maps', { tab: GOLD, freeze: { x: 0, y: 3 }, cols: [10, 12, 30, 22, 22, 18, 40] });
  const bud = B.sheet('Budget', { tab: GOLD, freeze: { x: 0, y: 3 }, cols: [10, 26, 18, 18] });
  const ins = B.sheet('Indirect', { tab: GOLD, freeze: { x: 0, y: 3 }, cols: [12, 46, 36, 60] });
  const lg = B.sheet('Log', { tab: GREY, cols: [18, 18, 70, 80] });

  // Lines: header + rows; the saved filter shows the lines still to code (PKG blank, not revenue)
  const LST = LC.map((c) => (c[3] === 'amt' ? S.amt : c[3] === 'qty' ? S.qty : c[3] === 'in' ? S.input : 0));
  ln.row(
    1,
    LC.map((c) => ({ v: c[0], s: c[3] === 'in' ? S.headIn : S.head })),
    { ht: 30 }
  );
  let r = 2;
  const fPkg = ci('pkg'),
    fB = ci('bucket');
  const PRE_I = { pkg: 0, mnl: 1, ind: 2 };
  const preOf = (l, f) => (l.pre && PRE_I[f] !== undefined ? l.pre.split('|')[PRE_I[f]] : '');
  for (const l of live) {
    const cells = LC.map((c) => {
      const f = c[1],
        v = l[f];
      if (f === 'bucket') return { f: BUCKET_F, v: l.bucket };
      if (f === 'indName') return { f: IND_NAME_F, v: l.indName || '' };
      if (f === 'ym') return v ? { v: v + '-01', t: 'd', s: S.month } : null;
      if (c[3] === 'date') return v ? { v, t: 'd' } : null;
      if (c[3] === 'amt') return { v: l.amt };
      if (c[3] === 'qty') return l.qty ? { v: l.qty } : null;
      if (c[3] === 'in') return { v: v || '', s: v && preOf(l, f) === v ? S.preset : S.input };
      return v === undefined || v === '' ? null : { v: String(v) };
    });
    ln.row(r++, cells, { st: LST, hidden: !!(l.pkg || l.bucket === 'Revenue'), fill: true });
  }
  if (!live.length) ln.row(r++, []);
  ln.table(
    'Lines',
    1,
    1,
    LC.map((c) => ({ name: c[0], f: c[1] === 'bucket' ? BUCKET_F : c[1] === 'indName' ? IND_NAME_F : null })),
    live.length,
    [
      { col: fPkg, blank: true },
      { col: fB, notEqual: 'Revenue' },
    ]
  );

  // Maps: overrides + every GL seen (blank Bucket = the built-in rule)
  maps.row(1, [{ v: 'Maps – GL → bucket', s: S.title }]);
  maps.row(2, [
    {
      v: 'Type a Bucket to move a GL away from the built-in rule (Project blank = all projects). Leave Bucket empty to keep the rule. Save this sheet as Maps.xlsx to share it.',
      s: S.note,
    },
  ]);
  const MH = ['Project', 'GL', 'GL name', 'Built-in rule', 'Bucket', 'Key', 'Note'];
  maps.row(
    3,
    MH.map((h) => ({ v: h, s: h === 'Bucket' || h === 'Project' ? S.headIn : S.head })),
    { ht: 30 }
  );
  const mrows = [];
  const seenKey = new Set();
  for (const m of P.maps) {
    const g = P.glList.find((x) => x.gl === m.gl);
    mrows.push({
      proj: m.proj,
      gl: m.gl,
      cen: m.cen || (g ? g.cen : ''),
      rb: g ? g.rb : '',
      bucket: m.bucket,
      note: g && g.mixed ? 'rule differs by document type' : '',
    });
    seenKey.add((m.proj || '') + '|' + m.gl);
  }
  for (const g of P.glList)
    if (!seenKey.has('|' + g.gl))
      mrows.push({ proj: '', gl: g.gl, cen: g.cen, rb: g.rb, bucket: '', note: g.mixed ? 'rule differs by document type' : '' });
  mrows.sort((a, b) => (a.gl < b.gl ? -1 : a.gl > b.gl ? 1 : a.proj < b.proj ? -1 : 1));
  const KEY_F =
    'IF(OR(Maps[[#This Row],[Bucket]]="",Maps[[#This Row],[GL]]=""),"",IF(Maps[[#This Row],[Project]]="","ALL",Maps[[#This Row],[Project]])&"|"&Maps[[#This Row],[GL]])';
  r = 4;
  for (const m of mrows)
    maps.row(r++, [
      { v: m.proj, s: S.input },
      { v: m.gl },
      { v: m.cen },
      { v: m.rb },
      { v: m.bucket, s: S.input },
      { f: KEY_F, v: m.bucket && m.gl ? (m.proj || 'ALL') + '|' + m.gl : '' },
      m.note ? { v: m.note, s: S.note } : null,
    ]);
  if (!mrows.length) maps.row(r++, [{ v: '', s: S.input }, null, null, null, { v: '', s: S.input }, { f: KEY_F, v: '' }]);
  maps.table(
    'Maps',
    3,
    1,
    MH.map((h) => ({ name: h, f: h === 'Key' ? KEY_F : null })),
    Math.max(mrows.length, 1)
  );

  // Indirect: the codes, their group and the GLs that take each code (copy of Maps.xlsx › Indirect, the master)
  ins.row(1, [{ v: 'Indirect – GL → indirect code', s: S.title }]);
  ins.row(2, [
    {
      v: 'Copy of the shared list in Maps.xlsx (sheet Indirect), which wins when it is dropped. Lines on G&A, Equipment / fuel, Fleet, House rent and Depreciation with no code get PKG Indirect, MNL OTHER / EQU and the code of their GL. GL 30103100 (equipment): the code comes from the equipment name.',
      s: S.note,
    },
  ]);
  const IH = ['Code', 'Name', 'Group', 'GLs'];
  ins.row(
    3,
    IH.map((h) => ({ v: h, s: h === 'GLs' ? S.headIn : S.head })),
    { ht: 30 }
  );
  let ri = 4;
  for (const x of P.indRows) ins.row(ri++, [x.code, x.name || null, x.group || null, { v: x.gls || '', s: S.input }]);
  ins.table(
    'Indirect',
    3,
    1,
    IH.map((h) => ({ name: h })),
    P.indRows.length
  );

  // Lists (hidden): projects and buckets for the pick lists
  const lists = B.sheet('Lists', { state: 'hidden' });
  const pickP = [...projects, 'All'],
    pickB = [...COST_BUCKETS, 'Revenue'];
  lists.row(1, ['Project', 'Bucket']);
  for (let i = 0; i < Math.max(pickP.length, pickB.length); i++) lists.row(i + 2, [pickP[i] || null, pickB[i] || null]);
  maps.validation(`E4:E${Math.max(4, 3 + mrows.length + 200)}`, `Lists!$B$2:$B$${pickB.length + 1}`);
  maps.validation(`A4:A${Math.max(4, 3 + mrows.length + 200)}`, `Lists!$A$2:$A$${pickP.length}`);

  // Budget: one row per project × cost bucket (you type; carried from last month)
  bud.row(1, [{ v: 'Budget per project and bucket', s: S.title }]);
  bud.row(2, [{ v: 'Type the budget (yellow). Carried to next month. Reports › Budget vs actual reads this table.', s: S.note }]);
  bud.row(
    3,
    ['Project', 'Bucket', 'Budget', 'Actual to date'].map((h) => ({ v: h, s: h === 'Budget' ? S.headIn : S.head })),
    { ht: 30 }
  );
  const bmap = new Map(P.budget.map((b) => [b.proj + '|' + b.bucket, b.budget]));
  const brows = [];
  for (const p of projects.filter((p) => p !== 'Unassigned')) for (const b of COST_BUCKETS) brows.push([p, b, bmap.get(p + '|' + b) || 0]);
  for (const b of P.budget) if (!brows.some((x) => x[0] === b.proj && x[1] === b.bucket)) brows.push([b.proj, b.bucket, b.budget]);
  const EARLY_T = hasEarly ? 'EarlierYears' : null;
  const actualF = (p, b) =>
    `SUMIFS(${T('amt')},${T('proj')},${p},${T('bucket')},${b})` +
    (EARLY_T ? `+SUMIFS(${EARLY_T}[Amount],${EARLY_T}[Project],${p},${EARLY_T}[Bucket],${b})` : '');
  const sumBy = (fn) => r2(P.lines.filter(fn).reduce((a, l) => a + l.amt, 0));
  r = 4;
  for (const [p, b, v] of brows)
    bud.row(r++, [
      { v: p },
      { v: b },
      { v: v || 0, s: S.amtIn },
      {
        f: actualF('Budget[[#This Row],[Project]]', 'Budget[[#This Row],[Bucket]]'),
        v: sumBy((l) => l.proj === p && l.bucket === b),
        s: S.int,
      },
    ]);
  bud.table(
    'Budget',
    3,
    1,
    [
      { name: 'Project' },
      { name: 'Bucket' },
      { name: 'Budget' },
      { name: 'Actual to date', f: actualF('Budget[[#This Row],[Project]]', 'Budget[[#This Row],[Bucket]]') },
    ],
    brows.length
  );

  // ------------------------------------------------ the SAP files as they are (Project column in front)
  const rawRef = {}; // kind → { sheet, col(name) → letter }
  for (const [k, name, label] of RAW_SHEETS) {
    const x = P.raw[k];
    if (!x) continue;
    const ws = B.sheet(name, {
      tab: GREY,
      freeze: { x: 1, y: 3 },
      cols: [9, ...x.head.map((h) => Math.min(30, Math.max(9, h.length + 2)))],
    });
    ws.row(1, [{ v: label, s: S.title }]);
    ws.row(2, [
      {
        v: `From: ${x.names.join(', ')} · ${x.rows.length.toLocaleString('en-US')} rows · Project added from the WBS / plant of each row`,
        s: S.note,
      },
    ]);
    ws.row(
      3,
      ['Project', ...x.head].map((h) => ({ v: h, s: S.head })),
      { ht: 30 }
    );
    let rr = 4;
    for (const row of x.rows)
      ws.row(
        rr++,
        row.map((v) =>
          v === null || v === '' ? null : v instanceof Date ? { v, s: S.date } : typeof v === 'number' ? { v } : { v: String(v) }
        )
      );
    ws.af = `A3:${colL(x.head.length + 1)}${Math.max(rr - 1, 3)}`;
    const cols = new Map();
    ['Project', ...x.head].forEach((h, i) => cols.set(h, colL(i + 1)));
    rawRef[k] = { sheet: name, cols, last: Math.max(rr - 1, 4) };
  }

  // ------------------------------------------------ Earlier years (summary) + Earlier lines (hidden, with codes)
  if (hasEarly) {
    const ey = B.sheet('Earlier years', { tab: GREY, freeze: { x: 0, y: 3 }, cols: [9, 9, 22, 12, 9, 16] });
    ey.row(1, [{ v: `Earlier fiscal years (before ${P.fyMax}) – one line per project, month, bucket and PKG`, s: S.title }]);
    ey.row(2, [
      {
        v: `${early.length.toLocaleString('en-US')} lines summarised. Their lines and codes are kept on the hidden sheet "Earlier lines" (read back next month).`,
        s: S.note,
      },
    ]);
    const H = ['Project', 'Month', 'Bucket', 'PKG', 'Indirect code', 'Lines', 'Amount'];
    ey.row(
      3,
      H.map((h) => ({ v: h, s: S.head }))
    );
    const g = new Map();
    for (const l of early) {
      const k = [l.proj, l.ym, l.bucket, l.pkg, l.ind].join('\u0001');
      const x = g.get(k) || { proj: l.proj, ym: l.ym, bucket: l.bucket, pkg: l.pkg, ind: l.ind, n: 0, amt: 0 };
      x.n++;
      x.amt += l.amt;
      g.set(k, x);
    }
    const rows = [...g.values()].sort((a, b) =>
      a.proj < b.proj ? -1 : a.proj > b.proj ? 1 : a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : a.bucket < b.bucket ? -1 : 1
    );
    let rr = 4;
    for (const x of rows)
      ey.row(rr++, [
        x.proj,
        { v: x.ym + '-01', t: 'd', s: S.month },
        x.bucket,
        x.pkg || null,
        x.ind || null,
        { v: x.n, s: S.int },
        { v: r2(x.amt), s: S.amt },
      ]);
    ey.table(
      'EarlierYears',
      3,
      1,
      H.map((h) => ({ name: h })),
      rows.length
    );
    const el = B.sheet('Earlier lines', { state: 'hidden' });
    el.row(1, EC);
    let re = 2;
    for (const l of early)
      el.row(
        re++,
        EF.map((f) => (f === 'amt' ? { v: l.amt } : l[f] ? { v: String(l[f]) } : null))
      );
  }

  // lines with no indirect code that need one: PKG Indirect, or an indirect bucket and no PKG
  const IBK = '{' + IND.IND_BK.map(fq).join(',') + '}';
  const indNoF = (fn, extra, pc) => {
    const val = fn === 'SUMIFS' ? `${T('amt')},` : '';
    return `${fn}(${val}${T('proj')},${pc},${T('ind')},"",${T('pkg')},"Indirect"${extra})+SUM(${fn}(${val}${T('proj')},${pc},${T('ind')},"",${T('pkg')},"",${T('bucket')},${IBK}${extra}))`;
  };
  // ------------------------------------------------ Check
  const crit = (c) => `$A${c}`;
  ck.row(1, [{ v: `Register – all projects · cut ${P.cut ? sapD(P.cut) : '—'}`, s: S.title }]);
  ck.row(2, [
    {
      v: `Built ${sapD(P.today)} by Register Builder v${VERSION} · ${projects.length} project${projects.length === 1 ? '' : 's'} · ${P.lines.length.toLocaleString('en-US')} lines`,
      s: S.note,
    },
  ]);
  ck.row(3, [
    {
      v: `Next month – type in SAP: CJI3N · layout FICO2 · all projects · Posting date From ${P.next.from} To ${P.next.to} · no hit limit. Each quarter and at year-end: Posting date From blank.`,
      s: S.note,
    },
  ]);
  const CH = [
    'Project',
    'Lines',
    'Amount now',
    'Amount at export',
    'Edited since export',
    'Ties to CJI3 (at build)',
    'To code (lines)',
    'To code (amount)',
    'Done %',
    'No map',
    'Indirect – no code',
    'Months',
  ];
  ck.o.cols = [16, 11, 18, 18, 14, 15, 11, 17, 9, 9, 11, 40];
  ck.row(
    5,
    CH.map((h) => ({ v: h, s: S.head })),
    { ht: 32 }
  );
  r = 6;
  const pr0 = r;
  const monthsTxt = (s) =>
    s.noFile
      ? '⚠ no CJI3 for this project this time'
      : s.gaps.length
        ? '⚠ gap ' + s.gaps.map(ymLong).join(', ')
        : s.behind && s.behind.length
          ? `⚠ no ${s.behind.map(ymLong).join(', ')} yet (CJI3 ends ${ymLong(s.last)})`
          : s.first
            ? `✓ ${ymLong(s.first)} – ${ymLong(s.last)}`
            : '—';
  let codable = 0;
  for (const p of projects) {
    const s = P.stats.get(p);
    const totF =
      `SUMIFS(${T('amt')},${T('proj')},${crit(r)})` + (hasEarly ? `+SUMIFS(EarlierYears[Amount],EarlierYears[Project],${crit(r)})` : '');
    const linesF = `COUNTIFS(${T('proj')},${crit(r)})` + (hasEarly ? `+SUMIFS(EarlierYears[Lines],EarlierYears[Project],${crit(r)})` : '');
    const todo = `${T('proj')},${crit(r)},${T('pkg')},"",${T('bucket')},"<>Revenue"`;
    const nCod = P.lines.filter((l) => l.proj === p && !l.early && l.bucket !== 'Revenue').length;
    codable += nCod;
    const warn = s.noFile || s.gaps.length || (s.behind && s.behind.length);
    ck.row(r, [
      { v: p, s: S.bold },
      { f: linesF, v: s.lines, s: S.int },
      { f: totF, v: s.total, s: S.amt },
      { v: s.total, s: S.amt },
      { f: `C${r}-D${r}`, v: 0, s: S.amt },
      { v: s.cjiDiff, s: S.amt },
      { f: `COUNTIFS(${todo})`, v: s.toCode, s: S.int },
      { f: `SUMIFS(${T('amt')},${todo},${T('amt')},">0")-SUMIFS(${T('amt')},${todo},${T('amt')},"<0")`, v: s.toCodeAmt, s: S.int },
      {
        f: `IFERROR(1-G${r}/COUNTIFS(${T('proj')},${crit(r)},${T('bucket')},"<>Revenue"),"")`,
        v: nCod ? 1 - s.toCode / nCod : '',
        s: S.pct,
      },
      { f: `COUNTIFS(${T('proj')},${crit(r)},${T('bucket')},${fq(NO_MAP)})`, v: s.noMap, s: S.int },
      { f: indNoF('COUNTIFS', '', crit(r)), v: s.indNo, s: S.int },
      { v: monthsTxt(s), s: warn ? S.warn : 0 },
    ]);
    r++;
  }
  const pr1 = r - 1;
  const sumC = (c, s) => ({ f: `SUM(${c}${pr0}:${c}${pr1})`, v: 0, s });
  const tot = r2(P.lines.reduce((a, l) => a + l.amt, 0));
  const sv = [...P.stats.values()];
  const tc = sv.reduce((a, s) => a + s.toCode, 0);
  ck.row(r, [
    { v: 'Total', s: S.textB },
    { ...sumC('B', S.intB), v: P.lines.length },
    { ...sumC('C', S.amtB), v: tot },
    { ...sumC('D', S.amtB), v: tot },
    { ...sumC('E', S.amtB), v: 0 },
    { ...sumC('F', S.amtB), v: r2(sv.reduce((a, s) => a + s.cjiDiff, 0)) },
    { ...sumC('G', S.intB), v: tc },
    { ...sumC('H', S.intB), v: r2(sv.reduce((a, s) => a + s.toCodeAmt, 0)) },
    { f: `IFERROR(1-G${r}/COUNTIFS(${T('bucket')},"<>Revenue"),"")`, v: codable ? 1 - tc / codable : '', s: S.pct },
    { ...sumC('J', S.intB), v: sv.reduce((a, s) => a + s.noMap, 0) },
    { ...sumC('K', S.intB), v: sv.reduce((a, s) => a + s.indNo, 0) },
  ]);
  ck.redIfNot0(`E${pr0}:F${r}`);
  ck.redIfAbove0(`J${pr0}:K${r}`);
  r += 2;
  [
    'Edited since export: must stay 0 – it shows a row deleted or an amount typed over in Excel since this file was built.',
    'Ties to CJI3 (at build): the register against the new CJI3 file, for the months the file covers – must be 0 (CJI3 is the source of truth).',
    "Duplicates: lines of last month's register that the new CJI3 brings again (it starts on the 1st of the previous month) – skipped, never counted twice.",
    'To code: lines with no PKG (revenue is not coded). Lines shows them first, largest amount first. No map: a GL with no bucket – type one on the Maps sheet.',
    'Indirect – no code: lines with PKG Indirect (or an indirect bucket and no PKG) and no Indirect code – add the GL to a code on the Indirect sheet, or type the code.',
    'Pre-filled (italic in the yellow columns): PKG Indirect, MNL and the Indirect code written by the rule; type over them to change – your value is kept.',
    'Log: every build of this register – when, who, what came in and from which files.',
  ].forEach((t) => ck.row(r++, [{ v: t, s: S.note }]));
  r++;
  // this month's files
  ck.row(r++, [
    { v: 'Files read', s: S.sub },
    { v: '', s: S.sub },
    { v: '', s: S.sub },
  ]);
  for (const f of P.files) ck.row(r++, [f.name, KIND_LABEL[f.kind] || f.kind, { v: f.rows, s: S.int }]);
  r++;
  // per project: new / duplicates / changed
  ck.row(
    r++,
    ['This update', 'CJI3 rows read', 'New lines', 'Duplicates ignored', 'Changed amount', 'Codes carried'].map((v) => ({ v, s: S.sub }))
  );
  for (const p of projects) {
    const s = P.stats.get(p);
    ck.row(r++, [
      p,
      { v: s.read, s: S.int },
      { v: s.nw, s: S.int },
      { v: s.dup, s: S.int },
      { v: s.chg, s: S.int },
      { v: s.codes, s: S.int },
    ]);
  }
  r++;
  if (P.changed.length) {
    ck.row(
      r++,
      ['Changed amounts since last month', 'Line ID', 'GL', 'Was', 'Now', 'Difference'].map((v) => ({ v, s: S.sub }))
    );
    for (const c of P.changed)
      ck.row(r++, [c.proj, c.id, c.ce, { v: c.was, s: S.amt }, { v: c.now, s: S.amt }, { v: r2(c.now - c.was), s: S.amt }]);
    r++;
  }
  const miss = projects.flatMap((p) => P.stats.get(p).missing.map((m) => ({ ...m, proj: p })));
  if (miss.length) {
    ck.row(
      r++,
      ['In the register, not in the new CJI3 (same months)', 'Line ID', 'GL', 'Month', 'Amount'].map((v) => ({ v, s: S.sub }))
    );
    for (const m of miss.slice(0, 2000)) ck.row(r++, [m.proj, m.id, m.ce, m.ym, { v: m.amt, s: S.amt }]);
    r++;
  }

  // ------------------------------------------------ Reports: pick a project (or All)
  rp.row(1, [{ v: 'Reports', s: S.title }]);
  rp.row(2, [
    { v: 'Project', s: S.bold },
    { v: projects[0] === 'Unassigned' ? 'All' : 'All', s: S.pick },
    { v: '◀ pick a project or All', s: S.note },
  ]);
  rp.validation('B2', `Lists!$A$2:$A$${pickP.length + 1}`);
  rp.row(
    3,
    [
      { v: 'helper (hidden): the project the formulas read', s: S.note },
      { f: 'IF(B2="All","*",B2)', v: '*', s: S.note },
    ],
    { hidden: true }
  );
  const months = [];
  const lastYm = (P.cut || P.today).slice(0, 7);
  for (let k = 11; k >= 0; k--) months.push(addM(lastYm, -k));
  const RH = ['Bucket', 'Before ' + ymLong(months[0]), ...months.map(ymLong), 'To date'];
  r = 5;
  rp.row(r++, [{ v: 'Cost by bucket and month', s: S.sub }]);
  const hr = r;
  rp.row(r++, [...RH.map((h) => ({ v: h, s: S.head })), null], { ht: 30 });
  // hidden helper row with the month keys (yyyy-mm) the formulas read
  rp.row(
    r++,
    [
      { v: 'helper (hidden): month keys', s: S.note },
      { v: months[0] + '-01', t: 'd', s: S.month },
      ...months.map((m) => ({ v: m + '-01', t: 'd', s: S.month })),
    ],
    { hidden: true }
  );
  const keyRow = r - 1;
  const rowsB = [...COST_BUCKETS, NO_MAP];
  const b0 = r;
  // cached results for "All" (Excel recalculates on open)
  const colVals = (fn) => [sumBy((l) => fn(l) && l.ym < months[0]), ...months.map((m) => sumBy((l) => !l.early && fn(l) && l.ym === m))];
  const tots = new Array(months.length + 2).fill(0);
  const toDate = {};
  for (const b of rowsB) {
    const vals = colVals((l) => l.bucket === b),
      td = r2(vals.reduce((a, v) => a + v, 0));
    toDate[b] = td;
    vals.forEach((v, k) => (tots[k] += v));
    tots[months.length + 1] += td;
    const cells = [{ v: b, s: b === NO_MAP ? S.warn : 0 }];
    cells.push({
      f:
        `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('bucket')},$A${r},${T('ym')},"<"&$B$${keyRow})` +
        (hasEarly ? `+SUMIFS(EarlierYears[Amount],EarlierYears[Project],$B$3,EarlierYears[Bucket],$A${r})` : ''),
      v: vals[0],
      s: S.int,
    });
    months.forEach((m, k) => {
      const c = colL(3 + k);
      cells.push({ f: `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('bucket')},$A${r},${T('ym')},${c}$${keyRow})`, v: vals[k + 1], s: S.int });
    });
    cells.push({ f: `SUM(B${r}:${colL(2 + months.length)}${r})`, v: td, s: S.intB });
    rp.row(r++, cells);
  }
  const b1 = r - 1;
  const totRow = [{ v: 'Total cost', s: S.textB }];
  for (let k = 0; k < months.length + 2; k++) {
    const c = colL(2 + k);
    totRow.push({ f: `SUM(${c}${b0}:${c}${b1})`, v: r2(tots[k]), s: S.intB });
  }
  rp.row(r++, totRow);
  const rv = colVals((l) => l.bucket === 'Revenue');
  const revCells = [{ v: 'Revenue (GL 4…, client deductions) – shown apart, not in the cost total', s: S.note }];
  revCells.push({
    f:
      `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('bucket')},"Revenue",${T('ym')},"<"&$B$${keyRow})` +
      (hasEarly ? `+SUMIFS(EarlierYears[Amount],EarlierYears[Project],$B$3,EarlierYears[Bucket],"Revenue")` : ''),
    v: rv[0],
    s: S.int,
  });
  months.forEach((m, k) =>
    revCells.push({
      f: `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('bucket')},"Revenue",${T('ym')},${colL(3 + k)}$${keyRow})`,
      v: rv[k + 1],
      s: S.int,
    })
  );
  revCells.push({ f: `SUM(B${r}:${colL(2 + months.length)}${r})`, v: r2(rv.reduce((a, v) => a + v, 0)), s: S.int });
  rp.row(r++, revCells);
  const toDateCol = colL(3 + months.length);
  r++;
  // Budget vs actual
  rp.row(r++, [{ v: 'Budget vs actual (Budget sheet)', s: S.sub }]);
  rp.row(
    r++,
    ['Bucket', 'Budget', 'Actual to date', 'Remaining', '% used'].map((h) => ({ v: h, s: S.head })),
    { ht: 30 }
  );
  const v0 = r;
  let tb = 0,
    ta = 0;
  rowsB.forEach((b, k) => {
    const src = b0 + k,
      bv = r2(brows.filter((x) => x[1] === b).reduce((a, x) => a + (x[2] || 0), 0)),
      av = toDate[b];
    tb += bv;
    ta += av;
    rp.row(r, [
      { v: b, s: b === NO_MAP ? S.warn : 0 },
      { f: `SUMIFS(Budget[Budget],Budget[Project],$B$3,Budget[Bucket],$A${r})`, v: bv, s: S.int },
      { f: `${toDateCol}${src}`, v: av, s: S.int },
      { f: `B${r}-C${r}`, v: r2(bv - av), s: S.int },
      { f: `IF(B${r}=0,"",C${r}/B${r})`, v: bv ? av / bv : '', s: S.pct },
    ]);
    r++;
  });
  rp.row(r, [
    { v: 'Total cost', s: S.textB },
    { f: `SUM(B${v0}:B${r - 1})`, v: r2(tb), s: S.intB },
    { f: `SUM(C${v0}:C${r - 1})`, v: r2(ta), s: S.intB },
    { f: `B${r}-C${r}`, v: r2(tb - ta), s: S.intB },
    { f: `IF(B${r}=0,"",C${r}/B${r})`, v: tb ? ta / tb : '', s: S.pct },
  ]);
  r += 2;
  // Indirect by code (groups of the Indirect sheet)
  rp.row(r++, [{ v: 'Indirect by code (Indirect sheet)', s: S.sub }]);
  rp.row(
    r++,
    ['Group / code', 'Name', 'Before ' + ymLong(months[0]), ...months.map(ymLong), 'To date'].map((h) => ({ v: h, s: S.head })),
    { ht: 30 }
  );
  const iw = months.length + 1; // value columns before To date: Before + 12 months
  const isNoCode = (l) => !l.ind && (IND.isIndPkg(l.pkg) || (!l.pkg && IND.IND_BK.includes(l.bucket)));
  const valsBy = (fn) => [sumBy((l) => fn(l) && l.ym < months[0]), ...months.map((m) => sumBy((l) => !l.early && fn(l) && l.ym === m))];
  const groups = [];
  for (const x of P.indRows) {
    let g = groups.find((y) => y.n === (x.group || 'Other'));
    if (!g) groups.push((g = { n: x.group || 'Other', c: [] }));
    g.c.push(x);
  }
  const grpRows = [];
  const itot = new Array(iw + 1).fill(0);
  for (const g of groups) {
    const gr = r++;
    grpRows.push(gr);
    const first = r;
    const gv = new Array(iw + 1).fill(0);
    for (const x of g.c) {
      const v = valsBy((l) => l.ind === x.code),
        td = r2(v.reduce((a, b) => a + b, 0));
      v.forEach((a, k) => (gv[k] += a));
      gv[iw] += td;
      const cells = [{ v: x.code }, { v: x.name || '' }];
      cells.push({
        f:
          `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('ind')},$A${r},${T('ym')},"<"&$B$${keyRow})` +
          (hasEarly ? `+SUMIFS(EarlierYears[Amount],EarlierYears[Project],$B$3,EarlierYears[Indirect code],$A${r})` : ''),
        v: v[0],
        s: S.int,
      });
      months.forEach((m, k) =>
        cells.push({
          f: `SUMIFS(${T('amt')},${T('proj')},$B$3,${T('ind')},$A${r},${T('ym')},${colL(3 + k)}$${keyRow})`,
          v: v[k + 1],
          s: S.int,
        })
      );
      cells.push({ f: `SUM(C${r}:${colL(2 + iw)}${r})`, v: td, s: S.intB });
      rp.row(r++, cells);
    }
    const last = r - 1;
    const gc = [
      { v: g.n, s: S.sub },
      { v: '', s: S.sub },
    ];
    for (let k = 0; k <= iw; k++) {
      const c = colL(3 + k);
      gc.push({ f: `SUM(${c}${first}:${c}${last})`, v: r2(gv[k]), s: S.intB });
      itot[k] += gv[k];
    }
    rp.row(gr, gc);
  }
  // indirect lines with no code
  const nv = valsBy(isNoCode),
    ntd = r2(nv.reduce((a, b) => a + b, 0));
  const nr = r;
  const nc = [{ v: '⚠ Indirect – no code', s: S.warn }, { v: '' }];
  nc.push({ f: indNoF('SUMIFS', `,${T('ym')},"<"&$B$${keyRow}`, '$B$3'), v: nv[0], s: S.int });
  months.forEach((m, k) => nc.push({ f: indNoF('SUMIFS', `,${T('ym')},${colL(3 + k)}$${keyRow}`, '$B$3'), v: nv[k + 1], s: S.int }));
  nc.push({ f: `SUM(C${r}:${colL(2 + iw)}${r})`, v: ntd, s: S.intB });
  rp.row(r++, nc);
  nv.forEach((a, k) => (itot[k] += a));
  itot[iw] += ntd;
  const tc2 = [
    { v: 'Total indirect', s: S.textB },
    { v: '', s: S.textB },
  ];
  for (let k = 0; k <= iw; k++) {
    const c = colL(3 + k);
    tc2.push({ f: grpRows.map((x) => `${c}${x}`).join('+') + `+${c}${nr}`, v: r2(itot[k]), s: S.intB });
  }
  rp.row(r++, tc2);
  r++;
  rp.row(r++, [{ v: 'PO register: see the "PO register" sheet (all projects, filter by Project).', s: S.note }]);
  void hr;

  // ------------------------------------------------ PO register: ordered (ZSCSRV1), certified (ZSCPRG01), deductions (ZSCD04), cost in CJI3
  po.row(1, [{ v: 'PO register – all projects', s: S.title }]);
  po.row(2, [
    {
      v: `Ordered = ZSCSRV1 PO Service Price · Certified = ZSCPRG01 SC Work Current Cost · Deductions = ZSCD04 This Period Deduction · Cost in CJI3 = Lines with this PO (subcontractor buckets). Use the filter on Project.`,
      s: S.note,
    },
  ]);
  const PH = [
    'Project',
    'PO',
    'Subcontractor',
    'Type of works',
    'Ordered',
    'Certified',
    'Deductions',
    'Cost in CJI3',
    'Ordered − certified',
    'Certified − cost in CJI3',
  ];
  po.row(
    4,
    PH.map((h) => ({ v: h, s: S.head })),
    { ht: 30 }
  );
  const poMap = new Map();
  const addPo = (proj, p, sup, tow) => {
    if (!p) return;
    const x = poMap.get(p) || { proj, po: p, sup: '', tow: '' };
    if (!x.sup && sup) x.sup = sup;
    if (!x.tow && tow) x.tow = tow;
    if ((!x.proj || x.proj === 'Unassigned') && proj) x.proj = proj;
    poMap.set(p, x);
  };
  const rawCol = (k, h) => (P.raw[k] ? P.raw[k].head.indexOf(h) + 1 : -1); // index in the row (0 = Project)
  const scanRaw = (k, poH, supH, towH) => {
    const x = P.raw[k];
    if (!x) return;
    const a = rawCol(k, poH),
      b = supH ? rawCol(k, supH) : -1,
      c = towH ? rawCol(k, towH) : -1;
    if (a < 1) return;
    for (const row of x.rows)
      addPo(row[0], String(row[a] ?? '').trim(), b > 0 ? String(row[b] ?? '') : '', c > 0 ? String(row[c] ?? '') : '');
  };
  scanRaw('zscsrv1', 'Purchase Order', 'Subcontractor Name', 'Type of Works for PO');
  scanRaw('zscprg01', 'Pur. Doc.', 'SearchTerm', '');
  scanRaw('zscd04', 'Purchasing Document', 'Supplier Name', 'Contract Type');
  for (const l of P.lines) if (l.po && /^Subcontractor/.test(l.bucket)) addPo(l.proj, l.po, l.name, '');
  const rawSum = (k, valH, poH, cell) => {
    const R = rawRef[k];
    if (!R || !R.cols.get(valH) || !R.cols.get(poH)) return null;
    const v = R.cols.get(valH),
      p = R.cols.get(poH);
    return `SUMIFS(${q(R.sheet)}!$${v}$4:$${v}$${R.last},${q(R.sheet)}!$${p}$4:$${p}$${R.last},${cell})`;
  };
  const rawVal = (k, valH, poH, p) => {
    const x = P.raw[k];
    if (!x) return 0;
    const a = rawCol(k, poH),
      b = rawCol(k, valH);
    if (a < 1 || b < 1) return 0;
    return r2(
      x.rows
        .filter((row) => String(row[a] ?? '').trim() === p)
        .reduce((s, row) => s + (typeof row[b] === 'number' ? row[b] : parseFloat(row[b]) || 0), 0)
    );
  };
  const pos = [...poMap.values()].sort((a, b) => (a.proj < b.proj ? -1 : a.proj > b.proj ? 1 : a.po < b.po ? -1 : 1));
  r = 5;
  for (const x of pos) {
    const cell = `TEXT($B${r},"0")`;
    const ord = rawSum('zscsrv1', 'PO Service Price', 'Purchase Order', `$B${r}`),
      cer = rawSum('zscprg01', 'SC Work Current Cost', 'Pur. Doc.', `$B${r}`),
      ded = rawSum('zscd04', 'This Period Deduction (ZTOTAL)', 'Purchasing Document', `$B${r}`);
    void cell;
    const vO = rawVal('zscsrv1', 'PO Service Price', 'Purchase Order', x.po),
      vC = rawVal('zscprg01', 'SC Work Current Cost', 'Pur. Doc.', x.po),
      vD = rawVal('zscd04', 'This Period Deduction (ZTOTAL)', 'Purchasing Document', x.po),
      vL = sumBy((l) => l.po === x.po && /^Subcontractor/.test(l.bucket));
    po.row(r, [
      x.proj,
      x.po,
      x.sup || null,
      x.tow || null,
      ord ? { f: ord, v: vO, s: S.int } : { v: 0, s: S.int },
      cer ? { f: cer, v: vC, s: S.int } : { v: 0, s: S.int },
      ded ? { f: ded, v: vD, s: S.int } : { v: 0, s: S.int },
      { f: `SUMIFS(${T('amt')},${T('po')},$B${r},${T('bucket')},"Subcontractor*")`, v: vL, s: S.int },
      { f: `E${r}-F${r}`, v: r2(vO - vC), s: S.int },
      { f: `F${r}-H${r}`, v: r2(vC - vL), s: S.int },
    ]);
    r++;
  }
  po.af = `A4:J${Math.max(r - 1, 4)}`;
  if (!pos.length) po.row(5, [{ v: 'No PO found – add ZSCSRV1 / ZSCPRG01 / ZSCD04 to the drop.', s: S.note }]);

  // ------------------------------------------------ Log (carried) + Meta (hidden: totals at export, read back next month)
  lg.row(1, [{ v: 'Log – every build of this register', s: S.title }]);
  lg.row(
    2,
    ['When', 'Built by', 'What', 'Files'].map((h) => ({ v: h, s: S.head }))
  );
  const nowTxt = P.today + ' ' + (P.now || '');
  const what = projects
    .map((p) => {
      const s = P.stats.get(p);
      return `${p} +${s.nw} new, ${s.dup} duplicates, ${s.chg} changed`;
    })
    .join(' · ');
  const logRows = [
    [nowTxt.trim(), P.who || '', `Built ${P.fileName} (cut ${P.cut ? sapD(P.cut) : '—'}): ${what}`, P.files.map((f) => f.name).join(', ')],
    ...P.log,
  ];
  logRows.forEach((x, i) => lg.row(3 + i, x));
  const meta = B.sheet('Meta', { state: 'hidden' });
  meta.row(1, ['key', 'value']);
  let mr = 2;
  meta.row(mr++, ['builder', VERSION]);
  meta.row(mr++, ['built', P.today]);
  meta.row(mr++, ['cut', P.cut]);
  for (const p of projects) {
    const s = P.stats.get(p);
    meta.row(mr++, ['total|' + p, { v: s.total }]);
    meta.row(mr++, ['lines|' + p, { v: s.lines }]);
  }
  return B.toBuffer(type);
}
const sapD = (d) => (d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '');
// the Maps sheet alone, to share as Maps.xlsx
async function exportMaps(P, type = 'nodebuffer') {
  const B = new Book();
  const ws = B.sheet('Maps', { tab: GOLD, freeze: { x: 0, y: 1 }, cols: [10, 12, 30, 22] });
  ws.row(
    1,
    ['Project', 'GL', 'GL name', 'Bucket'].map((h) => ({ v: h, s: S.head }))
  );
  let r = 2;
  for (const m of P.maps) ws.row(r++, [m.proj || null, m.gl, m.cen || null, m.bucket]);
  const wi = B.sheet('Indirect', { tab: GOLD, freeze: { x: 0, y: 1 }, cols: [12, 46, 36, 60] });
  wi.row(
    1,
    ['Code', 'Name', 'Group', 'GLs'].map((h) => ({ v: h, s: S.head }))
  );
  r = 2;
  for (const x of P.indRows) wi.row(r++, [x.code, x.name || null, x.group || null, x.gls || null]);
  return B.toBuffer(type);
}
module.exports = { exportBook, exportMaps, fmt };
