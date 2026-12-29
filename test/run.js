#!/usr/bin/env node
'use strict';
// Release checks for the Cost Register Tool – run before every release:  npm test   (runs both projects)
//   node test/run.js [--set suth|sbay] [--quick: skip 9 Excel export and 10 start-page build] [--only 7e,8: run only these sections (1–4 always run)]
//   11 smaller screens · 12 a SAP file left out · 13 accessibility (5.342) – part of the quick set
//   14 the Cost Register screen (five steps): a month and the next one from last month's Cost Register (SBAY)
//   15 exports saved in other ways, two projects in one CJI3, save to a folder, Insights (SBAY)
//                    [--built: the Tool is already built (test/all.js builds it once)] [--update: rewrite that set's expected figures]
//                    [--skip 10b,10c: leave these sections out] [--part b: a second part of the same set, in its own out folder]
//   npm test = test/all.js: both projects at the same time; the full set runs SUTH's slow 10b–10d as a second part beside the rest
//   fixed waits are settle(page, ms): they end as soon as the app is quiet (no app timer pending, page unchanged), at most ms
// Data: test/data (SUTH) and test/data-sbay (SBAY) = MASKED copies of the SAP files (tools/mask-sap.js): names and texts replaced, every number kept.
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium, if it is not on the machine).
const fs = require('fs'),
  path = require('path'),
  { execFileSync } = require('child_process');
const args = process.argv.slice(2),
  UPDATE = args.includes('--update'),
  QUICK = args.includes('--quick'),
  BUILT = args.includes('--built'),
  ONLY = args.includes('--only')
    ? String(args[args.indexOf('--only') + 1] || '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
    : null,
  SKIP = args.includes('--skip')
    ? String(args[args.indexOf('--skip') + 1] || '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
    : null,
  PART = args.includes('--part') ? String(args[args.indexOf('--part') + 1] || '') : '',
  SET = (args[args.indexOf('--set') + 1] && args.includes('--set') ? args[args.indexOf('--set') + 1] : 'suth').toLowerCase();
const SETS = {
  suth: {
    dir: 'data',
    exp: 'expected.json',
    other: 'SBAY',
    F: {
      cji3: 'cji3.xlsx',
      zscprg01: 'zscprg01.xlsx',
      zscsrv1: 'zscsrv1.xlsx',
      zintc1: ['zintc1-2025.xlsx', 'zintc1-2026.xlsx'],
      mb52: 'mb52-other-project.xlsx',
    },
  }, // its MB52 is another project on purpose
  sbay: {
    dir: 'data-sbay',
    exp: 'expected-sbay.json',
    other: '',
    F: {
      cji3: 'cji3.xlsx',
      zscprg01: 'zscprg01.xlsx',
      zscsrv1: 'zscsrv1.xlsx',
      zscd04: 'zscd04.xlsx',
      zintc1: ['zintc1.xlsx'],
      mb52: 'mb52.xlsx',
    },
  },
};
if (!SETS[SET]) {
  console.error('Unknown set ' + SET + ' – use ' + Object.keys(SETS).join(' / '));
  process.exit(2);
}
const ROOT = path.join(__dirname, '..'),
  DATA = path.join(__dirname, SETS[SET].dir),
  OUT = path.join(ROOT, 'out', 'test', SET + (PART ? '-' + PART : '')), // a second part of the same set runs in its own folder
  EXP = path.join(__dirname, SETS[SET].exp),
  F = SETS[SET].F;
console.log('Data set: ' + SET.toUpperCase());
const files = () =>
  Object.values(F)
    .flat()
    .map((f) => path.join(DATA, f));
// the data file, import / save codes, VAT and the monthly job are on the ⋯ More page: open it first, as a user does
// a choice in the menu: the mouse on the menu slides it open first (unpinned it is a strip of icons), as a user does
const navClick = async (q, sel) => {
  // the menu of before (Reports, Mapping rules, Data …) is kept hidden behind the modules: its buttons still open their pages
  if (await q.evaluate((s) => !!document.querySelector(s) && !!document.querySelector(s).closest('.nold,#nft,#mcs'), sel))
    return q.evaluate((s) => document.querySelector(s).click(), sel);
  await q.hover('#bPin');
  await settle(q, 400);
  await q.click(sel);
};
const more = async (q) => {
  if (await q.evaluate(() => __ST.tab !== 'more')) await q.evaluate(() => document.getElementById('bMore').click());
  await q.mouse.move(900, 500); // off the menu, so it does not stay slid open
};

// ---------------------------------------------------------------------------------------------- tiny test kit
const results = [];
let section = '';
const ok = (name, pass, detail = '') => {
  results.push({ section, name, pass: !!pass, detail });
  console.log(`  ${pass ? '✓' : '✗'} ${name}${detail && !pass ? '  →  ' + detail : ''}`);
};
const eq = (name, got, want, tol = 0.01) =>
  ok(
    name,
    typeof want === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want),
    `got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`
  );
const TIMES = []; // seconds per section – printed at the end, slowest first
const head = (s) => {
  const now = Date.now();
  if (TIMES.length) TIMES[TIMES.length - 1].s = (now - TIMES[TIMES.length - 1].t) / 1000;
  TIMES.push({ name: s, t: now, s: 0 });
  section = s;
  console.log('\n' + s);
};
const r2 = (x) => Math.round(x * 100) / 100;
// which sections run: 1–4 always (they open the register); --only picks sections; --quick leaves out the slow 9 and 10
const RUN = (k) =>
  (!ONLY || ONLY.includes(k)) &&
  !(SKIP && SKIP.includes(k)) &&
  !(QUICK && (k === '9' || k === '10' || k === '10b' || k === '10c' || k === '10d'));
// settle(page, ms): wait until the app is quiet – no app timer of up to 1.5 s pending and the page unchanged for 80 ms – at most ms
// (it replaces fixed waits; pages opened without the timer watch, e.g. a persistent profile, simply wait the full ms)
const TRACK = () => {
  const st = window.setTimeout,
    ct = window.clearTimeout,
    P = new Set();
  window.__PT = P;
  window.setTimeout = function (f, d, ...a) {
    if (typeof f !== 'function' || +d > 1500) return st.call(window, f, d, ...a);
    const id = st.call(
      window,
      function () {
        P.delete(id);
        return f.apply(this, arguments);
      },
      d,
      ...a
    );
    P.add(id);
    return id;
  };
  window.clearTimeout = function (id) {
    P.delete(id);
    return ct.call(window, id);
  };
};
const settle = async (pg, ms) => {
  try {
    const watched = await pg.evaluate(
      (ms) =>
        !window.__PT
          ? false
          : new Promise((done) => {
              const t0 = performance.now();
              let last = t0;
              const mo = new MutationObserver(() => (last = performance.now()));
              mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
              const tick = () => {
                const n = performance.now();
                if ((n - t0 >= 50 && n - last >= 80 && !window.__PT.size) || n - t0 >= ms) {
                  mo.disconnect();
                  done(true);
                } else requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }),
      ms
    );
    if (!watched) await pg.waitForTimeout(ms);
  } catch (e) {
    await pg.waitForTimeout(ms); // the page changed or closed meanwhile
  }
};

(async () => {
  const t0 = Date.now();
  fs.mkdirSync(OUT, { recursive: true });
  const exp = fs.existsSync(EXP) ? JSON.parse(fs.readFileSync(EXP, 'utf8')) : {},
    got = {};
  const want = (k, v) => {
    got[k] = v;
    return UPDATE || exp[k] === undefined ? v : exp[k];
  };
  if (!files().every((f) => fs.existsSync(f))) {
    console.error('Test data missing in test/data – see test/README.md');
    process.exit(2);
  }

  // ---------------------------------------------------------------------------- 1. files are recognised by their content
  head('1. File recognition');
  const { sniffInfo } = require('../src/sniff');
  const kinds = files().map((f) => [path.basename(f), sniffInfo(f)]);
  for (const [n, s] of kinds) eq(`${n} → ${s.kind} · ${s.proj}`, s, want('sniff:' + n, s));

  // ---------------------------------------------------------------------------- 2. engine: CJI3 split into buckets
  head('2. Engine');
  const { prepare } = require('../src/prepare'),
    { toAppData } = require('../src/appdata');
  const o = {
    cji3: path.join(DATA, F.cji3),
    zscprg01: path.join(DATA, F.zscprg01),
    zscsrv1: path.join(DATA, F.zscsrv1),
    ...(F.zscd04 ? { zscd04: path.join(DATA, F.zscd04) } : {}),
    zintc1: F.zintc1.map((f) => path.join(DATA, f)),
    mb52: path.join(DATA, F.mb52),
    log: () => {},
  };
  const CACHE = path.join(OUT, 'engine-cache.json'),
    SRC = path.join(ROOT, 'src'),
    stamp = JSON.stringify(
      [...files(), ...fs.readdirSync(SRC).map((x) => path.join(SRC, x))].map((x) => [
        path.basename(x),
        fs.statSync(x).mtimeMs,
        fs.statSync(x).size,
      ])
    );
  let D = null;
  try {
    const c = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    if (c.stamp === stamp) D = c.D;
  } catch (e) {
    /* no cache yet */
  }
  if (D) console.log('  (engine result reused – no data or engine file changed since the last run)');
  else {
    D = toAppData(prepare(o), o);
    fs.writeFileSync(CACHE, JSON.stringify({ stamp, D }));
  }
  let sum = 0;
  for (const a of D.L.amt) sum += a;
  eq('project from the WBS', D.META.project, want('project', D.META.project));
  eq('CJI3 cost', D.META.cost, want('cost', D.META.cost));
  eq('CJI3 lines', D.L.b.length, want('lines', D.L.b.length), 0);
  eq('sum of all line amounts', r2(sum), want('lineSum', r2(sum)));
  eq(
    'items',
    D.BK.reduce((x, b) => x + b.items.length, 0),
    want(
      'items',
      D.BK.reduce((x, b) => x + b.items.length, 0)
    ),
    0
  );
  eq(
    'items per bucket',
    D.BK.map((b) => b.id + ':' + b.items.length),
    want(
      'bucketItems',
      D.BK.map((b) => b.id + ':' + b.items.length)
    )
  );
  eq('no unclassified lines', D.META.unclassified || 0, 0, 0);
  {
    // client deductions: GL 30402xxx by number, and an RV (billing) line with a positive amount unless the GL is revenue (4…)
    const t = [
      { ce: '30402100', cen: 'Liquid Damage LDFD', type: 'KR', wbs: '', amt: 500 },
      { ce: '30402400', cen: 'penalty', type: 'SA', wbs: '', amt: -20 },
      { ce: '30605100', cen: 'Miscel. allowances', type: 'RV', wbs: '', amt: 75 },
      { ce: '40101100', cen: 'Op contracts Income', type: 'RV', wbs: '', amt: 900 },
      { ce: '30605100', cen: 'Miscel. allowances', type: 'RV', wbs: '', amt: -75 },
    ];
    require('../src/rules').classify(t, []);
    eq(
      'client deductions: 30402xxx and RV with a positive amount (not on 4…)',
      t.map((l) => l.bucket + (l.sub ? ' · ' + l.sub : '')).join(' | '),
      'Revenue · Client deductions | Revenue · Client deductions | Revenue · Client deductions | Revenue | G&A · Site running costs'
    );
  }
  eq('no duplicate line keys', D.META.dupes || 0, 0, 0);

  // ---------------------------------------------------------------------------- 3. build the Tool and a test app with the data inside
  head('3. Build');
  if (!BUILT) execFileSync('node', ['tools/build-app.js'], { cwd: ROOT, stdio: 'pipe' });
  const VER = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim(),
    TOOL = path.join(ROOT, 'out', `Cost_Register_Tool_v${VER}.html`),
    APP = path.join(OUT, 'test_app.html');
  ok('Tool built: ' + path.basename(TOOL), fs.existsSync(TOOL));
  ok(
    'Tool has its version, no placeholder',
    fs.readFileSync(TOOL, 'utf8').includes('v' + VER) && !fs.readFileSync(TOOL, 'utf8').includes('__VER__')
  );
  fs.writeFileSync(APP, require('../tools/build-app').page('const DATA0=' + JSON.stringify(D) + ';'));
  ok('test app built', fs.existsSync(APP));

  // ---------------------------------------------------------------------------- 3b. the five team files: made, tied, coded, read back
  let TEAM_TD = null;
  if (RUN('3b')) {
    head('3b. Team files');
    const ExcelJS = require('exceljs'),
      { teamData, teamBooks } = require('../src/teamfiles'),
      { readTeamFile, toPrev, checkTeamFiles } = require('../src/teamread'),
      { reportBook } = require('../src/report'),
      ind = require('../src/indirect');
    const app = fs.readFileSync(path.join(ROOT, 'app', 'js', '12-indirect-presets.js'), 'utf8'),
      from = app.indexOf('const IND_GL = {') + 'const IND_GL = '.length,
      appGl = new Function('return ' + app.slice(from, app.indexOf('};', from) + 1))(),
      eqFrom = app.indexOf('const eqCode'),
      appEq = new Function(app.slice(eqFrom, app.indexOf('// the indirect code an item gets')) + 'return eqCode;')(),
      names = ['Wheel loader', 'مولد', 'قلاب', 'ونش', 'bobcat', 'هزاز', 'Pick up'];
    eq('indirect mapping: the engine and the app carry the same list', ind.IND_GL, appGl);
    const app8h = fs.readFileSync(path.join(ROOT, 'app', 'js', '08-pkg-summary.js'), 'utf8'),
      h0 = app8h.indexOf('  indirect: [', app8h.indexOf('const PS_DEF')) + '  indirect: '.length,
      h1 = app8h.indexOf('].map(([n, c]) => ({ n, c })),', h0) + 1;
    eq(
      'indirect heads: the engine and the app carry the same list',
      ind.IND_HEADS.map((x) => [x.n, x.c]),
      new Function('return ' + app8h.slice(h0, h1))()
    );
    eq('equipment names get the same codes in the engine and the app', names.map(ind.eqCode), names.map(appEq));
    const app8 = fs.readFileSync(path.join(ROOT, 'app', 'js', '08-pkg-summary.js'), 'utf8'),
      at = app8.indexOf('const PS_NAMES = {') + 'const PS_NAMES = '.length;
    eq(
      'cost element names: the same in the engine and the app',
      ind.CE_NAMES,
      new Function('return ' + app8.slice(at, app8.indexOf('};', at) + 1))()
    );

    const books = teamBooks(ExcelJS, prepare(o));
    eq(
      'five files',
      books.map((b) => b.id),
      ['material', 'subs', 'ga', 'orders', 'assets']
    );
    for (const b of books) eq(`${b.id}: total in the file = its CJI3`, b.data.td, b.data.cji);
    TEAM_TD = r2(books.reduce((s, b) => s + b.data.td, 0));

    // a team types: item codes on Coding, one Data line of its own, a DIV, a mapping row
    const bytes = async (wb) => Buffer.from(await wb.xlsx.writeBuffer()),
      col = (ws, r, h) => {
        let n = 0;
        ws.getRow(r).eachCell((c, i) => {
          if (!n && c.value === h) n = i;
        });
        if (!n) throw new Error(`${ws.name}: no column ${h}`);
        return n;
      },
      typed = {},
      sent = [];
    for (const b of books) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await bytes(b.wb));
      const c = wb.getWorksheet('Coding'),
        d = wb.getWorksheet('Data'),
        v = (r, h) => c.getCell(r, col(c, 4, h)).value,
        type = (r, h, x) => (c.getCell(r, col(c, 4, h)).value = x),
        n = b.data.items.length;
      if (n && (b.id === 'material' || b.id === 'subs')) {
        const many = b.data.items.find((x) => x.lines.filter((l) => l.counted).length > 1);
        let row = 5;
        while (row < 4 + n && v(row, 'No.') !== many.no) row++;
        type(row, 'PKG', '05');
        type(row, 'Cost element', 'MC-01');
        if (b.id === 'subs') type(row, 'DIV', 'DIV 99');
        let line = 2;
        while (d.getCell(line, col(d, 1, 'No.')).value !== v(row, 'No.')) line++;
        d.getCell(line, col(d, 1, 'PKG')).value = '09';
        typed[b.id] = { key: v(row, 'Key'), id: d.getCell(line, col(d, 1, 'Line id')).value };
      }
      if (n && b.id === 'ga') {
        const m = wb.getWorksheet('Mapping'),
          gl = String(m.getCell(6, 1).value);
        m.getCell(6, 4).value = 'ZZ-01';
        let row = 5;
        while (row < 4 + n && String(v(row, 'SAP cost element')) === gl) row++;
        type(row, 'Cost element', 'SF-09');
        type(row, 'PKG', 'Indirect');
        typed.ga = { key: v(row, 'Key'), gl };
      }
      if (n && b.id === 'orders') {
        type(5, 'PKG', 'P-01');
        typed.orders = { key: v(5, 'Key') };
      }
      sent.push({ name: b.fileName, data: await bytes(wb) });
    }
    const reads = sent.map(readTeamFile),
      P2 = prepare({ ...o, prevObj: toPrev(reads) }),
      T2 = teamData(P2),
      file = (id) => T2.files.find((x) => x.id === id),
      item = (id) => file(id).items.find((x) => x.key === typed[id].key);
    for (const id of ['material', 'subs']) {
      if (!typed[id]) continue;
      const it = item(id),
        lines = file(id).lines.filter((l) => l.no === it.no);
      ok(`${id}: the item code is read back`, it.pkg === '05' && it.ce === 'MC-01');
      ok(`${id}: a line coded on Data wins`, lines.find((l) => l.id === typed[id].id).eff.pkg === '09');
      ok(
        `${id}: the other lines follow the item`,
        lines.every((l) => l.id === typed[id].id || l.eff.pkg === '05')
      );
    }
    if (typed.subs) eq('subs: DIV read back', item('subs').div, 'DIV 99');
    if (typed.ga) {
      const hit = T2.files.flatMap((x) => (x.id === 'ga' || x.id === 'orders' ? x.items : [])).filter((x) => x.gl === typed.ga.gl);
      ok(
        `a mapping changed in the G&A file is applied (${hit.length} rows)`,
        hit.length > 0 && hit.every((x) => x.ce === 'ZZ-01' || x.key === typed.ga.key)
      );
      eq('G&A: a typed code wins over the mapping', item('ga').ce, 'SF-09');
    }
    if (typed.orders) eq('orders: the code is read back', item('orders').pkg, 'P-01');
    const checks = checkTeamFiles(T2, reads);
    ok(
      'every file that came back ties, nothing missing',
      checks.every((x) => x.diff === 0 && !x.missingRows && !x.wrongMonth),
      JSON.stringify(checks)
    );
    // the combined report from what came back
    const rb = reportBook(ExcelJS, T2, P2, { reads }).wb,
      res = (c) => (c && c.value && typeof c.value === 'object' ? c.value.result : c && c.value),
      lastRow = (name, col) => {
        const ws = rb.getWorksheet(name);
        for (let k = ws.rowCount; k > 0; k--) if (/^ *Total$/.test(String(ws.getCell(k, 1).value))) return res(ws.getCell(k, col));
      };
    eq(
      'report: its sheets',
      rb.worksheets.map((w) => w.name),
      ['Summary', 'PKG Summary', 'Indirect', 'Expenses', 'GL', 'WBS', 'Data', 'Checks']
    );
    eq('report: PKG Summary total = the five files', lastRow('PKG Summary', 5), TEAM_TD);
    eq('report: GL total = the five files', lastRow('GL', 10), TEAM_TD);
    eq('report: WBS total = the five files', lastRow('WBS', 5), TEAM_TD);
    {
      const wi = rb.getWorksheet('Indirect'),
        ps = rb.getWorksheet('PKG Summary'),
        col = wi.getRow(4).actualCellCount,
        heads = [];
      let items = 0,
        want = 0;
      wi.eachRow((row, k) => {
        const a = String(row.getCell(1).value);
        if (k < 5 || a === 'Total') return;
        if (a.startsWith('   ')) items += res(row.getCell(col));
        else heads.push([a, res(row.getCell(col))]);
      });
      ps.eachRow((row) => String(row.getCell(1).value) === 'Indirect cost' && (want = res(row.getCell(5))));
      const byHead = heads.reduce((t, h) => t + h[1], 0),
        total = lastRow('Indirect', col);
      ok(
        `report: Indirect by head (${heads.length}) – heads, items and total agree with PKG Summary`,
        heads.length > 0 && [byHead, items, total].every((v) => Math.abs(v - want) < 1),
        JSON.stringify([want, byHead, items, total, heads.map((h) => h[0])])
      );
    }
    const chk = rb.getWorksheet('Checks');
    ok(
      'report: every file ties to CJI3 on the Checks sheet',
      [5, 6, 7, 8, 9].every((k) => chk.getCell(k, 10).result === 0)
    );
    // coded workbooks of the two older tools (they carry their name on _Meta): the teams' codes are not lost
    {
      const XLSX = require('xlsx'),
        { normText } = require('../src/subcontract');
      const oldFile = (tool, coding, data) => {
        const wb = XLSX.utils.book_new(),
          add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
        add('Coding', coding);
        add('Data', data);
        add('_Meta', [
          ['Tool', tool],
          ['Version', 'old'],
        ]);
        return { name: tool + '.xlsx', data: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) };
      };
      const P = teamData(prepare(o)),
        mi = P.files[0].items.find((x) => x.lines.some((l) => l.refDoc)),
        ml = mi.lines.find((l) => l.refDoc),
        si = P.files[1].items.find((x) => x.bucket === 'Subcontractor' && x.lines[0].lid !== undefined) || P.files[1].items[0],
        sl = si.lines[0],
        old = [
          oldFile(
            'Material Cost Report',
            [
              ['ID', 'Material', 'PKG', 'MNL', 'Cost element'],
              [1, mi.vals[3], 'S03', 'MAT', 'S03-01'],
            ],
            [
              ['Material', 'Material doc.', 'Amount', 'PKG', 'MNL', 'Cost element', 'Coding ID', 'Line ID'],
              [mi.vals[3], ml.refDoc, ml.amt, 'S07', 'MAT', 'S03-01', 1, 'old|2026|1'],
            ]
          ),
          oldFile(
            'Subcontract Cost Report',
            [
              ['ID', 'Service', 'Description', 'PKG', 'MNL', 'Cost element'],
              [1, si.vals[1], si.key.slice(si.key.indexOf('|') + 1), 'S05', 'SUB', ''],
            ],
            [
              ['PKG', 'MNL', 'Cost element', 'Coding ID', 'Line ID'],
              ['S09', 'SUB', '', 1, sl.id],
            ]
          ),
        ].map(readTeamFile);
      ok('old tool files are read', old[0].old && old[1].old && normText(' A ') === 'a');
      const Q = teamData(prepare({ ...o, prevObj: toPrev(old) })),
        m2 = Q.files[0].items.find((x) => x.key === mi.key),
        s2 = Q.files[1].items.find((x) => x.key === si.key);
      ok('old material file: the item code comes in', m2.pkg === 'S03' && m2.ce === 'S03-01');
      ok('old material file: a code typed on one transaction comes in', Q.files[0].lines.find((l) => l.id === ml.id).eff.pkg === 'S07');
      ok(
        'old subcontractor file: the service and its transaction code come in',
        s2.pkg === 'S05' && Q.files[1].lines.find((l) => l.id === sl.id).eff.pkg === 'S09'
      );
    }
    // the files made again carry the codes: send them round once more
    const again = [];
    for (const b of teamBooks(ExcelJS, P2)) again.push(readTeamFile({ name: b.fileName, data: await bytes(b.wb) }));
    const T3 = teamData(prepare({ ...o, prevObj: toPrev(again) })),
      codes = (T) => T.files.map((x) => [x.td, x.items.map((y) => [y.pkg, y.mnl, y.ce, y.div])]);
    ok('after a second round the codes and totals are the same', JSON.stringify(codes(T3)) === JSON.stringify(codes(T2)));
    if (typed.material)
      ok('after a second round the line code is still there', T3.files[0].lines.find((l) => l.id === typed.material.id).eff.pkg === '09');
    // a rule of yours moves a subcontractor cost element to G&A: its invoices go with it (no difference line, nothing left 'not in CJI3')
    const P0 = prepare(o),
      cjiSubs = P0.cji.lines.filter((l) => l.bucket === 'Subcontractor' && !l.open && l.date <= P0.model.cut),
      byGl = new Map();
    cjiSubs.forEach((l) => byGl.set(l.ce, (byGl.get(l.ce) || 0) + l.amt));
    const gl = [...byGl].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).find(([, a], i) => i > 0 && a > 0);
    if (gl) {
      const T0 = teamData(P0),
        T4 = teamData(prepare({ ...o, rules: [{ ce: gl[0], bucket: 'G&A' }] })),
        diffs = (T) => T.files[1].lines.filter((l) => l.source === 'Document difference').length;
      ok(
        `cost element ${gl[0]} moved to G&A: Subcontractors − ${r2(gl[1])}, G&A + the same, no new difference line`,
        Math.abs(T0.files[1].td - T4.files[1].td - gl[1]) < 1 &&
          Math.abs(T4.files[2].td - T0.files[2].td - gl[1]) < 1 &&
          diffs(T4) <= diffs(T0),
        JSON.stringify([r2(T0.files[1].td - T4.files[1].td), r2(T4.files[2].td - T0.files[2].td), diffs(T0), diffs(T4)])
      );
    }
  }

  // ---------------------------------------------------------------------------- 3c. the history carried in the Cost Report
  if (RUN('3b')) {
    const { addHistory, historyCodes, teamOver } = require('../src/history'),
      { readCji3 } = require('../src/cji3'),
      ExcelJS = require('exceljs'),
      one = [].concat(files().cji3),
      a = readCji3(one),
      wb = new ExcelJS.Workbook(),
      codes = { project: 'SBAY', cut: '2026-09-30', codes: { Material: { 1: { pkg: '01' } } }, lines: {}, log: [] };
    wb.addWorksheet('Summary');
    addHistory(wb, a.lines, codes);
    const rep = { name: 'report.xlsx', data: new Uint8Array(await wb.xlsx.writeBuffer()) },
      b = readCji3([rep]),
      both = readCji3([rep, ...one]);
    ok('Cost Report history: every CJI3 line comes back, same total', b.lines.length === a.lines.length && Math.abs(b.sum - a.sum) < 0.01);
    ok('Cost Report history with the same CJI3 again: counted once', both.lines.length === a.lines.length && !both.conflicts.length);
    ok('Cost Report codes come back', historyCodes(rep).codes.Material[1].pkg === '01');
    const item = (o) => ({ pkg: '', mnl: '', ce: '', ...o }),
      base = {
        coding: new Map([
          [
            'Material',
            new Map([
              ['1', item({ pkg: '01', ce: 'C' })],
              ['2', item({ pkg: '02' })],
              ['3', item({ pkg: '03' })],
            ]),
          ],
        ]),
        over: new Map([['Material', new Map()]]),
        names: { pkg: {}, ce: {} },
        cby: { 'Material|3': '2026-09-30' },
        tfiles: { sent: { material: { items: { 'Material¦2': ['old', '', '', ''] }, lines: {} } } },
      },
      team = {
        coding: new Map([
          [
            'Material',
            new Map([
              ['1', item({ pkg: '09' })],
              ['2', item({ pkg: 'old' })],
              ['3', item({ pkg: '07' })],
            ]),
          ],
        ]),
        over: new Map([['Material', new Map([['x', { pkg: '05' }]])]]),
        names: { pkg: {}, ce: {} },
      },
      m = teamOver(base, team, 'Material').coding.get('Material');
    ok('team file over the report: its code wins, an empty cell erases nothing', m.get('1').pkg === '09' && m.get('1').ce === 'C');
    ok('team file over the report: a cell the team did not touch keeps the newer code', m.get('2').pkg === '02');
    ok('team file over the report: a code typed in the Tool wins', m.get('3').pkg === '03');
    ok('team file over the report: line codes come in', base.over.get('Material').get('x').pkg === '05');
    const { periodsOf, rollRows } = require('../src/rollup'),
      ls = [0, 202411, 202412, 202503, 202601, 202602].map((pk) => ({ pk })),
      ps = periodsOf(ls, 202602, true);
    ok(
      'previous years: Opening stays apart, earlier years are one period, this year month by month',
      ps.map((p) => p.pk).join() === '0,202512,202601,202602' &&
        ls.filter(ps[1].has).length === 3 &&
        periodsOf(ls, 202602, false).length === 6
    );
    const row = (pk, amt, wbs) => ({ pk, amt, fi: 0, xk: 1, pkg: '01', mnl: 'MAT', ce: 'C', desc: 'd', l: { wbs, qty: 1, ce: '3' } }),
      rr = rollRows([row(202411, 10.1, 'a'), row(202503, 20.2, 'a'), row(202503, 5, 'b'), row(202601, 7, 'a')], 202602);
    ok(
      'previous years: report rows add up by item, code and WBS, the total unchanged',
      rr.length === 3 && rr[0].amt === 30.3 && rr[0].l.qty === 2 && rr.reduce((s, x) => s + x.amt, 0) === 42.3
    );
  }

  // ---------------------------------------------------------------------------- 4. the app in a browser
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.error('Playwright is not installed – npm i -D playwright');
    process.exit(2);
  }
  const browser = await chromium.launch(),
    errs = [];
  {
    const nc = browser.newContext.bind(browser);
    browser.newContext = async (o) => {
      const c = await nc(o);
      await c.addInitScript(TRACK);
      await c.addInitScript(() => (window.__ASK_IDLE = 300)); // the data-file question waits 30 s idle in the Tool (5.39); 0.3 s here
      return c;
    };
  }
  const open = async (url, ctxOpt = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true, ...ctxOpt }),
      p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('dialog', (d) => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()));
    await p.goto('file://' + url);
    await p.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 60000 });
    await p.waitForTimeout(1200);
    return { ctx, p };
  };
  const { ctx, p } = await open(APP);
  head('4. Opening the register');
  eq('opens on the Summary (Reports)', await p.evaluate(() => __SEC()), 'dash');
  eq(
    'the steps of the month, in the order of the top bar (Budget and Forecast apart, 5.39)',
    await p.$$eval('#tabs button', (b) => b.map((x) => x.dataset.s)),
    ['chk', 'adj', 'cod', 'bud', 'fc']
  );
  ok(
    'Summary: 4 cards, the 6-month average on the chart, no Reconciliation box',
    await p.evaluate(
      () =>
        document.querySelectorAll('#sum .sks .sk').length === 4 &&
        /month average \d/.test(document.querySelector('#sum svg').textContent) &&
        !/Reconciliation/.test(document.getElementById('sum').textContent)
    )
  );
  {
    const f = await p.evaluate(() => {
      document.querySelector('#sum .sleg [data-sbk]').click();
      const one = new Set([...document.querySelectorAll('#sum svg g.smo rect')].map((r) => r.getAttribute('fill'))),
        hi = !!document.querySelector('#sum tr.son');
      document.querySelector('#sum .sleg [data-sbk=""]').click();
      return { one: one.size === 1, hi, back: !document.querySelector('#sum .slb.on') && !document.querySelector('#sum tr.son') };
    });
    ok(
      'Summary: a bucket picked shows it alone in the chart, its row marked; All buckets brings them back',
      f.one && f.hi && f.back,
      JSON.stringify(f)
    );
  }
  const R0 = await p.evaluate(() => ({ diff: R.diff, toDate: R.toDate, cd: R.cdAll, pend: R.pend, excl: R.excl }));
  eq('difference to CJI3 = 0', R0.diff, 0);
  eq('to date', r2(R0.toDate), want('toDate', r2(R0.toDate)));
  if (TEAM_TD !== null) eq('the five team files add up to the register to date', TEAM_TD, r2(R0.toDate));
  eq('client deductions', r2(R0.cd), want('clientDeductions', r2(R0.cd)));
  ok(
    'footer: "No data file", no change counted (the automatic indirect fill is not a change of yours)',
    await p.$eval('#hasv', (e) => /No data file/.test(e.textContent) && !/change/.test(e.textContent)),
    await p.$eval('#hasv', (e) => e.textContent.slice(0, 300))
  );
  ok('no auto-save question before any coding', !(await p.$('#asm')));
  const bkTd = await p.evaluate(() => __BK.map((b) => b.id + ':' + Math.round(b.items.reduce((s, it) => s + it.td, 0))));
  eq('to date per bucket', bkTd, want('bucketToDate', bkTd));

  if (RUN('5')) {
    head('5. Indirect presets and opening balance');
    const ind = await p.evaluate(() => {
      const m = {};
      __BK.forEach((b) =>
        b.items.forEach((it) => {
          if (it.pkg === 'Indirect') m[b.id + ' ' + it.ce] = (m[b.id + ' ' + it.ce] || 0) + 1;
        })
      );
      return m;
    });
    eq(
      'indirect items coded by the presets',
      Object.values(ind).reduce((x, y) => x + y, 0),
      want(
        'presetItems',
        Object.values(ind).reduce((x, y) => x + y, 0)
      ),
      0
    );
    eq('indirect codes per bucket', ind, want('presetCodes', ind));
    const ob = await p.evaluate(() => {
      const { L, S, N } = __D;
      let m = 0;
      for (let i = 0; i < N; i++) if (L.d[i] && (!m || L.d[i] < m)) m = L.d[i];
      let n = 0,
        a = 0;
      for (let i = 0; i < N; i++)
        if (S[L.ty[i]] === 'UE' && (/^OB\b/i.test(S[L.hdr[i]] || '') || L.d[i] === m)) {
          n++;
          a += L.amt[i];
        }
      return [n, Math.round(a)];
    });
    eq('opening-balance lines (UE / OB)', ob, want('openingBalance', ob));
  }

  if (RUN('6')) {
    head('6. Every page opens');
    const pages = await p.evaluate(() => __SECS());
    for (const s of pages) {
      await p.evaluate((x) => __GO(x), s);
      await settle(p, 300);
      const side = await p.$$eval('#side [data-gt]', (x) => [
        ...new Set(x.map((y) => y.dataset.gt + '|' + (y.dataset.bk || '') + '|' + (y.dataset.uv || '') + '|' + (y.dataset.sv || ''))),
      ]);
      for (const k of side) {
        const [gt, bk, uv, sv] = k.split('|');
        const n0 = errs.length;
        await p.$eval(
          `#side [data-gt="${gt}"]${bk ? `[data-bk="${bk}"]` : ''}${uv ? `[data-uv="${uv}"]` : ''}${sv ? `[data-sv="${sv}"]` : ''}`,
          (x) => x.click()
        );
        await settle(p, 250);
        const filled = await p.evaluate(() => {
          const pg = document.querySelector('#pages .page.on');
          return pg ? pg.innerText.trim().length : 0;
        });
        ok(
          `${s} › ${gt}${bk ? ' · bucket ' + bk : ''}${uv ? ' · ' + uv : ''}${sv ? ' · ' + sv : ''}`,
          errs.length === n0 && filled > 20,
          errs.slice(n0).join(' | ') || 'empty page'
        );
      }
    }
    // Check page: every reconciliation check OK
    await p.evaluate(() => __GO('chk'));
    await p.$eval('#side [data-gt="chk"]', (x) => x.click());
    await settle(p, 300);
    eq('Check › no reconciliation line asks for a look', await p.$$eval('#chk .chk', (x) => x.length), 0, 0);
  }

  if (RUN('7')) {
    head('7. Coding, undo, Lines');
    await p.evaluate(() => __GO('cod'));
    await p.$eval('#side [data-gt="cod"][data-bk="0"]', (x) => x.click());
    await settle(p, 400);
    ok(
      'Code page: the guide is there (Start here, or the keys behind ⌨ Keys)',
      await p.evaluate(() => !document.getElementById('guide').hidden || !!document.querySelector('#codmiss [data-keys]'))
    );
    const first = await p.$('#tb input[data-f="pkg"]');
    await first.fill('T01');
    await first.press('Enter');
    await settle(p, 900);
    ok('…not while another question is open (name the new PKG)', !(await p.$('#asm')));
    if (await p.$('#pkask:not([hidden]) #pkaskL')) await p.click('#pkaskL');
    await settle(p, 900);
    ok(
      'first coding asks: Keep your work in a data file?',
      !!(await p.$('#asm')) && /Keep your work in a data file/.test(await p.$eval('#asm', (e) => e.textContent))
    );
    await p.click('#asLater');
    await settle(p, 200);
    ok('Later closes it', !(await p.$('#asm')));
    const it0 = await p.evaluate(() => (__BK[0].items.find((x) => x.pkg === 'T01') ? 1 : 0));
    ok('typing a PKG codes the item', it0 === 1);
    ok('footer: no data file · 1 change (on hover)', await p.$eval('#hasv .asv.red', (e) => /1 change/.test(e.title)));
    {
      // Data adjustment › Client deductions (5.36): kept with revenue by default; Count all puts them in To date as their own bucket, the difference stays 0
      const cdq = await p.evaluate(() => {
        const st = () => ({ diff: R.diff, td: R.toDate, inn: R.cdIn, out: R.cdOut });
        const a = st();
        __WB.change([{ t: 'cdx', v: JSON.stringify({ mode: 'all', pick: [] }) }], 'test');
        const b = st(),
          bi = __BK.findIndex((x) => x.id === 'Client deductions');
        // 5.37: counted, they are a bucket on Coding; a code typed there is kept when you exclude them and count them again
        __WB.change([{ t: 'item', bi, ii: 0, f: 'pkg', v: 'Indirect' }], 'test');
        __WB.change([{ t: 'cdx', v: JSON.stringify({ mode: 'none', pick: [], codes: __ST.cdx.codes }) }], 'test');
        const gone = !__BK.some((x) => x.id === 'Client deductions');
        __WB.change([{ t: 'cdx', v: JSON.stringify({ mode: 'all', pick: [], codes: __ST.cdx.codes }) }], 'test');
        const kept = bi >= 0 && __BK[bi].items[0].pkg === 'Indirect' && R.diff === 0;
        __WB.undo();
        __WB.undo();
        __WB.undo();
        __WB.undo();
        const c = st();
        return { a, b, c, mode: __ST.cdx.mode, bi, gone, kept, left: __BK.some((x) => x.id === 'Client deductions') };
      });
      ok(
        'Client deductions: excluded by default; counted → To date + the deductions, difference 0, a bucket on Coding whose codes stay when excluded; undo brings it back',
        Math.abs(R0.cd) < 0.5 ||
          (cdq.a.inn === 0 &&
            Math.abs(cdq.a.out - R0.cd) < 0.01 &&
            Math.abs(cdq.b.td - (cdq.a.td + R0.cd)) < 0.01 &&
            cdq.b.diff === 0 &&
            cdq.b.out === 0 &&
            cdq.c.td === cdq.a.td &&
            cdq.c.diff === 0 &&
            cdq.mode === 'none' &&
            cdq.bi >= 0 &&
            cdq.gone &&
            cdq.kept &&
            !cdq.left),
        JSON.stringify(cdq)
      );
    }
    eq('difference stays 0 after coding', await p.evaluate(() => R.diff), 0);
    await p.keyboard.press('Control+z');
    await settle(p, 400);
    ok('Ctrl+Z takes the code back', await p.evaluate(() => !__BK[0].items.some((x) => x.pkg === 'T01')));
    await p.click('[data-cv="lines"]:visible');
    await settle(p, 800);
    ok(
      'SAP transaction lines are the lines of the bucket being coded (Material)',
      await p.evaluate(
        () => /Material/.test(document.querySelector('#tools .tt').textContent) && [...document.querySelectorAll('#tb tr.it')].length > 5
      )
    );
    ok(
      'Code › Lines (CJI3) shows the lines with their header text',
      (await p.$$eval('#th th', (x) => x.some((t) => /Header text/.test(t.textContent)))) &&
        (await p.$$eval('#tb tr', (x) => x.length > 10))
    );
    {
      const n0 = await p.$eval('#tools', (e) => +((e.textContent.match(/([\d,]+) rows/) || [])[1] || '0').replace(/,/g, ''));
      const g = await p.$$eval('#side [data-grpsel] option', (x) => (x.find((y) => y.value) || {}).value || '');
      if (g) {
        await p.selectOption('#side [data-grpsel]', g);
        await settle(p, 700);
        const n1 = await p.$eval('#tools', (e) => +((e.textContent.match(/([\d,]+) rows/) || [])[1] || '0').replace(/,/g, ''));
        ok('Lines follow the group chosen in the Group pick list', n1 > 0 && n1 < n0, n0 + ' → ' + n1);
        await p.selectOption('#side [data-grpsel]', '');
        await settle(p, 400);
      }
    }
    await p.evaluate(() => __GO('dash'));
    await p.$eval('#side [data-rates]', (x) => x.click()); // Rates (Material first)
    await settle(p, 800);
    ok('Code › Rate analysis (Material) opens', await p.$eval('#pg-mr', (e) => e.classList.contains('on') && e.innerText.length > 100));
    await p.evaluate(() => __GO('cod'));
    await p.click('[data-cv="cod"]:visible');
    await settle(p, 300);
  }

  if (RUN('7b')) {
    head('7b. Next to code: biggest first, suggestions, keys');
    {
      const { ctx: c5, p: p5 } = await open(APP);
      await p5.evaluate(() => __GO('cod'));
      await p5.$eval('#side [data-gt="cod"][data-bk="0"]', (x) => x.click());
      await settle(p5, 300);
      await p5.click('[data-cm="all"]:visible');
      await settle(p5, 400);
      await p5.evaluate(() => {
        const th = [...document.querySelectorAll('#th th')].find((x) => /^Material/.test(x.textContent.trim()));
        if (th) th.click();
      });
      await settle(p5, 400); // a sort set in All items must not carry over
      await p5.click('[data-cm="todo"]:visible');
      await settle(p5, 600);
      const tds = await p5.evaluate(() =>
        [...document.querySelectorAll('#tb tr.it')].slice(0, 15).map((tr) => Math.abs(__BK[0].items[+tr.dataset.k.split(':')[1]].td))
      );
      ok('Next to code lists the not-coded items, biggest first', tds.length > 10 && tds.every((v, i) => !i || tds[i - 1] >= v));
      ok('progress: how many items bring the bucket to 80%', /bring you to 80%/.test(await p5.$eval('#nxbar', (e) => e.textContent)));
      const k0 = await p5.$eval('#tb tr.it', (tr) => tr.dataset.k),
        g0 = await p5.evaluate((k) => __BK[0].items[+k.split(':')[1]].vals[2], k0);
      const a = await p5.$('#tb input[data-f="pkg"]');
      await a.fill('T05');
      await a.press('Enter');
      await settle(p5, 500);
      const m5 = await p5.$('#asLater');
      if (m5) await m5.click();
      const c0 = await p5.$('#tb input[data-f="ce"]');
      await c0.fill('TCE');
      await c0.press('Enter');
      await settle(p5, 600);
      ok(
        'a coded item stays in the list, marked, until Refresh',
        await p5.$$eval('#tb tr.it.pin', (x, k) => x.some((tr) => tr.dataset.k === k), k0)
      );
      await p5.$eval('[data-pinr]', (b) => b.click());
      await settle(p5, 400);
      ok('…Refresh: it leaves the list', await p5.$$eval('#tb tr.it', (x, k) => !x.some((tr) => tr.dataset.k === k), k0));
      const sg = await p5.$('#tb tr.it input.sug[data-f="pkg"]');
      ok(
        'an item of the same material group gets the suggestion',
        !!sg && (await sg.getAttribute('data-sug')) === 'T05' && (await sg.evaluate((x, g) => x.closest('tr').textContent.includes(g), g0))
      );
      const ks = await sg.evaluate((x) => x.closest('tr').dataset.k);
      await sg.focus();
      await p5.keyboard.press('Enter');
      await settle(p5, 600);
      ok(
        'Enter accepts the suggestion (PKG and cost element)',
        await p5.evaluate((k) => {
          const it = __BK[0].items[+k.split(':')[1]];
          return it.pkg === 'T05' && it.ce === 'TCE';
        }, ks)
      );
      ok(
        '…and the row shows both codes at once – the box you pressed Enter in is not left empty (5.423)',
        await p5.evaluate((k) => {
          const tr = document.querySelector(`#tb tr.it[data-k="${k}"]`);
          return !tr || (tr.querySelector('input[data-f="pkg"]').value === 'T05' && tr.querySelector('input[data-f="ce"]').value === 'TCE');
        }, ks)
      );
      const ins = await p5.$$('#tb input[data-f="pkg"]');
      await ins[0].fill('T06');
      await ins[0].press('Tab');
      await settle(p5, 500);
      const ins2 = await p5.$$('#tb input[data-f="pkg"]');
      await ins2[1].focus();
      await p5.keyboard.press('Control+d');
      await settle(p5, 500);
      ok('Ctrl+D copies the code from the row above', await p5.evaluate(() => __BK[0].items.filter((x) => x.pkg === 'T06').length === 2));
      // Subcontractor: same PO
      const si = await p5.evaluate(() => __BK.findIndex((b) => b.id === 'Subcontractor'));
      await p5.$eval(`#side [data-gt="cod"][data-bk="${si}"]`, (x) => x.click());
      await settle(p5, 600);
      const sp = await p5.evaluate((si) => {
        const { L, S, N } = __D,
          m = new Map();
        for (let i = 0; i < N; i++)
          if (L.b[i] === si) {
            const po = S[L.po[i]];
            if (po && po[0] !== '(') {
              const s = m.get(po) || m.set(po, new Set()).get(po);
              s.add(L.it[i]);
            }
          }
        const hit = [...m].find(([, s]) => s.size > 1);
        return hit ? [hit[0], [...hit[1]].slice(0, 2)] : null;
      }, si);
      if (sp) {
        await p5.evaluate(
          ([si, ii]) => {
            const it = __BK[si].items[ii];
            it.pkg = 'T07';
            it.ce = 'TSC';
            it.div = it.div || 'DIV 03';
            it.mnl = it.mnl || 'SUB';
          },
          [si, sp[1][0]]
        );
        await p5.click('[data-cm="all"]:visible');
        await p5.click('[data-cm="todo"]:visible');
        await settle(p5, 600);
        ok(
          'Subcontractor: an item on the same PO gets the suggestion',
          await p5.evaluate(
            ([si, ii]) => {
              const tr = document.querySelector(`#tb tr.it[data-k="${si}:${ii}"]`);
              return !!tr && !!tr.querySelector('input.sug');
            },
            [si, sp[1][1]]
          )
        );
      } else ok('Subcontractor: a PO with two items exists', false);
      eq('difference stays 0', await p5.evaluate(() => R.diff), 0);
      await c5.close();
    }
  }

  if (RUN('7c')) {
    head('7c. Codes in one spelling');
    {
      const { ctx: c6, p: p6 } = await open(APP);
      await p6.evaluate(() => __GO('cod'));
      await p6.$eval('#side [data-gt="cod"][data-bk="0"]', (x) => x.click());
      await settle(p6, 300);
      const ks = await p6.$$eval('#tb tr.it', (x) => x.slice(0, 2).map((tr) => tr.dataset.k));
      const i1 = (await p6.$$('#tb input[data-f="ce"]'))[0];
      await i1.fill('sf-02x');
      await i1.press('Tab');
      await settle(p6, 400);
      const m6 = await p6.$('#asLater');
      if (m6) await m6.click();
      eq(
        'a typed code is kept in capitals (sf-02x → SF-02X)',
        await p6.evaluate((k) => __BK[0].items[+k.split(':')[1]].ce, ks[0]),
        'SF-02X'
      );
      const i2 = (await p6.$$('#tb input[data-f="pkg"]'))[1];
      await i2.fill('indirect');
      await i2.press('Tab');
      await settle(p6, 400);
      eq(
        'a known code keeps its own spelling (indirect → Indirect)',
        await p6.evaluate((k) => __BK[0].items[+k.split(':')[1]].pkg, ks[1]),
        'Indirect'
      );
      // an old lowercase code (from before) is fixed when the register opens
      await p6.evaluate((k) => {
        __BK[0].items[+k.split(':')[1]].ce = 'sp-17';
      }, ks[0]);
      const i3 = (await p6.$$('#tb input[data-f="pkg"]'))[2];
      await i3.fill('T09');
      await i3.press('Tab');
      await settle(p6, 500);
      await p6.reload();
      await p6.waitForFunction(() => document.querySelector('#tabs button'));
      await p6.waitForTimeout(2500);
      eq(
        'an old lowercase code is in capitals after reopening (sp-17 → SP-17)',
        await p6.evaluate((k) => __BK[0].items[+k.split(':')[1]].ce, ks[0]),
        'SP-17'
      );
      await p6.evaluate(() => __GO('chk'));
      await p6.$eval('#side [data-gt="log"]', (x) => x.click());
      await settle(p6, 400);
      ok('…and it is in the Changes log', /Codes in capitals/.test(await p6.$eval('#pages .page.on', (e) => e.innerText)));
      eq('difference stays 0', await p6.evaluate(() => R.diff), 0);
      await c6.close();
    }
  }

  if (RUN('7d')) {
    head('7d. Navigation, Cost flow, coding work list, pick list');
    {
      const { ctx: c7, p: p7 } = await open(APP);
      ok(
        'top bar: logo, project › Reports › page name and the cut date',
        (await p7.$eval('header.top .crumb', (e) => /SBAY|SUTH|[A-Z]{3,}/.test(e.textContent) && /Summary/.test(e.textContent))) &&
          (await p7.$eval('header.top .cut', (e) => /CUT/.test(e.textContent) && !!e.querySelector('#cut').value)) &&
          !!(await p7.$('header.top .brand img'))
      );
      await p7.mouse.move(900, 500);
      const navW = () => p7.$eval('#nav', (e) => e.getBoundingClientRect().width),
        mainL = () => p7.$eval('#mainrow', (e) => e.getBoundingClientRect().left);
      ok(
        'the menu starts open: the pages of the module in groups (Actual: OVERVIEW · ANALYSIS · REPORTS), the page beside it',
        (await navW()) > 200 &&
          (await mainL()) > 200 &&
          (await p7.$eval('#nav', (e) => /OVERVIEW/.test(e.innerText) && /ANALYSIS/.test(e.innerText) && /REPORTS/.test(e.innerText))),
        String(await navW())
      );
      ok(
        'one control only: no ☰ on the top bar; the project and the « Fold button in one line at the bottom of the menu',
        (await p7.$eval('#bNavFold', (e) => getComputedStyle(e).display === 'none')) &&
          (await p7.$eval('#bPin', (e) => !!e.closest('.nfoot') && !!document.querySelector('.nfoot #nprj')))
      );
      await p7.hover('#nmod');
      await settle(p7, 450);
      await p7.click('#bPin');
      await p7.mouse.move(900, 500);
      await settle(p7, 450);
      ok('« Fold folds it to icons, the page gets the width', (await navW()) < 90 && (await mainL()) < 90);
      await p7.hover('#nmod');
      await settle(p7, 450);
      ok('…and it does not slide open under the mouse any more', (await navW()) < 90);
      await p7.click('#bPin');
      await p7.mouse.move(900, 500);
      await settle(p7, 450);
      ok('» opens it again', (await navW()) > 200);
      await p7.evaluate(() => __GO('cod'));
      await settle(p7, 450);
      ok('…and it stays open in Coding too', (await navW()) > 200);
      // Data opens on SAP reports (5.38): one card per report with its T-code, CJI3 ties, the checks on one line
      await p7.evaluate(() => __GO('chk'));
      await settle(p7, 400);
      ok(
        'Data opens on SAP files: a row per report with its T-code, difference 0, the checks folded to one OK line',
        await p7.evaluate(
          () =>
            __ST.tab === 'last' &&
            document.querySelectorAll('#last .luc').length === 6 &&
            /CJI3N/.test(document.querySelector('#last .luc[data-rep="cji3"]').innerText) &&
            /Up to date/.test(document.querySelector('#last .luc[data-rep="cji3"]').innerText) &&
            /CJI3 ties \(difference 0\.00\)/.test(document.querySelector('#last .lutop').innerText) &&
            /all OK/.test(document.querySelector('#last .lurow').innerText) &&
            document.getElementById('side').className === 'hid'
        )
      );
      await p7.click('#last [data-lgo="det"][data-k="cji3"]');
      await settle(p7, 200);
      ok(
        '…Details › opens the CJI3 row in place (file, months, count, feeds, cut type, merged by)',
        await p7.evaluate(() => {
          const t = document.querySelector('#last .luc[data-rep="cji3"] .ludet').innerText;
          const h = [...document.querySelectorAll('#last .lutab thead th')].map((x) => x.textContent.trim());
          return (
            /rows used/.test(t) &&
            /Months in the file/.test(t) &&
            /Feeds/.test(t) &&
            /Merged by/.test(t) &&
            /covers the cut month/.test(t) &&
            h[2] === 'Run in SAP' &&
            h[3] === 'Layout' &&
            !h.includes('Pulled from SAP') &&
            /Next run[\s\S]*From \d\d\.\d\d\.\d{4} To \d\d\.\d\d\.\d{4}/.test(t) &&
            document.querySelectorAll('#last .lutab [data-lgo="dl"]').length === 5
          );
        })
      );
      await p7.click('#last .lurow[data-lgo="chk"]');
      await settle(p7, 300);
      ok(
        '…open › goes to All checks, which no longer repeats the coding progress',
        await p7.evaluate(() => __ST.tab === 'chk' && !/Coding progress/.test(document.getElementById('chk').innerText))
      );
      await p7.evaluate(() => document.getElementById('bMore').click());
      await settle(p7, 300);
      ok(
        '⋯ More opens its own page: Data · Codes · Settings · Help · Project, the menu stays put',
        await p7.evaluate(
          () =>
            __ST.tab === 'more' &&
            document.querySelectorAll('#more .mc').length === 5 &&
            document.getElementById('bMore').classList.contains('on') &&
            document.querySelector('#nav .nin').scrollTop === 0
        )
      );
      await p7.evaluate(() => __GO('dash'));
      await settle(p7, 300);
      // Cost flow: the bands (plus the credits that cannot be drawn) are the cost to date
      await p7.$eval('#side [data-gt="flow"]', (x) => x.click());
      await settle(p7, 700);
      const fl = await p7.evaluate(() => {
        const t = document.querySelector('#flow .flh').textContent,
          n = (document.querySelector('#flow .fln') || {}).textContent || '',
          num = (x) => +String(x).replace(/,/g, '');
        const bands = num((t.match(/· ([\d,]+) ·/) || [])[1] || 0),
          cr = num((n.match(/Not drawn: (-[\d,]+)/) || [])[1] || 0);
        return {
          bands,
          cr,
          td: Math.round(R.toDate),
          paths: document.querySelectorAll('#flsvg path.fb').length,
          nodes: document.querySelectorAll('#flsvg g.fn').length,
        };
      });
      ok('Cost flow draws the buckets, Direct / Indirect and the packages', fl.paths > 5 && fl.nodes > 5, JSON.stringify(fl));
      ok('Cost flow ties to the cost to date (bands + credits)', Math.abs(fl.bands + fl.cr - fl.td) <= 2, JSON.stringify(fl));
      const flNum = () =>
        p7.evaluate(() => {
          const t = document.querySelector('#flow .flh').textContent,
            n = (document.querySelector('#flow .fln') || {}).textContent || '',
            num = (x) => +String(x).replace(/,/g, '');
          return num((t.match(/· ([\d,]+) ·/) || [])[1] || 0) + num((n.match(/Not drawn: (-[\d,]+)/) || [])[1] || 0);
        });
      ok(
        'Cost flow: the last layer breaks each package down by bucket',
        await p7.$$eval('#flsvg path.fb', (x) => x.some((e) => /– from /.test(e.textContent)))
      );
      await p7.click('#flow [data-fl="bd:off"]');
      await settle(p7, 300);
      ok(
        '…and Hide takes the breakdown away',
        await p7.$$eval('#flsvg path.fb', (x) => x.length > 5 && !x.some((e) => /– from /.test(e.textContent)))
      );
      await p7.click('#flow [data-fl="bd:all"]');
      await settle(p7, 300);
      await p7.click('#flow [data-flp="tm"]');
      await settle(p7, 400);
      {
        const g = await flNum(),
          w = await p7.evaluate(() => R.thisM);
        ok('Cost flow of the cut month ties to This month', Math.abs(g - w) <= 2, g + ' vs ' + w);
      }
      const tm = await flNum();
      await p7.click('#flow [data-flp="prev"]');
      await settle(p7, 400);
      const pm = await flNum();
      ok(
        '◀ moves the period one month back (another figure, From and To follow)',
        pm !== tm &&
          (await p7.evaluate(
            () =>
              document.getElementById('flFrom').value === document.getElementById('flTo').value &&
              +document.getElementById('flTo').value === R.rep - 1
          )),
        tm + ' → ' + pm
      );
      await p7.selectOption('#flFrom', '0');
      await settle(p7, 300);
      await p7.selectOption('#flTo', String(await p7.evaluate(() => R.rep)));
      await settle(p7, 400);
      ok('a range from Opening to the cut month is the cost to date again', Math.abs((await flNum()) - fl.td) <= 2);
      await p7.hover('#nav');
      await settle(p7, 400);
      await p7.evaluate(() => __GO('cod'));
      await p7.mouse.move(900, 500);
      await settle(p7, 600);
      ok(
        'Coding opens on To code, largest cost first',
        (await p7.$eval('#tools [data-cm="todo"]', (b) => b.classList.contains('on'))) &&
          (await p7.evaluate(() => {
            // largest first – inside each group when the list is grouped (Subcontractor: by type of works)
            const segs = [[]];
            [...document.querySelectorAll('#tb tr')].slice(0, 40).forEach((tr) => {
              if (tr.classList.contains('grp')) segs.push([]);
              else if (tr.classList.contains('it')) {
                const [bi, ii] = tr.dataset.k.split(':');
                segs[segs.length - 1].push(Math.abs(__BK[+bi].items[+ii].td));
              }
            });
            return segs.some((t) => t.length > 1) && segs.every((t) => t.every((v, i) => !i || v <= t[i - 1]));
          }))
      );
      const left = await p7.evaluate(() => {
        let n = 0;
        __BK.forEach((b) =>
          b.items.forEach((it) => {
            if (it.inc !== 'No' && !(it.pkg && it.mnl && it.ce)) n++;
          })
        );
        return n;
      });
      ok(
        'navigation: Code shows the items left (badge; % coded and items left on hover)',
        await p7.$eval(
          '#tabs [data-s="cod"]',
          (e, n) =>
            /% coded/.test(e.title) &&
            e.title.includes(n.toLocaleString('en-US') + ' item') &&
            /\d|k/.test(e.querySelector('.nb').textContent),
          left
        ),
        (await p7.$eval('#tabs [data-s="cod"]', (e) => e.title)) + ' · expected ' + left
      );
      ok(
        'work list: every bucket with something left shows it',
        await p7.$$eval('#side .rk .rh', (x) => x.length > 0 && x.some((e) => / left/.test(e.textContent)))
      );
      // pick list: code one item, then the next PKG box offers that code; ↓ + Enter takes it
      const k1 = await p7.$eval('#tb tr.it', (tr) => tr.dataset.k);
      const i1 = await p7.$('#tb input[data-f="pkg"]');
      await i1.fill('T11');
      await i1.press('Tab');
      await settle(p7, 400);
      const m7 = await p7.$('#asLater');
      if (m7) await m7.click();
      const i2 = (await p7.$$('#tb input[data-f="pkg"]'))[1],
        k2 = await i2.evaluate((x) => x.closest('tr').dataset.k);
      await i2.click();
      await i2.fill('t1');
      await settle(p7, 300);
      ok(
        'the pick list shows your PKG codes, filtered as you type',
        await p7.$eval('#pkl', (e) => !e.hidden && [...e.querySelectorAll('[data-i] b')].some((b) => b.textContent === 'T11')),
        await p7.evaluate(() => (document.getElementById('pkl') || {}).textContent)
      );
      await i2.press('ArrowDown');
      await i2.press('Enter');
      await settle(p7, 500);
      eq(
        '↓ and Enter take the code from the list',
        await p7.evaluate((k) => {
          const [bi, ii] = k.split(':');
          return __BK[+bi].items[+ii].pkg;
        }, k2),
        'T11'
      );
      ok(
        'the first item kept its code',
        await p7.evaluate((k) => {
          const [bi, ii] = k.split(':');
          return __BK[+bi].items[+ii].pkg === 'T11';
        }, k1)
      );
      eq('difference stays 0', await p7.evaluate(() => R.diff), 0);
      await c7.close();
    }
  }

  if (RUN('7e')) {
    head('7e. Expenses: three report pages, export, hand-coded lines');
    {
      const { ctx: c8, p: p8 } = await open(APP, { acceptDownloads: true });
      await p8.evaluate(() => __GO('cod'));
      await settle(p8, 400);
      eq(
        'Coding has the views Items and SAP transaction lines',
        (await p8.$$eval('.ctabs button b', (x) => x.map((e) => e.textContent))).slice(0, 2),
        ['Items', 'SAP transaction lines']
      );
      await p8.evaluate(() => __GO('xp'));
      await p8.waitForTimeout(1200);
      eq(
        'the tabs: Per month, Indirect per month, SAP CJI3 lines (no Summary)',
        await p8.$$eval('#side [data-xp]', (x) => x.map((e) => e.dataset.xp)),
        ['month', 'ind', 'lines']
      );
      const nIt = await p8.evaluate(() => [...R.exp.values()].filter((e) => e.p.some((v) => Math.abs(v) >= 0.005)).length),
        td8 = await p8.evaluate(() => R.toDate),
        tm8 = await p8.evaluate(() => R.thisM);
      const ftot = (k) =>
        p8.evaluate((k2) => {
          const c = R.D.cols.find((x) => x.k === k2);
          return R.rows.reduce((t, r) => t + c.v(r), 0);
        }, k);
      // Expenses opens on Per month: the months right after Item and Description, the codes behind To date
      ok(
        'Expenses opens on Per month, folded at first',
        await p8.evaluate(
          () =>
            /Per month/.test(document.getElementById('hpage').textContent) &&
            document.querySelectorAll('#tb tr.it').length === 0 &&
            document.querySelectorAll('#tb tr.grp').length >= 5
        )
      );
      ok(
        "…the owner's order: Bucket, Source, group, PKG, MNL, cost element, Item, Description, PO, Subcontractor, then the months; Bucket … Item frozen",
        await p8.evaluate(() => {
          const k = R.D.cols.map((c) => c.k),
            m = k.findIndex((x) => /^s\d/.test(x));
          return (
            k.slice(0, 10).join() === 'bk,src,gty,pkg,mnl,ce,code,desc,po,sup' &&
            m === 10 &&
            Object.keys(R.fzL).join() === 'bk,src,gty,pkg,mnl,ce,code'
          );
        })
      );
      await p8.click('#bOpen');
      await settle(p8, 600);
      ok('Expand all opens the items', await p8.$$eval('#tb tr.it', (x) => x.length > 5));
      await p8.click('[data-xsm="pkg"]');
      await settle(p8, 700);
      ok('PKG › Bucket › Item: groups are PKG › bucket', await p8.evaluate(() => R.rows.every((r) => / › /.test(r.g))));
      await p8.click('[data-xsm=""]');
      await settle(p8, 500);
      // 2 Expenses per month
      await p8.$eval('#side [data-xp="month"]', (x) => x.click());
      await settle(p8, 1000);
      ok(
        'Per month: grouped by bucket (+ / −)',
        await p8.evaluate(() => new Set(R.rows.map((r) => r.g)).size >= 5 && document.querySelectorAll('#tb tr.grp').length > 0)
      );
      ok(
        '…a Material group / Type of works column',
        (await p8.$$eval('#th th', (x) => x.some((e) => /Material group \/ Type of works/.test(e.textContent)))) &&
          (await p8.evaluate(() => {
            const c = R.D.cols.find((x) => x.k === 'gty');
            return (
              R.rows.some((r) => r.it.bi === __BK.findIndex((b) => b.id === 'Material') && /^M/.test(c.v(r))) &&
              R.rows.some((r) => r.it.bi === __BK.findIndex((b) => b.id === 'Subcontractor') && c.v(r))
            );
          }))
      );
      ok('2 Expenses per month: opens on Qty · Rate · Amount', await p8.$eval('[data-pm="All"]', (b) => b.classList.contains('on')));
      const nM = await p8.evaluate(() => {
        const sb = __BK.findIndex((b) => b.id === 'Subcontractor'),
          live = (e) => e.p.some((v) => Math.abs(v) >= 0.005);
        return [...R.exp.values()].filter((e) => e.b !== sb && live(e)).length + [...R.expPo.values()].filter(live).length;
      });
      ok(
        '…every item + code of every bucket, subcontractor one row per PO',
        nM > nIt && (await p8.$eval('#cnt', (e, n) => e.textContent.includes(n.toLocaleString('en-US') + ' rows'), nM)),
        await p8.$eval('#cnt', (e) => e.textContent)
      );
      ok(
        '…Bucket, Source, group, PKG, MNL, cost element, Item, Description, PO, Subcontractor, then the months (Qty · Rate · Amount)',
        await p8.$$eval('#th tr:last-child th', (x) => {
          const t = x.map((e) => e.textContent.replace(/[ⓘ▲▼▾\s]+$/g, '').trim()).filter(Boolean);
          return (
            t[0] === 'Bucket' &&
            t[1] === 'Source' &&
            /^PKG/.test(t[3]) &&
            t[6] === 'Item' &&
            t[7] === 'Description' &&
            t[8] === 'PO' &&
            t[9] === 'Subcontractor' &&
            t[10] === 'Qty' &&
            t.includes('Rate')
          );
        })
      );
      ok('it is a report: no code boxes', await p8.$$eval('#tb input[data-f]', (x) => x.length === 0));
      {
        const tot = await p8.evaluate(() => {
          const c = R.D.cols.find((x) => x.k === 'tdAmount');
          return R.rows.reduce((t, r) => t + c.v(r), 0);
        });
        ok('the To date total is the cost to date', Math.abs(tot - td8) <= 2, String(tot));
      }
      {
        const g = await p8.evaluate(() => {
          const sb = __BK.findIndex((b) => b.id === 'Subcontractor'),
            rs = R.rows.filter((r) => r.e.b === sb),
            c = R.D.cols.find((x) => x.k === 'tdAmount');
          return {
            po: rs.every((r) => r.e.po !== undefined),
            cols: R.D.cols.some((x) => x.k === 'po') && R.D.cols.some((x) => x.k === 'sup'),
            sum: rs.reduce((t, r) => t + c.v(r), 0),
            bk: __BK[sb].items.reduce((t, it) => t + it.td, 0),
          };
        });
        ok(
          '…PO and Subcontractor columns; the PO rows add up to the bucket',
          g.po && g.cols && Math.abs(g.sum - g.bk) < 1,
          JSON.stringify(g)
        );
      }
      await p8.click('[data-pv="Quarters"]');
      await settle(p8, 700);
      ok('Quarters fold the months', await p8.$$eval('#th th', (x) => x.some((e) => /^Q\d-\d\d total/.test(e.textContent.trim()))));
      await p8.click('[data-pv="Months"]');
      await settle(p8, 600);
      const [dx] = await Promise.all([p8.waitForEvent('download', { timeout: 120000 }), p8.click('#bXpX')]);
      const fx = path.join(OUT, 'expenses.xlsx');
      await dx.saveAs(fx);
      const XL = require('xlsx'),
        wx = XL.readFile(fx),
        ax = XL.utils.sheet_to_json(wx.Sheets[wx.SheetNames[0]], { header: 1, defval: '' });
      {
        const [dt] = await Promise.all([p8.waitForEvent('download', { timeout: 120000 }), p8.click('#bXpX')]);
        ok(
          "a report page's own button 'Export this table' exports only that report; the top bar says it is the whole register",
          /^Per_month_/.test(dt.suggestedFilename()) &&
            /Export this table/.test(await p8.$eval('#bXpX', (e) => e.textContent)) &&
            /whole register/.test(await p8.$eval('#bExport', (e) => e.title)),
          dt.suggestedFilename()
        );
      }
      const xh = ax.findIndex((x) => x.includes('Bucket') && x.includes('Item')),
        xt = ax.findIndex((x) => x[0] === 'TOTAL');
      ok(
        'Export: one sheet, a flat list with every row (no group rows)',
        wx.SheetNames.length === 1 && xt - xh - 1 === nM,
        wx.SheetNames.join(',') + ' · ' + ax.length + ' rows'
      );
      {
        const h = ax[xh],
          ci = h.lastIndexOf('Amount'),
          bc = h.indexOf('Bucket'),
          last = ax
            .slice(xh + 1)
            .filter((r) => r[bc] && r[0] !== 'TOTAL')
            .reduce((t, r) => t + (+r[ci] || 0), 0);
        ok('…its To date amounts add up to the cost to date', Math.abs(last - td8) <= 5, String(last));
      }
      // 3 Indirect per month
      await p8.$eval('#side [data-xp="ind"]', (x) => x.click());
      await settle(p8, 1000);
      {
        const g = await p8.evaluate(() => {
          let ind = 0;
          for (const e of R.exp.values())
            if (String(e.pkg).toLowerCase() === 'indirect') for (let k = 0; k < e.p.length - 1; k++) ind += e.p[k];
          const c = R.D.cols.find((x) => x.k === 'td');
          return { ind, tot: R.rows.reduce((t, r) => t + c.v(r), 0), heads: new Set(R.rows.map((r) => r.g)).size };
        });
        ok(
          '3 Indirect per month: only PKG = Indirect, head › cost element › item',
          g.heads >= 2 &&
            Math.abs(g.ind - g.tot) < 1 &&
            (await p8.evaluate(() => !!R.D.fam && document.querySelectorAll('#tb tr.grp.fam').length >= 2)),
          JSON.stringify(g)
        );
      }
      {
        const a = await p8.evaluate(() => {
          const c = R.D.cols.find((x) => x.k === 'am'),
            MO = [];
          for (let k = 1; k <= R.rep; k++) MO.push(k);
          const r = R.rows.find((x) => Math.abs(x.a) > 1000);
          return [c.v(r), MO.reduce((t, k) => t + r.e.p[k], 0) / MO.length];
        });
        ok('…Avg per month = every month to the cut / the number of months', Math.abs(a[0] - a[1]) < 0.01, a.join(' vs '));
      }
      await p8.evaluate(() => {
        const g = document.querySelector('#tb tr.grp.sub');
        if (g) g.click();
      });
      await settle(p8, 500);
      {
        const want = await p8.evaluate(() => {
          const k = document.querySelector('#tb tr.it').dataset.k,
            r = R.rows.find((x) => x.it.bi + ':' + x.it.ii === k);
          return r.e.p.reduce((t, v) => t + v, 0);
        }); // every period, pending too
        ok('…+ on a cost element shows its items', await p8.$$eval('#tb tr.it a.open', (x) => x.length > 0));
        await p8.click('#tb tr.it a.open');
        await settle(p8, 800);
        const got = await p8.evaluate(() => ({
          page: __ST.xpPage,
          sum: R.rows.reduce((t, r) => t + (R.inc[r.i] ? R.amt[r.i] : 0), 0),
          chip: !!document.querySelector('#tools .xlf'),
        }));
        ok(
          'an item opens 4 SAP CJI3 transactions with only its lines – the same amount',
          got.page === 'lines' && got.chip && Math.abs(got.sum - want) < 0.01,
          JSON.stringify(got) + ' vs ' + want
        );
        await p8.click('[data-xlf]');
        await settle(p8, 800);
        ok(
          '…✕ shows every CJI3 line again (bucket and codes on each)',
          await p8.evaluate(
            () =>
              R.rows.length === __D.N - (__D.L.uns || []).filter(Boolean).length &&
              R.D.cols.some((c) => c.k === 'bk') &&
              R.D.cols.some((c) => c.k === 'pkg')
          )
        );
        await p8.$eval('#side [data-xp="ind"]', (x) => x.click());
        await settle(p8, 600);
      }
      {
        const [di] = await Promise.all([p8.waitForEvent('download', { timeout: 120000 }), p8.click('#bXpX')]);
        const fi = path.join(OUT, 'indirect.xlsx');
        await di.saveAs(fi);
        const ai = XL.utils.sheet_to_json(XL.readFile(fi).Sheets[XL.readFile(fi).SheetNames[0]], { header: 1, defval: '' }),
          n = await p8.evaluate(() => R.rows.length),
          ng = await p8.evaluate(() => new Set(R.rows.map((r) => r.g)).size + new Set(R.rows.map((r) => R.D.fam(r.g))).size);
        const ih = ai.findIndex((x) => /Head › Cost element/.test(x[0])),
          it2 = ai.findIndex((x) => x[0] === 'TOTAL');
        ok(
          'Indirect export: heads and cost elements with their items below',
          it2 - ih - 1 === n + ng && ai.some((x) => x[0] === 'Personnel and Manning' || /Personnel/.test(x[0])),
          it2 - ih - 1 + ' rows · expected ' + (n + ng)
        );
      }
      ok('…with an "Avg last 3 months" column', await p8.$$eval('#th th', (x) => x.some((e) => /Avg last 3 months/.test(e.textContent))));
      {
        const a = await p8.evaluate(() => {
          const r = R.rows.find((x) => Math.abs(R.D.cols.find((c) => c.k === 'td').v(x)) > 1000),
            c = R.D.cols.find((x) => x.k === 'a3'),
            k = R.rep;
          return [c.v(r), (r.e.p[k] + r.e.p[k - 1] + r.e.p[k - 2]) / 3];
        });
        ok('…= the last three months / 3', Math.abs(a[0] - a[1]) < 0.01, a.join(' vs '));
      }
      // a CJI3 line coded by hand: its own row in Summary and per month, with the line's code
      {
        const it0 = await p8.evaluate(() => {
          const b = __BK.findIndex((x) => x.id === 'Material');
          const it = __BK[b].items.slice().sort((x, y) => Math.abs(y.td) - Math.abs(x.td))[0];
          return { b, ii: it.ii, code: it.vals[3] };
        });
        await p8.evaluate(() => __GO('cod'));
        await settle(p8, 400);
        await p8.$eval(`#side [data-gt="cod"][data-bk="${it0.b}"]`, (x) => x.click());
        await settle(p8, 400);
        await p8.click('[data-cm="all"]:visible');
        await settle(p8, 300);
        await p8.fill('#q', it0.code);
        await settle(p8, 500);
        const ip = await p8.$('#tb tr.it input[data-f="pkg"]');
        await ip.fill('T31');
        await ip.press('Tab');
        await settle(p8, 400);
        const m9 = await p8.$('#asLater');
        if (m9) await m9.click();
        await p8.click('.ctabs [data-cv="lines"]');
        await settle(p8, 800);
        await p8.fill('#q', it0.code);
        await settle(p8, 600);
        const lp = await p8.$('#tb tr.it input[data-f="pkg"]');
        await lp.fill('T32');
        await lp.press('Tab');
        await settle(p8, 500);
        await p8.evaluate(() => __GO('xp'));
        await p8.$eval('#side [data-xp="month"]', (x) => x.click());
        await settle(p8, 800);
        eq(
          "Per month respects a hand-coded line: its own row with the line's code",
          await p8.evaluate(
            (x) =>
              R.rows
                .filter((r) => r.e.b === x.b && r.e.ii === x.ii)
                .map((r) => r.e.pkg)
                .sort(),
            it0
          ),
          ['T31', 'T32']
        );
        await p8.$eval('#side [data-xp="month"]', (x) => x.click());
        await settle(p8, 800);
        await p8.fill('#q', it0.code);
        await settle(p8, 700);
        await p8.click('#bOpen');
        await settle(p8, 500);
        const pk = await p8.evaluate(
          (x) =>
            R.rows
              .filter((r) => r.e.b === x.b && r.e.ii === x.ii)
              .map((r) => r.e.pkg)
              .sort(),
          it0
        );
        eq('Expenses per month: the same two rows', pk, ['T31', 'T32']);
        const t2 = await p8.evaluate((x) => {
            const c = R.D.cols.find((y) => y.k === 'tdAmount');
            return R.rows.filter((r) => r.e.b === x.b && r.e.ii === x.ii).reduce((t, r) => t + c.v(r), 0);
          }, it0),
          w2 = await p8.evaluate((x) => __BK[x.b].items[x.ii].td, it0);
        ok('…and the two rows add up to the item', Math.abs(t2 - w2) <= 1, t2 + ' vs ' + w2);
      }
      await p8.evaluate(() => __GO('xp'));
      await p8.$eval('#side [data-xp="month"]', (x) => x.click());
      await settle(p8, 800);
      await p8.evaluate(() => document.querySelector('#th .fb').click());
      await settle(p8, 300);
      ok(
        'the column filter opens clear of the side navigation',
        await p8.evaluate(
          () => document.getElementById('pop').getBoundingClientRect().left >= document.getElementById('nav').getBoundingClientRect().right
        )
      );
      await p8.mouse.click(900, 880);
      {
        const si = await p8.evaluate(() => __BK.findIndex((x) => x.id === 'Subcontractor'));
        await p8.evaluate(() => __GO('cod'));
        await settle(p8, 300);
        await p8.$eval(`#side .rh[data-bk="${si}"]`, (x) => x.click());
        await settle(p8, 400);
        await p8.click('.ctabs [data-cv="subpo"]');
        await settle(p8, 800);
        ok(
          'Coding › Subcontractor has a POs tab (the PO view)',
          await p8.evaluate(
            () => __ST.tab === 'sub' && __ST.sub === 'po' && document.querySelectorAll('#tb tr.grp').length > 0 && __SEC() === 'cod'
          )
        );
        await p8.evaluate(() => __GO('dash'));
        await p8.$eval('#side [data-rates]', (x) => x.click());
        await settle(p8, 500);
        await p8.click('[data-rt="s"]'); // Rates › Subcontractor
        await settle(p8, 800);
        ok(
          'Reports › Rates › Subcontractor: rates by PKG, read only (no code boxes, no PO allocation)',
          await p8.evaluate(
            () =>
              __ST.sub === 'pkg' &&
              __SEC() === 'dash' &&
              document.getElementById('pg-pkg').classList.contains('on') &&
              !document.querySelector('#pg-pkg input[data-wf], #pg-pkg [data-pkv], #pkAddT, #pfGo')
          )
        );
        await p8.evaluate(() => __GO('chk'));
        await p8.$eval('#side [data-sv="bridge"]', (x) => x.click());
        await settle(p8, 600);
        ok('Check › Bridge to CJI3', await p8.evaluate(() => __ST.sub === 'bridge' && __SEC() === 'chk'));
        await navClick(p8, '#nrep [data-ngo="sub:reg"]'); // its one home: the Reports menu
        await settle(p8, 800);
        ok(
          'Reports › PO register (its own page, no tabs)',
          await p8.evaluate(() => __ST.sub === 'reg' && __SEC() === 'reg' && document.querySelectorAll('#tb tr.it').length > 5)
        );
        const [dr] = await Promise.all([p8.waitForEvent('download', { timeout: 120000 }), p8.click('#bXpX')]);
        const frg = path.join(OUT, 'po_register.xlsx');
        await dr.saveAs(frg);
        const wr = XL.readFile(frg);
        ok(
          '…and it exports to Excel',
          wr.SheetNames[0] === 'PO register' && XL.utils.sheet_to_json(wr.Sheets['PO register'], { header: 1 }).length > 10
        );
        if (F.zscd04) {
          // ZSCD04 (5.38): the deductions per PO up to the cut – information only, the cost does not change
          const g = await p8.evaluate(() => {
            const c = R.D.cols.map((x) => x.k),
              tot = (k) => R.D.rows.reduce((s, r) => s + R.D.cols.find((x) => x.k === k).v(r), 0);
            return {
              c,
              ret: tot('dret'),
              wht: tot('dwht'),
              vat: tot('dvat'),
              add: tot('dadd'),
              net: tot('net'),
              td: tot('td'),
              diff: R.diff,
            };
          });
          const D4 = require('../src/zscd04').readDed([path.join(DATA, F.zscd04)]),
            cutYm = String(await p8.evaluate(() => __ST.cut)).slice(0, 7),
            sum = (i) =>
              Object.values(D4.byPo).reduce(
                (s, o) => s + Object.entries(o).reduce((a, [ym, v]) => a + (!ym || ym <= cutYm ? v[i] : 0), 0),
                0
              );
          ok(
            'PO register with ZSCD04: Retention · W/H tax · VAT · Additional · Deductions · Net',
            ['dret', 'dwht', 'dvat', 'dadd', 'dtot', 'net'].every((k) => g.c.includes(k)),
            g.c.join(',')
          );
          ok(
            '…each column ties to ZSCD04 up to the cut',
            [g.ret - sum(0), g.wht - sum(1), g.vat - sum(2), g.add - sum(3)].every((x) => Math.abs(x) < 0.01),
            JSON.stringify(g)
          );
          ok(
            '…Net = To date − retention − withholding tax − VAT (additional is already in CJI3)',
            Math.abs(g.net - (g.td - g.ret - g.wht - g.vat)) < 0.01
          );
          eq(
            '…deductions up to the cut (retention, WHT, VAT, additional)',
            [g.ret, g.wht, g.vat, g.add].map((x) => Math.round(x)),
            want(
              'zscd04:cut',
              [g.ret, g.wht, g.vat, g.add].map((x) => Math.round(x))
            )
          );
          ok('…the deductions do not change the cost: difference 0', Math.abs(g.diff) < 0.01);
          const hd = XL.utils.sheet_to_json(wr.Sheets['PO register'], { header: 1 }).slice(0, 6).flat().join('|');
          ok('…and the Excel export has the deduction columns', /Retention/.test(hd) && /Deductions/.test(hd), hd.slice(0, 200));
        }
        await p8.evaluate(() => __GO('cod'));
        await settle(p8, 400);
        ok('2 Code has no Packages tab: Subcontractor is coded on Items', !(await p8.$('[data-cv="subpk"]')));
      }
      eq('difference stays 0', await p8.evaluate(() => R.diff), 0);
      await c8.close();
    }
  }

  if (RUN('8')) {
    head('7f. Owner-supplied material: quantity with no amount, valued at your rate');
    {
      const { ctx: c10, p: p10 } = await open(APP);
      const n0 = await p10.evaluate(() => {
        const { L, N } = __D;
        let n = 0;
        for (let i = 0; i < N; i++) if (Math.abs(L.amt[i]) < 0.005 && Math.abs(L.qty[i]) > 1e-9) n++;
        return n;
      });
      if (!n0) ok('no owner-supplied lines in this project', true);
      else {
        await p10.evaluate(() => __GO('adj'));
        await settle(p10, 300);
        await p10.$eval('#side [data-gt="own"]', (x) => x.click());
        await settle(p10, 700);
        ok(
          'Adjust › Owner-supplied material lists every material with quantity and no amount',
          await p10.evaluate((n) => R.rows.reduce((t, r) => t + r.o.n, 0) === n, n0)
        );
        ok(
          '…and Check counts the ones still without a rate',
          (await p10.evaluate(() => {
            __GO('chk');
            return true;
          })) &&
            (await p10.$eval('#side [data-gt="chk"]', (x) => x.click()),
            await settle(p10, 400),
            await p10.evaluate(() => /Owner-supplied material/.test(document.querySelector('#pages .page.on').innerText)))
        );
        await p10.evaluate(() => __GO('adj'));
        await p10.$eval('#side [data-gt="own"]', (x) => x.click());
        await settle(p10, 500);
        const k = await p10.$eval('#tb input.ownr', (x) => x.dataset.k),
          td0 = await p10.evaluate(() => R.toDate),
          want = await p10.evaluate((kk) => {
            const { L, N } = __D;
            let q = 0;
            for (let i = 0; i < N; i++) {
              const it = __BK[L.b[i]].items[L.it[i]];
              if (it.k === kk && Math.abs(L.amt[i]) < 0.005 && Math.abs(L.qty[i]) > 1e-9 && R.per[i] < R.per.length && R.inc[i])
                q += L.qty[i];
            }
            return q;
          }, k);
        const i10 = await p10.$('#tb input.ownr');
        await i10.fill('10');
        await i10.press('Enter');
        await settle(p10, 700);
        const m10 = await p10.$('#asLater');
        if (m10) await m10.click();
        const g = await p10.evaluate(() => ({ own: R.ownIn, td: R.toDate, diff: R.diff }));
        ok(
          'a rate adds qty × rate to the cost (Owner material in)',
          Math.abs(g.own - want * 10) < 0.01 && g.own > 0,
          JSON.stringify(g) + ' · qty ' + want
        );
        eq('…and the difference to CJI3 stays 0', g.diff, 0);
        ok('…shown in the footer', /Owner material in/.test(await p10.$eval('#sbar', (e) => e.textContent)));
        const v1 = await p10.evaluate(() => R.ownIn);
        await p10.click('#tb [data-ownyn]');
        await settle(p10, 700);
        ok(
          'Owner-supplied? No: the material leaves the cost and the count',
          (await p10.evaluate((v) => R.ownIn === 0 && v > 0 && R.rows.some((r) => !r.o.yes), v1)) &&
            (await p10.evaluate(() => R.diff === 0))
        );
        await p10.keyboard.press('Control+z');
        await settle(p10, 600);
        const nG = await p10.$$eval('[data-owngl]', (x) => x.length),
          n1 = await p10.evaluate(() => ownStats().n);
        await p10.click('[data-owngl]');
        await settle(p10, 700);
        ok(
          'the rule: taking out a SAP cost element takes its materials out',
          nG >= 1 && (await p10.evaluate((n) => ownStats().n < n && ownStats().out > 0 && R.diff === 0, n1))
        );
        await p10.keyboard.press('Control+z');
        await settle(p10, 600);
        await p10.keyboard.press('Control+z');
        await settle(p10, 600);
        ok('Undo takes the rate away', await p10.evaluate((t) => R.ownIn === 0 && Math.abs(R.toDate - t) < 0.01, td0));
      }
      await c10.close();
    }

    head('8. Save codes and read them back');
    const it1 = await p.$('#tb input[data-f="pkg"]');
    await it1.fill('T02');
    await it1.press('Enter');
    await settle(p, 400);
    const [dlS] = await Promise.all([p.waitForEvent('download'), p.$eval('#bSave', (b) => b.click())]);
    const codes = path.join(OUT, 'codes.json');
    await dlS.saveAs(codes);
    ok('Save writes a codes file', fs.statSync(codes).size > 100);
    const { ctx: ctx2, p: p2 } = await open(APP);
    await p2.evaluate(() => {
      localStorage.clear();
    });
    await p2.reload();
    await p2.waitForFunction(() => document.querySelector('#tabs button'));
    await p2.waitForTimeout(1500);
    ok('a fresh browser has no T02 yet', await p2.evaluate(() => !__BK[0].items.some((x) => x.pkg === 'T02')));
    await p2.setInputFiles('#file', codes);
    await p2.waitForTimeout(2500);
    ok('Import brings the code back', await p2.evaluate(() => __BK[0].items.some((x) => x.pkg === 'T02')));
    eq('difference stays 0 after import', await p2.evaluate(() => R.diff), 0);
    await ctx2.close();
    // the reports of the earlier offline tools (Inventory / Subcontract Cost Report): a 'Coding' sheet, header a few rows down
    {
      const ExcelJS = require('exceljs'),
        pick = await p.evaluate(() => {
          const m = __BK.find((x) => x.id === 'Material'),
            s2 = __BK.find((x) => x.id === 'Subcontractor');
          return {
            mat: m.items.slice(0, 3).map((i) => [i.vals[2], i.vals[3], i.vals[4]]),
            sub: s2.items.slice(0, 3).map((i) => [i.vals[0], i.vals[1], i.vals[2]]),
          };
        });
      const mk = async (fn, head, rows) => {
        const wb = new ExcelJS.Workbook();
        wb.addWorksheet('Summary').addRow(['old report']);
        const ws = wb.addWorksheet('Coding');
        ws.addRow(['Materials still to code']);
        ws.addRow(['0']);
        ws.addRow(['Live']);
        ws.addRow(head);
        rows.forEach((r) => ws.addRow(r));
        const f = path.join(OUT, fn);
        await wb.xlsx.writeFile(f + '.part'); // whole or not at all: the second part of npm test may be waiting to read it
        fs.renameSync(f + '.part', f);
        return f;
      };
      const fi = await mk(
        'old_inventory_coding.xlsx',
        ['Family', 'Division', 'Material group (SAP)', 'Material', 'Description', 'Unit', 'CSI', 'MNL', 'Cost element', 'Status'],
        pick.mat.map(([g, m, d], k) => ['M', 'M03', g, m, d, 'TO', 'S.03' + k, 'MAT', 'MAT-' + k, 'Coded'])
      );
      const fs2 = await mk(
        'old_subcontract_coding.xlsx',
        ['Type of works (SAP)', 'Service', 'Description', 'Unit', 'DIV', 'PKG', 'MNL', 'Cost element', 'Status'],
        pick.sub.map(([t, sv, d], k) => [t, sv, d, 'M3', 'DIV 03', 'S.0' + k, 'SUB', 'SUB-' + k, 'Coded'])
      );
      const { ctx: c9, p: p9 } = await open(APP);
      await p9.evaluate(() => localStorage.clear());
      await p9.reload();
      await p9.waitForFunction(() => document.querySelector('#tabs button'));
      await p9.waitForTimeout(1500);
      await p9.setInputFiles('#file', fi);
      await p9.waitForTimeout(2000);
      eq(
        'earlier Inventory report: CSI → PKG, MNL and cost element read by material',
        await p9.evaluate(
          (ms) =>
            ms.map((m) => {
              const it = __BK.find((x) => x.id === 'Material').items.find((i) => i.vals[3] === m);
              return [it.pkg, it.mnl, it.ce].join('/');
            }),
          pick.mat.map((x) => x[1])
        ),
        ['S.030/MAT/MAT-0', 'S.031/MAT/MAT-1', 'S.032/MAT/MAT-2']
      );
      await p9.setInputFiles('#file', fs2);
      await p9.waitForTimeout(2000);
      eq(
        'earlier Subcontract Cost Report: DIV, PKG, MNL, cost element read by service',
        await p9.evaluate(
          (ss) =>
            ss.map((sv) => {
              const it = __BK.find((x) => x.id === 'Subcontractor').items.find((i) => i.vals[1] === sv[1] && i.vals[2] === sv[2]);
              return [it.div, it.pkg, it.mnl, it.ce].join('/');
            }),
          pick.sub
        ),
        ['DIV 03/S.00/SUB/SUB-0', 'DIV 03/S.01/SUB/SUB-1', 'DIV 03/S.02/SUB/SUB-2']
      );
      eq('difference stays 0 after reading them', await p9.evaluate(() => R.diff), 0);
      // the Data sheet of the earlier Material report: one issue line (Material doc. = CJI3 "Ref. document number") coded other than its material
      {
        const one = await p9.evaluate(() => {
          const { L, S, N } = __D,
            mi = __BK.findIndex((x) => x.id === 'Material');
          for (let i = 0; i < N; i++)
            if (L.b[i] === mi && L.ref && S[L.ref[i]]) {
              const it = __BK[mi].items[L.it[i]];
              return { i, ref: S[L.ref[i]], mat: it.vals[3], g: it.vals[2], d: it.vals[4], n: it.lines ? it.lines.length : 0 };
            }
          return null;
        });
        ok('CJI3 lines keep the Ref. document number (the material document)', !!one);
        if (one) {
          const wb = new ExcelJS.Workbook();
          wb.addWorksheet('Summary').addRow(['old report']);
          const ws = wb.addWorksheet('Coding');
          ws.addRow(['Materials still to code']);
          ws.addRow(['0']);
          ws.addRow(['Live']);
          ws.addRow([
            'Family',
            'Division',
            'Material group (SAP)',
            'Material',
            'Description',
            'Unit',
            'PKG',
            'MNL',
            'Cost element',
            'Status',
          ]);
          ws.addRow(['M', 'M03', one.g, one.mat, one.d, 'TO', '', '', '', 'To code']); // blank on the Coding sheet – coded on the Data tab
          const wd = wb.addWorksheet('Data');
          wd.addRow([
            'Family',
            'Division',
            'Material group',
            'Material',
            'Description',
            'Unit',
            'PKG',
            'MNL',
            'Cost element',
            'Period',
            'Posting date',
            'WBS element',
            'Issue type',
            'Material doc.',
            'Qty',
            'Rate',
            'Amount',
          ]);
          wd.addRow(['M', 'M03', one.g, one.mat, one.d, 'TO', 'S.0499', 'MAT', 'MAT-B', '2026-01', '', '', 'Project', one.ref, 1, 1, 1]);
          wd.addRow([
            'M',
            'M03',
            one.g,
            one.mat,
            one.d,
            'TO',
            'S.0400',
            'MAT',
            'MAT-A',
            '2026-01',
            '',
            '',
            'Project',
            'X-OTHER',
            100,
            1,
            100,
          ]); // most of the amount
          const fd = path.join(OUT, 'old_inventory_data.xlsx');
          await wb.xlsx.writeFile(fd);
          await p9.setInputFiles('#file', fd);
          await p9.waitForTimeout(2000);
          const got = await p9.evaluate((o) => {
            const it = __BK.find((x) => x.id === 'Material').items.find((x) => x.vals[3] === o.mat),
              ov = __OVR()[__D.L.id[o.i]] || {};
            return [it.pkg, it.ce, ov.pkg || '', ov.ce || ''].join('/');
          }, one);
          eq(
            'earlier Material report › Data tab: blank on the Coding sheet – the material takes the Data code with most of its amount, the line its own',
            got,
            'S.0400/MAT-A/S.0499/MAT-B'
          );
          ok(
            '…the message counts the line',
            /1 coded from its Data tab.*1 lines with their own code from the Data tab/.test(await p9.$eval('#toast', (e) => e.textContent))
          );
          eq('…difference stays 0', await p9.evaluate(() => R.diff), 0);
        }
      }
      await p9.setInputFiles('#file', [fi, fs2]);
      await p9.waitForTimeout(3000);
      ok(
        'Import codes takes several files at once (Material report + Subcontractor report)',
        /Imported – old_inventory_coding\.xlsx.*old_subcontract_coding\.xlsx/.test(await p9.$eval('#toast', (e) => e.textContent))
      );
      await c9.close();
    }
  }

  if (RUN('8b')) {
    head('8b. Auto-save to the data file');
    {
      const ctx4 = await browser.newContext({ viewport: { width: 1600, height: 900 } });
      // a stand-in for the browser's "save file" window, which a test cannot click
      await ctx4.addInitScript(() => {
        window.__file = { name: 'SUTH_register.db', bytes: null, writes: 0 };
        window.showSaveFilePicker = async () => ({
          name: window.__file.name,
          queryPermission: async () => 'granted',
          requestPermission: async () => 'granted',
          getFile: async () => new Blob([window.__file.bytes || new Uint8Array()]),
          createWritable: async () => {
            const parts = [];
            return {
              write: async (d) => {
                parts.push(d);
              },
              close: async () => {
                window.__file.bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
                window.__file.writes++;
              },
            };
          },
        });
      });
      const p4 = await ctx4.newPage();
      p4.on('pageerror', (e) => errs.push(e.message));
      await p4.goto('file://' + APP);
      await p4.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 60000 });
      await p4.waitForTimeout(1200);
      await p4.evaluate(() => __GO('cod'));
      await settle(p4, 300);
      const i4 = await p4.$('#tb input[data-f="pkg"]');
      await i4.fill('T03');
      await i4.press('Enter');
      await settle(p4, 900);
      if (await p4.$('#pkask:not([hidden]) #pkaskL')) await p4.click('#pkaskL'); // the data-file question waits for this one (5.39)
      await p4.waitForSelector('#asPick', { timeout: 10000 });
      await p4.click('#asPick');
      await p4.waitForFunction(() => DBF.cur > 0 && DBF.st === 'ok' && dbOne('SELECT count(*) AS n FROM codes').n > 0, null, {
        timeout: 60000,
      });
      await p4.waitForFunction(() => !DBF.busy && !DBF.again);
      await settle(p4, 500);
      const SQL = await require('sql.js')(),
        rd = async () =>
          new SQL.Database(
            Buffer.from(
              await p4.evaluate(async () => {
                const r = new FileReader();
                return new Promise((res) => {
                  r.onload = () => res(String(r.result).split(',')[1]);
                  r.readAsDataURL(new Blob([window.__file.bytes]));
                });
              }),
              'base64'
            )
          ),
        cnt = (db, v) => db.exec(`SELECT count(*) FROM codes WHERE pkg = '${v}'`)[0].values[0][0];
      {
        const db = await rd();
        ok(
          'Create data file: the build and the codes are written to it',
          cnt(db, 'T03') > 0,
          JSON.stringify(db.exec("SELECT count(*), sum(pkg != '') FROM codes")[0].values)
        );
      }
      ok(
        'saved to SUTH_register.db: ✓ Saved in the top bar, the file on the project card',
        (await p4.$eval('#hasv', (e) => /Saved/.test(e.textContent) && /SUTH_register\.db/.test(e.querySelector('[title]').title))) &&
          (await p4.$eval('#nprj', (e) => /SUTH_register\.db/.test(e.textContent))),
        await p4.$eval('#hasv', (e) => e.textContent.slice(0, 300))
      );
      const w0 = await p4.evaluate(() => window.__file.writes);
      const i5 = (await p4.$$('#tb input[data-f="pkg"]'))[1];
      await i5.fill('T04');
      await i5.press('Enter');
      await p4.waitForFunction((w) => window.__file.writes > w, w0, { timeout: 30000 }).catch(() => {});
      await p4.waitForFunction(() => !DBF.busy && !DBF.again);
      await settle(p4, 300);
      ok('the next change saves itself', cnt(await rd(), 'T04') > 0);
      ok('no second question once a data file is there', !(await p4.$('#asm')));
      await ctx4.close();
    }
  }

  if (RUN('7h')) {
    head('7h. Adjustment lines, Source in Expenses, Summary period, footer links');
    {
      const { ctx: c12, p: q } = await open(APP);
      const tot = () => q.evaluate(() => R.D.foot(R.rows));
      // some adjustments: VAT on certificates, owner material at its own paid rate
      await q.evaluate(() => {
        const v = document.getElementById('vat');
        v.value = 'Include VAT';
        v.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await settle(q, 600);
      if (await q.evaluate(() => __SECS().includes('adj'))) {
        await q.evaluate(() => __GO('adj'));
        await settle(q, 300);
        if (await q.$('#side [data-gt="own"]')) {
          await q.$eval('#side [data-gt="own"]', (x) => x.click());
          await settle(q, 500);
          const ow = await q.$('#ownAll');
          if (ow) {
            await ow.click();
            await settle(q, 500);
          }
        }
      }
      {
        const m = await q.$('#asLater');
        if (m) await m.click();
      }
      await q.evaluate(() => __GO('adj'));
      await settle(q, 300);
      await q.$eval('#side [data-gt="adjl"]', (x) => x.click());
      await settle(q, 900);
      const g = await q.evaluate(() => ({
        diff: R.diff,
        sum: R.rows.filter((r) => r.on).reduce((t, r) => t + r.a, 0),
        want: R.toDate + R.pend - __D.N * 0 - 0,
        cost: 0,
        vat: R.rows.filter((r) => r.k === 'VAT in').reduce((t, r) => t + r.a, 0),
        vatIn: R.vatIn,
        ties: /✓ ties/.test(document.getElementById('bkbar').textContent), // the To date card (5.28)
        cards: [...document.querySelectorAll('#bkbar .akc[data-adjk]')].length,
      }));
      const cost = await q.evaluate(() => {
        let t = 0;
        return document.querySelector('#sbar').textContent.includes('CJI3') ? 1 : t;
      });
      ok(
        'Adjust › Adjustment lines: every adjustment line by line, CJI3 + added − taken out = To date + Pending',
        g.ties && Math.abs(g.diff) < 0.01,
        JSON.stringify(g)
      );
      eq("…VAT in lines add up to the footer's VAT in", r2(g.vat), r2(g.vatIn), 1);
      ok(
        '…grouped by month (dark row) then kind, the kind named once on its row; it opens with the kinds folded',
        await q.evaluate(
          () =>
            R.D.groups &&
            !!R.D.fam &&
            R.rows.every((r) => r.g.endsWith('|' + r.k)) &&
            !R.D.cols.some((c) => c.k === 'kind') &&
            [...document.querySelectorAll('tr.grp.sub .tg')].every((x) => x.textContent === '+')
        )
      );
      {
        const [d] = await Promise.all([q.waitForEvent('download', { timeout: 120000 }), q.click('#bXpX, [data-adjx]')]);
        const f = path.join(OUT, 'adjustment_lines.xlsx');
        await d.saveAs(f);
        const wb = require('xlsx').readFile(f),
          want = await q.evaluate(() => {
            const s = __ADJ.sum();
            return { names: s.ks.map((x) => __ADJ.pl[x.k]), n: s.ks.map((x) => x.n + x.nx), diff: s.diff };
          });
        ok('…exports to Excel: the Summary sheet first', wb.SheetNames[0] === 'Summary');
        ok(
          '…then a sheet per kind with every line, counted or not (5.28)',
          JSON.stringify(wb.SheetNames.slice(1)) === JSON.stringify(want.names) &&
            want.names.every(
              (s, j) => require('xlsx').utils.sheet_to_json(wb.Sheets[s], { range: 3, defval: '' }).length === want.n[j] + 1 // + the TOTAL row
            ),
          JSON.stringify([wb.SheetNames, want])
        );
        ok('…a KPI card per kind, a click shows only its lines', g.cards === want.names.length, String(g.cards));
      }
      // footer: an adjustment opens its lines; CJI3 opens the SAP CJI3 transactions
      if (await q.$('#sbar [data-sgo^="adj:VAT"]')) {
        await q.click('#sbar [data-sgo^="adj:VAT"]');
        await settle(q, 700);
        ok(
          'footer › VAT in opens Adjustment lines, only VAT in',
          await q.evaluate(() => __ST.tab === 'adjl' && R.rows.length > 0 && R.rows.every((r) => r.k === 'VAT in'))
        );
      }
      await q.click('#sbar [data-sgo="xl"]');
      await q.waitForTimeout(1200);
      ok(
        'footer › CJI3 opens Expenses › SAP CJI3 transactions: the pure CJI3 lines at their CJI3 amount',
        await q.evaluate(() => {
          if (__ST.tab !== 'xpm' || __ST.xpPage !== 'lines') return false;
          const { L, N } = __D;
          let t = 0,
            n = 0;
          for (let i = 0; i < N; i++)
            if (!(L.uns || [])[i]) {
              t += L.amt[i];
              n++;
            }
          return R.rows.length === n && Math.abs(+R.D.foot(R.rows).amt.replace(/,/g, '') - t) < 1;
        })
      );
      // Expenses › Per month: Source filter
      await q.evaluate(() => __GO('xp'));
      await settle(q, 300);
      await q.$eval('#side [data-xp="month"]', (x) => x.click());
      await settle(q, 800);
      const tdSum = () =>
        q.evaluate(() => {
          const c = R.D.cols.find((x) => x.k === 'tdAmount');
          return R.rows.reduce((t, r) => t + c.v(r), 0);
        });
      eq('Per month: the To date total is To date', r2(await tdSum()), r2(await q.evaluate(() => R.toDate)), 1);
      await q.selectOption('[data-xsrcs]', 'adj');
      await settle(q, 600);
      ok(
        'Source › Adjustments only: VAT in and owner material rows, no CJI3 rows',
        await q.evaluate(() => R.rows.length > 0 && R.rows.every((r) => r.e.src !== 'CJI3'))
      );
      eq(
        '…their total = VAT in + owner material in (+ what is included from not yet in CJI3)',
        r2(await tdSum()),
        r2(await q.evaluate(() => R.vatIn + R.ownIn + R.unsIn)),
        2
      );
      await q.selectOption('[data-xsrcs]', '');
      await settle(q, 400);
      eq('difference stays 0', await q.evaluate(() => R.diff), 0);
      await c12.close();
    }
  }

  if (RUN('7i')) {
    head('7i. Codes › PKG list: a new PKG asks for its name, the footer warns, the list names it');
    const { ctx: c13, p: q } = await open(APP);
    await q.evaluate(() => __GO('cod'));
    await settle(q, 300);
    const later = async () => {
      const m = await q.$('#asLater');
      if (m) await m.click();
    };
    await later();
    for (const [n, c] of [
      [0, 'T91'],
      [1, 'T92'],
    ]) {
      const i = (await q.$$('#tb input[data-f="pkg"]'))[n];
      await i.fill(c);
      await i.press('Enter');
      await settle(q, 500);
      await later();
    }
    ok(
      'a new PKG typed while coding: "T92 is a new PKG – name it"',
      await q.evaluate(() => {
        const m = document.getElementById('pkask');
        return !!m && !m.hidden && /T92 is a new PKG/.test(m.textContent);
      })
    );
    ok('the footer warns: PKG without a name 2', /PKG without a name\s*2/.test(await q.$eval('#sbar', (e) => e.textContent)));
    await q.fill('#pkaskN', 'Test package');
    await q.press('#pkaskN', 'Enter');
    await settle(q, 400);
    ok('naming it there: one left', /PKG without a name\s*1/.test(await q.$eval('#sbar', (e) => e.textContent)));
    await q.click('#sbar [data-sgo="pkl:no"]');
    await settle(q, 700);
    ok(
      'the footer opens Codes › PKG list – the whole list, no filters; the PKG with no name says so on its row',
      await q.evaluate(
        () =>
          __ST.tab === 'pkl' &&
          !document.querySelector('#psum [data-pkf]') &&
          /Test package/.test(document.getElementById('psum').innerHTML) &&
          [...document.querySelectorAll('#psum input.psin.miss')].some((i) => /T91/.test(i.dataset.psn))
      )
    );
    await q.fill('#psum input[data-psn="direct|T91"]', 'Second package');
    await q.press('#psum input[data-psn="direct|T91"]', 'Tab');
    await settle(q, 500);
    ok('naming it in the list: the warning is gone', !(await q.$('#sbar [data-sgo="pkl:no"]')));
    eq('difference stays 0', await q.evaluate(() => R.diff), 0);
    await c13.close();
  }

  if (RUN('7j')) {
    head('7j. Monthly job: the steps of the top bar with their status, Go opens the place, then the export');
    const { ctx: c14, p: q } = await open(APP);
    ok('⋯ More shows Monthly job n / 7', /Monthly job[\s\S]*\d \/ 7/.test(await q.$eval('#bJob', (e) => e.textContent)));
    await more(q).then(() => q.click('#bJob'));
    await settle(q, 500);
    eq(
      'the panel: the steps with the top-bar names (5.39)',
      await q.$$eval('#mjob .st:not(.end) .tx > b', (b) => b.map((x) => x.textContent)),
      ['Data', 'Data adjustment', 'Coding', 'Actual', 'Budget', 'Forecast', 'Client Invoices']
    );
    ok(
      '…each says when it is done, the closing export, Data done (difference 0)',
      await q.evaluate(
        () =>
          document.querySelectorAll('#mjob .st:not(.end) .w').length === 7 &&
          !!document.querySelector('#mjob .st.end') &&
          document.querySelector('#mjob .st').classList.contains('ok') &&
          /difference 0\.00/.test(document.getElementById('mjob').textContent)
      )
    );
    {
      const g = await q.evaluate(() => document.querySelector('#mjob .now .go').dataset.job);
      await q.click('#mjob .now .go');
      await settle(q, 600);
      const t = await q.evaluate(() => __ST.tab);
      ok('"Now" step › Go opens it (' + g + ' → ' + t + ')', g === t || (g === 'uns' && t === 'uns') || (g === 'cod' && t === 'cod'));
    }
    if (await q.evaluate(() => document.getElementById('mjob').hidden)) await more(q).then(() => q.click('#bJob'));
    {
      const go = await q.$$eval('#mjob .st:not(.end) .go:not(.x2)', (b) => b.map((x) => x.dataset.job));
      ok('Data adjustment › Go points at one of its places (' + go[1] + ')', ['uns', 'dep', 'own', 'adjl'].includes(go[1]));
      eq('Budget › Go opens Cost Analysis, Forecast › All PKGs', [go[4], go[5]], ['bca', 'bsum']);
    }
    // from the Expenses page, where the top Export Excel exports only the page: the panel's button exports the monthly report
    if (await q.evaluate(() => document.getElementById('mjob').hidden)) await more(q).then(() => q.click('#bJob'));
    await q.evaluate(() => document.querySelector('#mjob .st.end .go.x2').click());
    await settle(q, 600);
    ok('the closing row › Expenses opens the Expenses page', await q.evaluate(() => __ST.tab === 'xpm'));
    if (await q.evaluate(() => document.getElementById('mjob').hidden)) await more(q).then(() => q.click('#bJob'));
    await q.evaluate(() => document.querySelector('#mjob .st.end .go').click());
    await q.waitForTimeout(1500);
    ok(
      'Export the monthly report: marked exported at once, panel still open',
      await q.evaluate(
        () => !document.getElementById('mjob').hidden && /exported for this cut ✓/.test(document.querySelector('#mjob .st.end').textContent)
      )
    );
    await c14.close();
  }

  if (RUN('7l')) {
    head('7l. Budget: read a cost report, PKG page (budget · EV · actuals · provision · ETC · EAC), progress, export');
    // a small cost report made here (no real figures): 1 PKG TST-01 (division T91), 1 BOQ item of 100 m3 over 2 building types,
    // done 40 m3; 2 resources: M-100 ready mix 1,000 / m3 and S-50 pouring 50 / m3 → BAC 105,000, EV 40% = 42,000
    const ExcelJS = require('exceljs');
    const cw = new ExcelJS.Workbook();
    const dp = cw.addWorksheet('Direct plan');
    dp.addRow([
      'Item code',
      'PKG',
      'Division',
      'Description',
      'UNIT',
      'Type A',
      'Type B',
      'Contract Quantity',
      'Type A B1',
      'Type B B1',
      'Takeoff B1',
      'Type A B1',
      'Type B B1',
      'EV Q.B1',
    ]);
    dp.addRow(['', 'TST-01', '', 'DIVISION 99 - TEST WORKS']);
    dp.addRow(['R-TST-01-1-01', 'TST-01', 'T91', 'Test concrete', 'M3', 60, 40, 100, 60, 40, 100, 30, 10, 40]);
    const ca = cw.addWorksheet('Cost Analysis');
    ca.addRow(['Cost Code', 'Level', 'CSI Code', 'EXP Code', 'Cost Element Code', 'Description']);
    ca.addRow(['', '', '', '', '', '', 'Res Unit', 'TAKE OFF', 'BAC', 'Resource takeoff Q']);
    ca.addRow(['R-TST-01-1-01', 3, 'TST-01', '', '', 'Test concrete', '', 100, '', '']);
    ca.addRow(['R-TST-01-1-01', 4, 'TST-01', 'M', 'M-100', 'Ready mix test', '/m3', 100, 100000, 100]);
    ca.addRow(['R-TST-01-1-01', 4, 'TST-01', 'S', 'S-50', 'Pouring test', '/m3', 100, 5000, 100]);
    const sm = cw.addWorksheet('Summary');
    sm.addRow(['Direct']);
    sm.addRow(['', 'Test work Packages']);
    sm.addRow(['TST-01', 'Test package']);
    const crf = path.join(OUT, 'cost_report_test.xlsx');
    await cw.xlsx.writeFile(crf);
    const { ctx: c16, p: q } = await open(APP);
    await q.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('cost-register')) localStorage.removeItem(k);
    });
    await q.reload();
    await q.waitForFunction(() => document.querySelector('#tabs button'));
    await q.waitForTimeout(1200);
    await q.$eval('#tabs [data-s="bud"]', (x) => x.click());
    await settle(q, 400);
    ok('Budget: before a cost report, the page asks for it', /Read the cost report/.test(await q.$eval('#bud', (e) => e.textContent)));
    {
      const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.$eval('[data-bud="read"]', (b) => b.click())]);
      await fc.setFiles(crf);
    }
    await q.waitForFunction(() => document.querySelector('#bud .bd-t'), null, { timeout: 30000 });
    const T0 = await q.evaluate(() => {
      const C = __BUD.calc(),
        t = __BUD.sum([...C.pk.get('TST-01').values()]);
      return { bac: t.bac, ev: t.ev };
    });
    eq('All PKGs: TST-01 with BAC 105,000 (Cost Analysis)', Math.round(T0.bac), 105000);
    eq('…EV = done 40 of 100 m3 × the resources = 42,000', Math.round(T0.ev), 42000);
    eq(
      'PKG names: the name from the cost report Summary sheet fills TST-01',
      await q.evaluate(() => __BUD.pkgLabel('TST-01')),
      'Test package'
    );
    // code two items of the register to the PKG: one on a budget resource (by the division code T91), one on a cost element not in the budget
    const pick = await q.evaluate(() => {
      const mi = __BK.findIndex((b) => b.id === 'Material'),
        its = __BK[mi].items.filter((x) => x.td > 1000).slice(0, 2);
      __BUD.code(mi, its[0].ii, 'T91', 'MAT', 'M-100');
      __BUD.code(mi, its[1].ii, 'TST-01', 'SUB', 'X-9');
      return { a: its[0].td, b: its[1].td };
    });
    await settle(q, 400);
    const r1 = await q.evaluate(() => {
      const m = __BUD.calc().pk.get('TST-01');
      return { m100: m.get('M-100').aa, x9: m.get('X-9') ? { aa: m.get('X-9').aa, g: m.get('X-9').g, nb: m.get('X-9').nb } : null };
    });
    eq('actuals: the line coded T91 (division) + M-100 lands on the M-100 resource', Math.round(r1.m100), Math.round(pick.a));
    ok(
      '…a cost element not in the budget (X-9) is its own "no budget" line, in its MNL group (SUB)',
      r1.x9 && r1.x9.nb && r1.x9.g === 'SUB' && Math.round(r1.x9.aa) === Math.round(pick.b)
    );
    // the PKG page: type a provision 10 × 1,000 on M-100 and an ETC rate
    await q.evaluate(() => {
      __ST.tab = 'bpkg';
      __ST.bpk = 'TST-01';
    });
    await q.evaluate(() => __MOD.go('bpkg')); // Forecast › PKG pages (the read opens Budget, 5.39)
    await settle(q, 500);
    ok(
      'PKG pages: one side tab; the page starts with the group chips and the PKGs as tabs that wrap, this PKG lit',
      await q.evaluate(
        () =>
          document.querySelectorAll('#side [data-gt="bpkg"]').length === 1 &&
          !!document.querySelector('#bud .bdn [data-bng="*"]') &&
          !!document.querySelector('#bud .bdn-t [data-bnp="TST-01"].on')
      )
    );
    ok(
      'PKG page: the groups Material and Subcontractor, the no-budget tag, the TOTAL row',
      await q.evaluate(
        () =>
          /Material · MNL MAT/.test(document.getElementById('bud').textContent) &&
          /no budget/.test(document.getElementById('bud').textContent) &&
          !!document.querySelector('#bud tr.bd-tot')
      )
    );
    for (const [f, v] of [
      ['pq', '10'],
      ['pu', '1000'],
    ]) {
      const inp = q.locator(`#bud input[data-bx="TST-01|M-100"][data-bf="${f}"]`);
      await inp.fill(v);
      await inp.press('Tab');
      await settle(q, 300);
    }
    const r2 = await q.evaluate(() => {
      const r = __BUD.calc().pk.get('TST-01').get('M-100');
      return { pv: r.pv, ac: r.ac, aa: r.aa, etc: r.etc, eac: r.eac, bac: r.bac, vac: r.vac, eq: r.eq, er: r.er };
    });
    eq('provision qty × UR = 10,000, AC = actual + provision', [Math.round(r2.pv), Math.round(r2.ac)], [10000, Math.round(r2.aa + 10000)]);
    eq(
      'ETC = remaining qty (100 − 40) × the UR (1,000) by default · EAC = AC + ETC · VAC = BAC − EAC',
      [Math.round(r2.eq), Math.round(r2.er), Math.round(r2.eac), Math.round(r2.vac)],
      [60, 1000, Math.round(r2.ac + 60000), Math.round(100000 - r2.ac - 60000)]
    );
    await q.$eval('#bUndo', (b) => b.click()); // the auto-save question may sit on top
    await settle(q, 300);
    eq('Undo takes the provision UR back', await q.evaluate(() => Math.round(__BUD.calc().pk.get('TST-01').get('M-100').pv)), 0);
    await q.$eval('#bRedo', (b) => b.click());
    await settle(q, 300);
    // progress per BOQ item: done 80 → EV 80% = 84,000
    await q.evaluate(() => __MOD.go('bprog')); // Budget › Progress (Budget and Forecast apart, 5.39)
    await settle(q, 400);
    {
      const inp = q.locator('#bud input[data-bd="R-TST-01-1-01"]');
      await inp.fill('80');
      await inp.press('Tab');
      await settle(q, 300);
    }
    eq(
      'Progress (one done qty per BOQ item): done 80 of 100 → EV 84,000',
      await q.evaluate(() => Math.round(__BUD.sum([...__BUD.calc().pk.get('TST-01').values()]).ev)),
      84000
    );
    eq('…the difference to CJI3 stays 0', await q.evaluate(() => R.diff), 0);
    // a filter on the PKG page: only M-100; the sum follows
    await q.evaluate(() => __MOD.go('bpkg'));
    await settle(q, 300);
    await q.locator('#bud input[data-bflt="pkg:TST-01|0"]').fill('M-100');
    await settle(q, 800);
    eq(
      'PKG page filter (cost element M-100): one line, the TOTAL follows it',
      await q.evaluate(() => [
        document.querySelectorAll('#bud tr.bd-r').length,
        /filter on/.test(document.getElementById('bud').textContent),
      ]),
      [1, true]
    );
    await q.$eval('[data-bfclr]', (b) => b.click());
    await settle(q, 300);
    // the Cost Analysis tab: the BOQ item and its 2 resources
    await q.evaluate(() => __MOD.go('bca'));
    await settle(q, 400);
    eq(
      'Cost Analysis tab: the BOQ item with its 2 resources, BAC 105,000',
      await q.evaluate(() => [
        document.querySelectorAll('#bud tr.bd-item').length,
        document.querySelectorAll('#bud .bd-ca tr.bd-r').length,
        /BAC 105,000/.test(document.getElementById('bud').textContent),
      ]),
      [1, 2, true]
    );
    await q.locator('#bud input[data-bsr]').fill('Pouring');
    await settle(q, 800);
    eq(
      'Search (Cost Analysis, All PKGs, MNL column): "Pouring" → the S-50 line, MNL SUB',
      await q.evaluate(() =>
        [...document.querySelectorAll('#bud .bd-ca tr.bd-r')].map((r) => r.cells[0].textContent + ' ' + r.cells[1].textContent)
      ),
      ['SUB S-50']
    );
    await q.locator('#bud input[data-bsr]').fill('');
    await settle(q, 600);
    // 'Outside the cost report' opens those items in Coding; the ✕ shows every item again
    {
      const off = await q.evaluate(() => Math.round(__BUD.calc().off));
      const a = await q.$('[data-outbud="go"]');
      if (a && Math.abs(off) >= 1) {
        await a.click();
        await settle(q, 600);
        eq(
          "Outside the cost report: Coding opens with the chip, To code / Coded / All not lit, no 'ties to CJI3' beside the part total",
          await q.evaluate(() => [
            !!document.querySelector('.outchip'),
            document.querySelectorAll('[data-cm].on').length,
            /ties to CJI3/.test(document.getElementById('cnt').textContent),
          ]),
          [true, 0, false]
        );
        await q.$eval('[data-outbud="x"]', (b) => b.click());
        await settle(q, 400);
        eq('…the ✕ clears the filter', await q.evaluate(() => !!document.querySelector('.outchip')), false);
      }
    }
    eq(
      'Coding pick list: the division code T91 is a budget PKG (TST-01, named); its MAT resources = M-100, its SUB resources = S-50',
      await q.evaluate(() => {
        const b = __BUD.pick();
        return [
          b.pkgOf('T91'),
          b.pkgs.some((x) => x[0] === 'T91' && /TEST WORKS|TST-01/.test(x[1])),
          b.res('TST-01', 'MAT').map((x) => x.ce),
          b.res('TST-01', 'SUB').map((x) => x.ce),
        ];
      }),
      ['TST-01', true, ['M-100'], ['S-50']]
    );
    // Excel: a Budget summary tab and a tab per PKG
    eq(
      'Excel export: Budget summary + a tab per PKG',
      await q.evaluate(() => {
        const wb = new ExcelJS.Workbook();
        __BUD.exp(wb);
        return wb.worksheets.map((w) => w.name);
      }),
      ['Budget summary', 'TST-01']
    );
    // it stays: reopen
    await q.reload();
    await q.waitForFunction(() => document.querySelector('#tabs button'));
    await q.waitForTimeout(1500);
    eq(
      'reopened: the cost report, the progress and the provision are still there',
      await q.evaluate(() => {
        const C = __BUD.calc();
        if (!C) return null;
        const t = __BUD.sum([...C.pk.get('TST-01').values()]);
        return [Math.round(t.ev), Math.round(C.pk.get('TST-01').get('M-100').pv)];
      }),
      [84000, 10000]
    );
    await c16.close();
  }

  if (RUN('7m')) {
    head('7m. Simpler screens: 4 steps, Data in, Reports menu, Mapping rules (every line by its rule)');
    const { ctx: c16, p: q } = await open(APP);
    eq(
      'the menu: the 4 steps of the month',
      await q.$$eval('#tabs button', (b) => b.map((x) => x.querySelector('.ni').textContent + ' ' + x.querySelector('.tx').textContent)),
      ['1 Data', '2 Data adjustment', '3 Coding', '4 Budget', '5 Forecast']
    );
    ok(
      'Data in: CJI3 with the months it covers and the cut line',
      await q.$eval('#din', (e) => /CJI3/.test(e.textContent) && !!e.querySelector('.bar u'))
    );
    await q.evaluate(() => document.body.classList.add('navpin'));
    await q.evaluate(() => __GO('dash'));
    await settle(q, 400);
    ok(
      'Summary: each client deduction with its GL name and number',
      await q.$$eval('#sum tr.cdg', (x) => x.length > 0 && x.every((e) => /\d{8}/.test(e.textContent)))
    );
    await navClick(q, '#bReports');
    await settle(q, 200);
    ok(
      'Reports menu: Cost, Budget and the report pages',
      await q.$eval(
        '#repm',
        (e) => !e.hidden && /COST/.test(e.textContent) && /BUDGET/.test(e.textContent) && !!e.querySelector('[data-rgo="xpm"]')
      )
    );
    await q.click('#repm [data-rgo="xpm"]');
    await settle(q, 400);
    ok(
      '…a report opens from it and the menu closes',
      (await q.evaluate(() => __SEC())) === 'xp' && (await q.$eval('#repm', (e) => e.hidden))
    );
    await navClick(q, '#bRules');
    await settle(q, 500);
    const C = await q.evaluate(() => __MR.check());
    eq('Mapping rules: every CJI3 line meets a rule of its own bucket (else it is one of your rules)', C.by['-2'] || 0, C.yours);
    eq('…no line sorted with older rules (a fresh build)', C.by['-4'] || 0, 0);
    eq('…lines with no bucket', C.by[String(C.last)] || 0, C.unclassified);
    eq(
      '…rule lines + client deductions = the CJI3 cost (subcontractor rounding lines aside)',
      Math.round((C.a + C.cd) * 100) / 100,
      Math.round(C.cost * 100) / 100,
      1
    );
    ok(
      '…opens on the GL list: one row per GL with its bucket, the indirect GLs with a cost element box',
      (await q.$$eval('#rul .mrgl tbody tr', (x) => x.length > 20)) && (await q.$$eval('#rul [data-mrgc]', (x) => x.length > 3))
    );
    ok('…opens with "only GL with lines" ticked', await q.$eval('#rul [data-mron]', (e) => e.checked));
    await q.click('#rul [data-mron]');
    await settle(q, 400);
    ok(
      '…the SAP chart of accounts: every cost and revenue GL, grouped by account group (3060 Site / office …)',
      await q.$eval(
        '#rul',
        (e) =>
          e.querySelectorAll('.mrgl tbody tr:not(.gh)').length >= 250 &&
          e.querySelectorAll('.mrgl tr.gh').length >= 10 &&
          /Site \/ office Related cost/.test(e.textContent)
      )
    );
    ok('…the bucket as its colour square', await q.$$eval('#rul .mrbk i', (x) => x.length > 50));
    await q.click('#nmod [data-mgo="rules:d"]');
    await settle(q, 300);
    ok(
      '…Document types: WA → Material, SC → Subcontractor',
      await q.$eval('#rul', (e) => /WA/.test(e.textContent) && /goods issue/.test(e.textContent))
    );
    await q.click('#nmod [data-mgo="rules:w"]');
    await settle(q, 300);
    ok('…WBS rules: one WBS per line', await q.$eval('#rul', (e) => /IN-02-1/.test(e.textContent) && /Other labour/.test(e.textContent)));
    await q.click('#nmod [data-mgo="rules:s"]');
    await settle(q, 300);
    await q.click('#rul a[data-mrt="b"]');
    await settle(q, 300);
    ok('…Special rules › every condition in order: a block per bucket', await q.$$eval('.mrb', (x) => x.length >= 12));
    const ln = await q.$('.mrb a.lk[data-mrl]');
    await ln.click();
    await settle(q, 300);
    ok(
      '…a count opens its CJI3 lines in the drawer',
      await q.$eval('#drawer', (e) => e.classList.contains('open') && /CJI3 lines/.test(e.textContent))
    );
    await q.click('#dClose');
    await q.click('#nmod [data-mgo="rules:i"]');
    await settle(q, 300);
    ok(
      '…Indirect: each head filled, its cost elements underneath',
      (await q.$eval('#rul', (e) => /Personnel and Manning/.test(e.textContent) && /SF-01/.test(e.textContent))) &&
        (await q.$$eval('#rul .mrind tr.hd', (x) => x.length >= 5))
    );
    await q.click('#nmod [data-mgo="rules:y"]');
    await settle(q, 300);
    ok('…tab 3: your rules and the settings', await q.$eval('#rul', (e) => /Your rules/.test(e.textContent) && !!e.querySelector('#rAdd')));
    await c16.close();
  }
  if (RUN('7n')) {
    head('7n. Mapping rules › GL list: indirect code off / on / moved, undo · a bucket changed is kept as your rule');
    const { ctx: c17, p: q } = await open(APP);
    await navClick(q, '#bRules');
    await settle(q, 400);
    // the GL with the most indirect lines and its cost element; the items coded by the list
    const pick = await q.evaluate(() => {
      const I = __MR.ind();
      let best = null;
      I.groups.forEach((g) => g.ce.forEach((x) => x.gls.forEach((y) => (!best || y.c > best.c) && (best = { ce: x.k, g: y.g, c: y.c }))));
      return best;
    });
    ok('a GL of the list has lines', pick && pick.c > 0, JSON.stringify(pick));
    const coded = () => q.evaluate((ce) => __BK.reduce((n, b) => n + b.items.filter((it) => it.ce === ce).length, 0), pick.ce);
    const n0 = await coded();
    await q.selectOption(`[data-mrgc="${pick.g}"]`, '');
    await settle(q, 500);
    ok(
      '"– take off –" takes the GL off its cost element (your list)',
      await q.evaluate(
        (g) =>
          !Object.values(__ST.indgl || {})
            .join(' ')
            .split(' ')
            .includes(g),
        pick.g
      )
    );
    ok('…items coded by the list follow it (fewer on ' + pick.ce + ')', (await coded()) < n0, (await coded()) + ' vs ' + n0);
    if (await q.$('#asLater')) await q.click('#asLater'); // the first change asks for a data file
    await q.click('#nmod [data-mgo="rules:i"]');
    await settle(q, 400);
    ok('…the Indirect tab lists it as not on a cost element yet', await q.$eval('#rul .mrun', (e, g) => e.textContent.includes(g), pick.g));
    await q.selectOption(`[data-mrmv="${pick.g}"]`, pick.ce);
    await settle(q, 500);
    eq('placing it back: the items get their cost element again', await coded(), n0, 0);
    eq('…the list is the built-in one again (nothing of yours kept)', await q.evaluate(() => __ST.indgl), null);
    await q.click('#nmod [data-mgo="rules:g"]');
    await settle(q, 400);
    await q.selectOption(`[data-mrgc="${pick.g}"]`, 'SP-01');
    await settle(q, 500);
    ok(
      'the Indirect code box moves a GL to another cost element',
      await q.evaluate(
        (g) =>
          String((__ST.indgl || {})['SP-01'])
            .split(' ')
            .includes(g),
        pick.g
      )
    );
    ok(
      '…and the items follow',
      (await q.evaluate(() => __BK.reduce((n, b) => n + b.items.filter((it) => it.ce === 'SP-01').length, 0))) > 0
    );
    ok(
      '…in the Changes log',
      await q.evaluate((g) => __ST.log.some((x) => String(x[1] || x.label || JSON.stringify(x)).includes(g)), pick.g)
    );
    await q.keyboard.press('Control+z');
    await settle(q, 500);
    eq('Ctrl+Z undoes it: list and items', [await q.evaluate(() => __ST.indgl), await coded()], [null, n0]);
    // a bucket changed in the GL list: kept as your rule (GL number → bucket); its lines wait for the next build
    await q.click('#nmod [data-mgo="rules:g"]');
    await settle(q, 400);
    await q.selectOption(`[data-mrgb="${pick.g}"]`, 'Other direct cost');
    await settle(q, 500);
    ok(
      'Bucket box: kept as your rule GL → bucket',
      await q.evaluate((g) => __ST.rules.some((r) => r.ce === g && r.bucket === 'Other direct cost' && !r.cen && !r.type && !r.wbs), pick.g)
    );
    ok(
      '…its lines wait for the next build (rebuild bar)',
      await q.$eval('#rul', (e) => /wait for your changes|waits for your changes/.test(e.textContent))
    );
    const base = await q.evaluate((g) => document.querySelector(`[data-mrgb="${g}"]`).title, pick.g);
    const back = (base.match(/built-in: (.*)$/) || [])[1];
    await q.selectOption(`[data-mrgb="${pick.g}"]`, back);
    await settle(q, 500);
    ok('…back to the built-in bucket: your rule is gone', await q.evaluate((g) => !__ST.rules.some((r) => r.ce === g), pick.g), back);
    await q.click('#nmod [data-mgo="rules:d"]');
    await settle(q, 400);
    const dt = await q.$eval('#rul [data-mrdb]', (e) => e.dataset.mrdb);
    await q.selectOption(`[data-mrdb="${dt}"]`, 'G&A');
    await settle(q, 500);
    ok(
      'Document types: a bucket box is kept as your rule (document type → bucket), the lines wait',
      (await q.evaluate((t) => __ST.rules.some((r) => r.type === t && r.bucket === 'G&A' && !r.ce), dt)) &&
        (await q.$eval('#rul', (e) => /for your changes/.test(e.textContent))),
      dt
    );
    await q.selectOption(`[data-mrdb="${dt}"]`, '');
    await settle(q, 500);
    ok('…the first choice brings back the built-in rule', await q.evaluate((t) => !__ST.rules.some((r) => r.type === t), dt));
    await q.click('#nmod [data-mgo="rules:w"]');
    await settle(q, 400);
    const wb = await q.$eval('#rul select[data-mrwb][data-f="bucket"]', (e) => e.dataset.mrwb);
    await q.selectOption(`select[data-mrwb="${wb}"][data-f="bucket"]`, 'Labor');
    await settle(q, 500);
    ok(
      'WBS rules: the built-in WBS row is editable – Salaries · Wages · Bonus on it → Labor, kept as your rules',
      await q.evaluate(
        (w) => ['Salaries', 'Wages', 'Bonus'].every((c) => __ST.rules.some((r) => r.wbs === w && r.cen === c && r.bucket === 'Labor')),
        wb
      ),
      wb
    );
    await q.click(`[data-mrwbx="${wb}"]`);
    await settle(q, 500);
    ok('…↺ brings back the built-in', await q.evaluate((w) => !__ST.rules.some((r) => r.wbs === w), wb));
    await c17.close();
  }
  if (RUN('7q')) {
    head('7q. Coding safety: what is still empty, typing replaces a code, one side panel at a time');
    const { ctx: c19, p: q } = await open(APP);
    await q.evaluate(() => document.getElementById('bJob').click());
    await settle(q, 400);
    await q.keyboard.press('Escape');
    await settle(q, 300);
    ok('Esc closes the Monthly job panel', await q.evaluate(() => document.getElementById('mjob').hidden));
    await navClick(q, '#tabs button[data-s="cod"]');
    await settle(q, 1000);
    ok(
      '2 Code: a line says what is still empty in the bucket, with a jump to that column',
      await q.$eval('#codmiss', (e) => !e.hidden && /still/.test(e.textContent) && !!e.querySelector('[data-cmgo]'))
    );
    await q.evaluate(() => document.getElementById('bJob').click());
    await settle(q, 300);
    await q.click('#tb a.lk.open');
    await settle(q, 600);
    ok(
      'opening an item closes the Monthly job panel (one side panel at a time)',
      await q.evaluate(() => document.getElementById('mjob').hidden && document.getElementById('drawer').classList.contains('open'))
    );
    await q.evaluate(() => document.getElementById('dClose').click());
    await settle(q, 300);
    const box = await q.$('#tb input[data-f="pkg"]'),
      bb = await box.boundingBox();
    await q.fill('#tb input[data-f="pkg"]', 'ZZ1');
    await q.keyboard.press('Enter');
    await settle(q, 600);
    if (await q.$('#asLater')) await q.click('#asLater'); // the first change asks for a data file
    await settle(q, 300);
    const b2 = (await (await q.$('#tb input[data-f="pkg"]')).boundingBox()) || bb;
    await q.mouse.click(b2.x + 12, b2.y + b2.height / 2);
    await settle(q, 200);
    ok(
      'clicking a filled code box selects the whole code',
      await q.evaluate(() => {
        const e = document.activeElement;
        return !!e && e.value !== undefined && e.value.length > 0 && e.selectionStart === 0 && e.selectionEnd === e.value.length;
      })
    );
    await q.keyboard.type('S03');
    await q.keyboard.press('Enter');
    await settle(q, 600);
    eq('…typing replaces it (no mixed code)', await q.evaluate(() => __ST.log.slice(-1)[0].label), 'PKG = S03');
    // SAP transaction lines: the first click on a cost element box near the edge scrolls the table sideways – the box must keep the focus
    await q.click('[data-cv="lines"]');
    await settle(q, 900);
    const lk = await q.evaluate(() => {
      const tr = [...document.querySelectorAll('#tb tr.it')].find((r) => {
        const i = r.querySelector('input[data-f="ce"]');
        return i && !i.value;
      });
      return tr ? tr.dataset.k : null;
    });
    await q.click(`#tb tr[data-k="${lk}"] input[data-f="ce"]`);
    await settle(q, 300);
    await q.keyboard.type('TSTCE');
    await q.keyboard.press('Enter');
    await settle(q, 600);
    ok(
      'SAP lines: a cost element typed after the first click and Enter is saved',
      await q.evaluate(() => /Cost element = TSTCE/.test((__ST.log.slice(-1)[0] || {}).label || '')),
      lk
    );
    // the Summary chart: a month opens its SAP CJI3 lines, filtered to that month
    await q.evaluate(() => __GO('dash'));
    await settle(q, 500);
    await q.evaluate(() =>
      [...document.querySelectorAll('#sum [data-gom]')].pop().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    );
    await settle(q, 900);
    ok(
      'Summary chart: a month opens Reports › Month on that month',
      await q.evaluate(() => __ST.tab === 'mon' && __ST.monM === R.rep && document.querySelectorAll('#mon .moncard').length === 5)
    );
    // Orders not settled: one month for one bucket
    if (await q.evaluate(() => __SECS().includes('adj'))) {
      await q.evaluate(() => {
        __ST.tab = 'uns';
        __ST.unsView = 'o';
      });
      await q.evaluate(() => __GO('adj'));
      await settle(q, 400);
      if (await q.$('#side [data-gt="uns"][data-uv="o"]')) {
        await q.$eval('#side [data-gt="uns"][data-uv="o"]', (x) => x.click());
        await settle(q, 500);
        ok(
          "Orders not settled opens as the owner's picture: every month open, each bucket folded under +",
          await q.evaluate(() => {
            const m = [...document.querySelectorAll('tr.grp.mid .tg')].map((x) => x.textContent),
              f = [...document.querySelectorAll('tr.grp:not(.sub):not(.mid) .tg')].map((x) => x.textContent);
            return (
              m.length > 0 &&
              m.every((x) => x === '+') &&
              f.length > 0 &&
              f.every((x) => x === '−') &&
              !document.querySelector('tr.grp.sub')
            );
          })
        );
        await q.fill('#q', await q.evaluate(() => String(R.D.rows[0].n.desc || R.D.rows[0].o.label).slice(0, 12)));
        await settle(q, 500);
        const srOpen = await q.evaluate(
          () =>
            document.querySelectorAll('#tb tr:not(.grp)').length > 1 &&
            [...document.querySelectorAll('tr.grp.mid .tg')].every((x) => x.textContent !== '+')
        );
        await q.fill('#q', '');
        await settle(q, 400);
        ok(
          '…a search opens the folded rows: the lines it finds show; clearing it folds them back',
          srOpen && (await q.evaluate(() => [...document.querySelectorAll('tr.grp.mid .tg')].every((x) => x.textContent === '+')))
        );
        await q.evaluate(() => document.getElementById('bOpen').click()); // 5.421: the page opens with the buckets folded
        await settle(q, 300);
        await q.evaluate(() => document.getElementById('uNone').click());
        await settle(q, 400);
        // the pivot (v5.28: month › order › line): tick one order of the first month – only its lines are added
        const T1 = await q.evaluate(() => {
          const b = [...document.querySelectorAll('button[data-utk]')].find((x) => x.dataset.utk.split('|').length === 3);
          if (!b) return null;
          const k = b.dataset.utk;
          b.click();
          return k;
        });
        if (T1) {
          await settle(q, 500);
          ok(
            'Orders not settled: ticking one order of a month adds only its lines (the month shows a part or full tick)',
            await q.evaluate((k) => {
              const n = R.unsT.nodes.get(k),
                m = R.unsT.nodes.get(k.split('|')[0]);
              const want = n.idx.reduce((s, i) => s + R.amt[i], 0);
              return Math.abs(R.unsInK.o - want) < 0.01 && n.st === 'y' && (m.idx.length > n.idx.length ? m.st === 'p' : m.st === 'y');
            }, T1),
            await q.evaluate(() => JSON.stringify(__ST.uns) + ' · added ' + R.unsInK.o)
          );
          // one line of that order off again: the order becomes a part tick and the picks name the other lines
          const T2 = await q.evaluate((k) => {
            const n = R.unsT.nodes.get(k);
            return n.kids.length > 1 ? n.kids[0].key : null;
          }, T1);
          if (T2) {
            await q.evaluate((k) => {
              const b = document.querySelector('button[data-utk="' + CSS.escape(k) + '"]');
              if (b) b.click();
              else __UNS.tick(k); // the order is folded: the tick works the same
            }, T2);
            await settle(q, 500);
            ok(
              '…one line of it unticked: the order shows a part tick and the cost drops by that line',
              await q.evaluate(
                ([k1, k2]) => {
                  const n = R.unsT.nodes.get(k1),
                    o = R.unsT.nodes.get(k2);
                  const want = n.idx.reduce((s, i) => s + R.amt[i], 0) - o.idx.reduce((s, i) => s + R.amt[i], 0);
                  return n.st === 'p' && o.st === 'n' && Math.abs(R.unsInK.o - want) < 0.01 && !__ST.uns.pick.includes(k1);
                },
                [T1, T2]
              )
            );
          }
          // Add all to the cut month: every month up to it, the cut month included (owner, 26 Dec 2026)
          await q.evaluate(() => document.getElementById('uCut').click());
          await settle(q, 500);
          ok(
            'Orders not settled: "Add all to" adds every month up to the cut month, the cut month included',
            await q.evaluate(() => {
              let want = 0;
              for (let i = 0; i < __D.N; i++)
                if (__D.L.uns[i] && __BK[__D.L.b[i]].id !== 'Subcontractor' && __D.L.m[i] > 0 && __D.L.m[i] <= R.rep) want += R.amt[i];
              return Math.abs(R.unsInK.o - want) < 0.01;
            })
          );
          ok('…the difference to CJI3 stays 0', await q.evaluate(() => Math.abs(R.diff) < 0.005));
          // Pending subcontractor invoices: "Add approved" leaves the not-approved certificates out
          await q.evaluate(() => {
            const x = document.querySelector('#side [data-gt="uns"][data-uv="c"]');
            if (x) x.click();
          });
          await settle(q, 400);
          await q.evaluate(() => document.getElementById('bOpen') && document.getElementById('bOpen').click()); // 5.421: types of works folded at first
          await settle(q, 300);
          if (await q.evaluate(() => __ST.unsView === 'c' && R.unsMk.c.size > 0 && !!document.getElementById('uCut'))) {
            await q.evaluate(() => document.getElementById('uCut').click());
            await settle(q, 500);
            ok(
              'Pending subcontractor invoices: "Add approved" adds the approved certificates up to the cut date, never the not-approved ones',
              await q.evaluate(() => {
                let want = 0;
                for (let i = 0; i < __D.N; i++)
                  if (
                    __D.L.uns[i] &&
                    __BK[__D.L.b[i]].id === 'Subcontractor' &&
                    __D.L.m[i] > 0 &&
                    __D.L.m[i] <= R.rep &&
                    __D.S[__D.L.src[i]] !== 'Not approved'
                  )
                    want += R.amt[i];
                return Math.abs(R.unsInK.c - want) < 0.01;
              })
            );
            await q.evaluate(() => document.getElementById('uNone').click());
            await settle(q, 300);
            // a filter on a column (Status), then a tick on a month: only the lines you see are added (5.28)
            const FK = await q.evaluate(() => {
              const m = R.unsT.roots.find((n) => n.cat.st && n.cat.st.size > 1);
              if (!m) return null;
              __UNS.filter('st', [[...m.cat.st][0]]);
              return [m.key, [...m.cat.st][0]];
            });
            if (FK) {
              await settle(q, 400);
              await q.evaluate((k) => document.querySelector('button[data-utk="' + CSS.escape(k) + '"]').click(), FK[0]);
              await settle(q, 500);
              ok(
                'Pending subcontractor invoices: with a Status filter on, a tick on the month adds only the lines you see',
                await q.evaluate(([k, st]) => {
                  const want = R.unsT.nodes
                    .get(k)
                    .idx.filter((i) => {
                      const s = __D.S[__D.L.src[i]];
                      return (s === 'Approved, not in CJI3' ? 'Approved' : s || '') === st;
                    })
                    .reduce((s, i) => s + R.amt[i], 0);
                  return want > 0 && Math.abs(R.unsInK.c - want) < 0.01 && Math.abs(R.diff) < 0.005;
                }, FK),
                await q.evaluate(() => R.unsInK.c)
              );
              await q.evaluate(() => __UNS.filter('st', null));
              await q.evaluate(() => document.getElementById('uNone').click());
              await settle(q, 300);
            }
            // a search works like a filter: a tick on the month adds only what the search shows, and the totals follow (5.28)
            const SK = await q.evaluate(() => {
              const m = R.unsT.roots.find((n) => n.kids.length > 1);
              return m ? [m.key, m.kids[0].label, m.tot] : null;
            });
            if (SK) {
              await q.fill('#q', SK[1]);
              await settle(q, 700);
              await q.evaluate((k) => document.querySelector('button[data-utk="' + CSS.escape(k) + '"]').click(), SK[0]);
              await settle(q, 500);
              ok(
                '…a search then a tick on the month adds only the lines the search shows; the totals follow the search',
                await q.evaluate(([k, , tot]) => {
                  const v = R.unsT.nodes.get(k).vis;
                  return !!v && v.tot < tot && Math.abs(R.unsInK.c - v.tot) < 0.01 && Math.abs(R.diff) < 0.005;
                }, SK),
                await q.evaluate(
                  (k) => JSON.stringify([R.unsInK.c, (R.unsT.nodes.get(k).vis || {}).tot, R.diff, __ST.tab, R.unsT.nodes.get(k).tot]),
                  SK[0]
                )
              );
              await q.fill('#q', '');
              await settle(q, 500);
              await q.evaluate(() => document.getElementById('uNone').click());
              await settle(q, 300);
            }
            // a flat list like Coding (5.29): one row per service, every column filled; a tick on the invoice row adds that invoice
            {
              const F = await q.evaluate(() => {
                const need = ['m', 'inv', 'st', 's', 'g', 'svc', 'tot'],
                  rows = R.rows.filter((r) => r.n && r.n.leaf);
                return {
                  n: rows.length,
                  full: rows.every((r) => need.every((k) => String(R.D.cols.find((c) => c.k === k).v(r)) !== '')),
                  inv: (document.querySelector('#tb tr.grp.sub button[data-utk]') || {}).dataset,
                };
              });
              ok(
                'Pending subcontractor invoices: one row per service, Month · Invoice · Status · Subcontractor · Type of works · Service · Amount on every row',
                F.n > 0 && F.full,
                JSON.stringify(F)
              );
              if (F.inv) {
                const k = F.inv.utk;
                await q.evaluate((k) => document.querySelector('#tb tr.grp button[data-utk="' + CSS.escape(k) + '"]').click(), k);
                await settle(q, 500);
                ok(
                  '…a tick on the invoice row adds that invoice, all its services',
                  await q.evaluate((k) => {
                    const n = R.unsT.nodes.get(k);
                    return n.lv === 2 && n.st === 'y' && Math.abs(R.unsInK.c - n.tot) < 0.01 && Math.abs(R.diff) < 0.005;
                  }, k),
                  await q.evaluate(() => R.unsInK.c)
                );
                await q.evaluate(() => document.getElementById('uNone').click());
                await settle(q, 300);
              }
            }
            // month › type of works › invoice (owner, 5.31): an invoice with services in two types of works sits under each, with that
            // type's services; the type of works row's tick adds that type of that month; every tick in one line in the Add column
            {
              const W = await q.evaluate(() => {
                const want = new Set();
                for (let i = 0; i < __D.N; i++)
                  if (__D.L.uns[i] && __BK[__D.L.b[i]].id === 'Subcontractor')
                    want.add(
                      [
                        __D.L.m[i],
                        __BK[__D.L.b[i]].items[__D.L.it[i]].vals[0] || '(no type of works)',
                        __D.S[__D.L.sup[i]],
                        __D.S[__D.L.cert[i]],
                      ].join('|')
                    );
                const inv = [...R.unsT.nodes.values()].filter((n) => n.lv === 2),
                  by = new Map();
                inv.forEach((n) => (by.get(n.ik) || by.set(n.ik, []).get(n.ik)).push(n));
                const two = [...by.values()].find((a) => a.length > 1);
                return {
                  want: want.size,
                  got: inv.length,
                  under: inv.every((n) => R.unsT.nodes.get(n.tk).lv === 1 && R.unsT.nodes.get(n.tk).kids.includes(n)),
                  one: inv.every((n) => n.kids.every((x) => x.g === n.g)),
                  two: two ? two.map((n) => n.key) : null,
                };
              });
              ok(
                'Pending subcontractor invoices: month › type of works › invoice – one invoice row per type of works, only that type’s services under it',
                W.want === W.got && W.under && W.one,
                JSON.stringify(W)
              );
              if (W.two) {
                await q.evaluate((k) => __UNS.tick(k), W.two[0]);
                await settle(q, 400);
                ok(
                  '…an invoice in two types of works: its tick under one type adds only the services of that type',
                  await q.evaluate(([a, b]) => {
                    const x = R.unsT.nodes.get(a),
                      y = R.unsT.nodes.get(b);
                    return x.st === 'y' && y.st === 'n' && Math.abs(R.unsInK.c - x.tot) < 0.01 && Math.abs(R.diff) < 0.005;
                  }, W.two)
                );
                await q.evaluate(() => document.getElementById('uNone').click());
                await settle(q, 300);
              }
              // the type of works row: its tick adds that type of works of that month, nothing else
              const TK = await q.evaluate(() => {
                const m = R.unsT.roots.find((x) => x.kids.length > 1); // a month with two types of works or more
                if (!m) return null;
                const k = m.kids[0].key,
                  b = document.querySelector('#tb tr.grp.mid button[data-utk="' + CSS.escape(k) + '"]');
                if (b) b.click();
                else __UNS.tick(k); // folded or off screen: the tick works the same
                return k;
              });
              await settle(q, 400);
              ok(
                '…a type of works row under the month; its tick adds that type of works of that month only',
                !!TK &&
                  (await q.evaluate((k) => {
                    const n = R.unsT.nodes.get(k);
                    return (
                      n.lv === 1 &&
                      n.st === 'y' &&
                      Math.abs(R.unsInK.c - n.tot) < 0.01 &&
                      JSON.stringify(__ST.unsc.pick) === JSON.stringify([k])
                    );
                  }, TK)),
                TK
              );
              await q.evaluate(() => document.getElementById('uNone').click());
              await settle(q, 300);
              ok(
                '…every tick – month, type of works, invoice, service – in one straight line in the Add column',
                await q.evaluate(() => {
                  const x = [...document.querySelectorAll('#tb button.utk')].map((b) => Math.round(b.getBoundingClientRect().left));
                  return x.length > 4 && Math.max(...x) - Math.min(...x) <= 1;
                }),
                await q.evaluate(() =>
                  JSON.stringify([
                    ...new Set([...document.querySelectorAll('#tb button.utk')].map((b) => Math.round(b.getBoundingClientRect().left))),
                  ])
                )
              );
            }
            // ⇩ Export (5.30): the rows you see, every column and the Added amount, month › invoice › service
            const unsXl = async (file) => {
              const [d] = await Promise.all([q.waitForEvent('download', { timeout: 120000 }), q.click('#bXpX')]);
              const f = path.join(OUT, file);
              await d.saveAs(f);
              const X = require('xlsx'),
                wb = X.readFile(f),
                a = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }),
                want = await q.evaluate(() => {
                  const rs = R.rows.filter((r) => r.n && r.n.leaf);
                  return {
                    cols: R.D.cols.map((c) => c.l),
                    n:
                      rs.length +
                      new Set(rs.map((r) => r.g)).size +
                      new Set(rs.map((r) => r.t.key)).size +
                      new Set(rs.map((r) => r.m.key)).size,
                    tot: rs.reduce((s, r) => s + r.n.tot, 0),
                    add: rs.reduce((s, r) => s + r.n.on, 0),
                    m: rs.length ? rs[0].m.label : '',
                  };
                });
              const H = a[4] || [],
                T = a.find((r) => r[0] === 'TOTAL') || [],
                body = a.slice(5, a.indexOf(T)),
                at = (l) => H.indexOf(l);
              // month / invoice rows and TOTAL are SUBTOTAL(9,…): worked out as Excel does (other subtotals skipped) they give their value
              const ws = wb.Sheets[wb.SheetNames[0]],
                fs2 = Object.keys(ws).filter((k) => ws[k] && ws[k].f);
              const subOk =
                fs2.length > 0 &&
                fs2.every((k) => {
                  const m = /^SUBTOTAL\(9,([A-Z]+)(\d+):[A-Z]+(\d+)\)$/.exec(ws[k].f);
                  if (!m) return false;
                  let t = 0;
                  for (let r = +m[2]; r <= +m[3]; r++) {
                    const c = ws[m[1] + r];
                    if (c && !c.f) t += Number(c.v) || 0;
                  }
                  return Math.abs(t - (Number(ws[k].v) || 0)) < 0.02;
                });
              return {
                sub: subOk && body.length > 0 && !!ws[X.utils.encode_cell({ r: 5, c: at('Amount') })].f,
                hint: a[1] && /no filter – every line/.test(a[1][0]),
                name: d.suggestedFilename(),
                sheet: wb.SheetNames[0],
                cols: JSON.stringify(H) === JSON.stringify(want.cols),
                rows: body.length === want.n,
                tot: Math.abs(T[at('Amount')] - want.tot) < 0.02,
                add: Math.abs((T[at('Added')] || 0) - want.add) < 0.02,
                month: body.length > 0 && body[0][at('Month')] === want.m && ['Yes', 'Part', 'No'].includes(body[0][0]),
                want: [want.n, want.tot, want.add, body.length, T[at('Amount')], T[at('Added')]],
              };
            };
            await q.evaluate(() => document.getElementById('uCut').click());
            await settle(q, 500);
            {
              const E = await unsXl('pending_invoices.xlsx');
              ok(
                'Pending subcontractor invoices › ⇩ Export: every column, a month row › an invoice row › its services, the Amount and the Added amount tie to the screen; month / invoice rows and TOTAL are SUBTOTALs (follow an Excel filter)',
                /^Pending_subcontractor_invoices_/.test(E.name) &&
                  E.sheet === 'Pending subcontractor invoices' &&
                  E.cols &&
                  E.rows &&
                  E.tot &&
                  E.add &&
                  E.month &&
                  E.sub &&
                  E.hint,
                JSON.stringify(E)
              );
            }
            await q.evaluate(() => document.getElementById('uNone').click());
            await settle(q, 300);
            await q.evaluate(() => document.querySelector('#side [data-gt="uns"][data-uv="o"]').click());
            await settle(q, 500);
            ok(
              'Orders not settled: every line says what was charged (the ZINTC1 detail), not only the cost element',
              await q.evaluate(() => {
                const rows = R.rows.filter((r) => r.n && r.n.leaf);
                return (
                  rows.length > 0 &&
                  rows.every((r) => r.n.chg) &&
                  R.D.cols.some((c) => c.k === 'who') &&
                  R.D.cols.some((c) => c.k === 'place')
                );
              })
            );
            ok(
              'Orders not settled: month › bucket › order – each order under the bucket of its month, the bucket row adds up its orders',
              await q.evaluate(() =>
                [...R.unsT.nodes.values()]
                  .filter((n) => n.lv === 2)
                  .every((n) => {
                    const t = R.unsT.nodes.get(n.tk);
                    return (
                      t.lv === 1 && t.b === n.b && t.kids.includes(n) && Math.abs(t.kids.reduce((s, x) => s + x.tot, 0) - t.tot) < 0.01
                    );
                  })
              )
            );
            {
              const E = await unsXl('orders_not_settled.xlsx');
              ok(
                'Orders not settled › ⇩ Export: Charge · Equipment / partner · Place on every line, the Amount ties to the screen',
                /^Orders_not_settled_/.test(E.name) &&
                  E.sheet === 'Orders not settled' &&
                  E.cols &&
                  E.rows &&
                  E.tot &&
                  E.add &&
                  E.month &&
                  E.sub,
                JSON.stringify(E)
              );
            }
          }
          await q.evaluate(() => document.getElementById('uNone').click());
          await settle(q, 300);
        }
      }
    }
    await c19.close();
  }
  if (RUN('7r')) {
    head('7r. Reports › Month: the accrual, the codes by origin, the effort, page 2 = the lines of that month and part');
    const { ctx: c20, p: q } = await open(APP);
    await navClick(q, '#nrep [data-ngo="mon"]');
    await settle(q, 700);
    const M = await q.evaluate(() => {
      const m = __ST.monM,
        D = __MON.data(m);
      return {
        m,
        acc: D.acc,
        tot: R.tot[m],
        parts: Object.values(D.P).reduce((s, v) => s + v.a, 0),
        todo: D.P.new.a + D.P.back.a,
        cards: document.querySelectorAll('#mon .moncard').length,
      };
    });
    ok('Month opens on the cut month with the 5 parts', M.cards === 5 && M.m === (await q.evaluate(() => R.rep)), JSON.stringify(M));
    eq('…the accrual is the month in the register', Math.round(M.acc), Math.round(M.tot), 1);
    eq('…the 5 parts add up to the accrual', Math.round(M.parts), Math.round(M.acc), 1);
    await q.click('#mon [data-mongo="todo"]');
    await settle(q, 900);
    const P2 = await q.evaluate((m) => {
      const rs = R.rows.filter((r) => r.i !== undefined);
      return {
        tab: __ST.tab,
        one: rs.every((r) => R.per[r.i] === m),
        sum: rs.reduce((s, r) => s + R.amt[r.i], 0),
        bar: !document.getElementById('monf').hidden,
        mod: __MOD.now(),
        peek: __PEEK.stack.length === 1 && /Month/.test(__PEEK.stack[0].title),
        largest: rs.length < 2 || Math.abs(R.amt[rs[0].i]) >= Math.abs(R.amt[rs[rs.length - 1].i]),
      };
    }, M.m);
    ok(
      'Start with the largest › Coding › SAP lines of that month only, largest first, with the Month bar – as a pop-up over Month (5.27)',
      P2.tab === 'lines' && P2.one && P2.bar && P2.largest && P2.mod === 'cod' && P2.peek,
      JSON.stringify(P2)
    );
    eq('…its lines add up to what is still to code', Math.round(P2.sum), Math.round(M.todo), 1);
    await q.click('[data-monback]');
    await settle(q, 500);
    ok(
      '‹ month goes back to Actual › Month (and closes the pop-up)',
      await q.evaluate(
        () => __ST.tab === 'mon' && __MOD.now() === 'act' && document.getElementById('monf').hidden && __PEEK.stack.length === 0
      )
    );
    await c20.close();
  }
  if (RUN('7s')) {
    head('7s. Mapping rules › WBS rules: codes per WBS beside the bucket (live, over the item codes), Lines opens 2 Code › SAP lines');
    const { ctx: c21, p: q } = await open(APP);
    await navClick(q, '#bRules');
    await settle(q, 300);
    await q.click('#nmod [data-mgo="rules:w"]');
    await settle(q, 400);
    // a WBS with lines in more than one item, one bucket: make a WBS rule on it (its bucket as today, so nothing moves at the next build)
    const W = await q.evaluate(() => {
      const { L, S, N } = __D,
        by = new Map();
      for (let i = 0; i < N; i++) {
        if (!R.inc[i]) continue;
        const w = S[L.wbs[i]];
        if (!w || /IN-02-1$/.test(w)) continue;
        const e = by.get(w) || by.set(w, { n: 0, it: new Set(), b: new Set() }).get(w);
        e.n++;
        e.it.add(L.b[i] + ':' + L.it[i]);
        e.b.add(L.b[i]);
      }
      const c = [...by].filter(([, e]) => e.it.size > 1 && e.b.size === 1 && e.n < 400).sort((a, b) => b[1].n - a[1].n)[0];
      return c ? { w: c[0], b: __BK[[...c[1].b][0]].id, tot: R.amt.reduce((s, v) => s + v, 0) } : null;
    });
    ok('…a WBS to try it on', !!W, JSON.stringify(W));
    if (W) {
      await q.click('#rul [data-mra="wadd"]');
      await settle(q, 300);
      const wi = (await q.$$('#rul input[data-mrwr][data-f="wbs"]')).pop();
      await wi.fill(W.w);
      await wi.press('Tab');
      await settle(q, 400);
      const bs = (await q.$$('#rul select[data-mrwr][data-f="bucket"]')).pop();
      await bs.selectOption(W.b);
      await settle(q, 400);
      const k = W.w + '|',
        box = await q.$(`#rul input[data-mrwc="${k}"][data-f="pkg"]`);
      ok(
        'the WBS row has code boxes PKG · MNL · Cost el. beside the bucket',
        !!box && !!(await q.$(`#rul input[data-mrwc="${k}"][data-f="ce"]`))
      );
      // one line typed over by hand first: it must keep its own code
      const h = await q.evaluate((w) => {
        const { L, S, N } = __D;
        for (let i = 0; i < N; i++) if (R.inc[i] && S[L.wbs[i]].startsWith(w)) return i;
        return -1;
      }, W.w);
      await q.evaluate((i) => __WB.change([{ t: 'line', i, f: 'pkg', v: 'HX-77' }], 'test: one line by hand'), h);
      await settle(q, 300);
      const box2 = await q.$(`#rul input[data-mrwc="${k}"][data-f="pkg"]`);
      await box2.fill('tw-01');
      await box2.press('Tab');
      await settle(q, 500);
      const A = await q.evaluate(
        ([w, h]) => {
          const { L, S, N } = __D;
          let n = 0,
            tw = 0,
            wb = 0;
          for (let i = 0; i < N; i++) {
            if (!S[L.wbs[i]].startsWith(w)) continue;
            n++;
            if (R.wbc[i]) wb++;
            const o = __WB.lnO(i);
            if (o && o.pkg === 'TW-01') tw++;
          }
          return { n, tw, wb, hand: __WB.lnO(h).pkg, diff: R.diff, tot: R.amt.reduce((s, v) => s + v, 0) };
        },
        [W.w, h]
      );
      eq('…PKG typed on the WBS row: every line of that WBS takes it (in capitals), but the line typed by hand', A.tw, A.n - 1);
      eq('…the line you typed over keeps your code', A.hand, 'HX-77');
      ok('…the lines are marked as coded by their WBS', A.wb === A.n, JSON.stringify(A));
      eq('…difference to CJI3 stays 0', A.diff, 0, 0.01);
      eq('…the cost does not change', A.tot, W.tot, 0.01);
      // Lines → 2 Code › SAP transaction lines, only that WBS, the rule codes in blue
      {
        const later = await q.$('#asLater');
        if (later && (await later.isVisible())) await later.click(); // the auto-save question after the first code
      }
      await q.click(`#rul [data-mrwl="${k}"]`);
      await settle(q, 700);
      const P2 = await q.evaluate(() => ({
        tab: __ST.tab,
        rows: R.rows.length,
        bar: document.getElementById('monf').hidden ? '' : document.getElementById('monf').textContent,
        blue: document.querySelectorAll('#tb td.c input.wbc').length,
      }));
      ok(
        'Lines opens 2 Code › SAP transaction lines with only the lines of that WBS, the rule codes in blue',
        P2.tab === 'lines' && P2.rows === A.n && /WBS rules/.test(P2.bar) && P2.blue > 0,
        JSON.stringify(P2)
      );
      await q.click('#monf [data-monback]');
      await settle(q, 400);
      ok(
        '…‹ Mapping rules goes back to the WBS rules',
        await q.evaluate(() => __ST.tab === 'rules' && !!document.querySelector('#rul input[data-mrwc]'))
      );
      await q.evaluate(() => __WB.undo());
      await settle(q, 300);
      ok('Undo takes the WBS code away', await q.evaluate(() => R.wbc.every((v) => !v)));
    }
    await c21.close();
  }
  if (RUN('7t')) {
    head('7t. Reports › Resources: the ZSDPS budget (materials · services · OVM) against the actuals, mapping, Update reads it');
    const ExcelJS = require('exceljs'),
      wb = new ExcelJS.Workbook(),
      ws = wb.addWorksheet('Data');
    // a small ZSDPS made up for the test (the same columns as the SAP download): 2 BOQ lines, steel + a service + OVM
    ws.addRow([
      'Current internal project number',
      'Sales Document',
      'Sales Document Item',
      'Serial',
      'Package number',
      'Line',
      'Line Number',
      'Deletion Indicator',
      'Activity number',
      'Quantity',
      'Base Unit of Measure',
      'Gross Price',
      'Short Text',
      'Gross Price',
      'Cost Estimate Number',
      'Item Number',
      'Item Category',
      'Plant',
      'Material',
      'Activity number',
      'Description',
      'Material Group',
      'Quantity',
      'Base Unit of Measure',
      'Price/Controlling Area Currency',
      'Price Unit/Controlling Area Currency',
      'Price Quantity Unit',
      'Value in Controlling Area Curr.',
      'Transaction Currency',
      'Cost Element',
      'ACT.QTY',
      'ACT.PRICE',
      'Qty Variance',
      'Price Variance',
    ]);
    const L1 = ['P-TEST', '901', '0', '1', '1', '1', '100', '', 'S03', 10, 'EA', 500000, 'RC columns', 50000, 'CE1'],
      L2 = ['P-TEST', '901', '0', '2', '1', '2', '200', '', 'S04', 100, 'EA', 30000, 'Block walls', 300, 'CE2'],
      res = (L, n, cat, mat, act, d, g, q, u, p) => [
        ...L,
        String(n),
        cat,
        'P1',
        mat,
        act,
        d,
        g,
        q,
        u,
        p,
        1,
        u,
        q * p,
        'EGP',
        cat === 'M' ? '30201300' : '30501100',
        999,
        999,
        0,
        0,
      ];
    ws.addRow(res(L1, 1, 'M', 'M030201', '', 'Steel Bars', 'M030201', 10, 'TO', 30000));
    ws.addRow(res(L1, 2, 'N', '', 'S030201', 'Workmanship columns', '', 50, 'M3', 2000));
    ws.addRow(res(L1, 3, 'N', '', 'OVM', 'Overhead', '', 1, '******', 100000));
    ws.addRow(res(L2, 1, 'M', 'M0402', '', 'Blocks', 'M0402', 1000, 'EA', 10));
    ws.addRow(res(L2, 2, 'N', '', 'OVM', 'Overhead', '', 1, '******', 20000));
    const zf = path.join(OUT, 'zsdps_test.xlsx');
    await wb.xlsx.writeFile(zf);
    eq('a ZSDPS is recognised as ZSDPS (not MB52, though it has Material and Material Group)', require('../src/sniff').sniff(zf), 'zsdps');
    const { ctx: c22, p: q } = await open(APP);
    await q.evaluate(() => (__ST.tab = 'res'));
    await navClick(q, '#bReports');
    await settle(q, 200);
    await q.click('#repm [data-rgo="res"]');
    await settle(q, 400);
    ok(
      'Reports › Resources: empty until a ZSDPS is read',
      await q.evaluate(() => /Read the ZSDPS/.test(document.getElementById('res').textContent))
    );
    const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#res [data-res="read"]')]);
    await fc.setFiles(zf);
    await q.waitForFunction(() => document.querySelector('#res .rest'), null, { timeout: 30000 });
    const T = await q.evaluate(() => {
      const C = __RES.data(),
        st = C.B.get('M|M030201'),
        mi = __BK.findIndex((b) => b.id === 'Material'),
        steel = __BK[mi].items.filter((it) => it.inc !== 'No' && it.vals[2] === 'M030201' && Math.abs(it.td) > 0.5);
      return {
        sell: __ST.res.sell,
        mv: C.mv,
        sv: C.sv,
        ovm: C.ovm,
        unit: st.unit,
        bq: st.q,
        av: st.av,
        act: steel.reduce((s, it) => s + it.td, 0),
        aq: st.aq,
        actq: steel.filter((it) => it.vals[5] === 'TO').reduce((s, it) => s + it.qtd, 0),
        U: C.U.map((a) => a.k),
      };
    });
    eq('…selling = the BOQ lines', T.sell, 530000, 0.01);
    eq('…material budget', T.mv, 310000, 0.01);
    eq('…subcontractor budget (OVM apart)', T.sv, 100000, 0.01);
    eq('…OVM (overhead + margin) apart', T.ovm, 120000, 0.01);
    ok('…steel: budget 10 TO', T.unit === 'TO' && T.bq === 10, JSON.stringify(T));
    eq('…steel: actual value = the Material items of group M030201', T.av, T.act, 0.01);
    eq('…steel: actual quantity in TO', T.aq, T.actq, 0.001);
    // an actual group with no budget: point it to a budget group, then Undo
    const k = T.U.find((x) => x.startsWith('S|'));
    ok('…actual groups without a budget are listed for Mapping', !!k, JSON.stringify(T.U.slice(0, 5)));
    if (k) {
      await q.click('#res [data-rest="x"]');
      await settle(q, 300);
      const v0 = await q.evaluate(() => __RES.data().B.get('S|S0302').av);
      await q.selectOption(`#res select[data-resmap="${k}"]`, 'S|S0302');
      await settle(q, 400);
      const M = await q.evaluate((k) => {
        const C = __RES.data();
        return { av: C.B.get('S|S0302').av, from: [...C.B.get('S|S0302').from], a: C.A.get(k).v };
      }, k);
      eq('…mapped: the budget row takes the actual of the group pointed to it', M.av, v0 + M.a, 0.01);
      ok('…and shows where it came from', M.from.includes(k));
      await q.evaluate(() => __WB.undo());
      await settle(q, 300);
      eq('…Undo takes the mapping back', await q.evaluate(() => __RES.data().B.get('S|S0302').av), v0, 0.01);
    }
    {
      const later = await q.$('#asLater');
      if (later && (await later.isVisible())) await later.click(); // the auto-save question after the first change
    }
    await q.click('#res [data-rest="m"]');
    await settle(q, 200);
    await q.click('#res [data-res="open"]');
    await settle(q, 200);
    await q.click('#res tr.resr[data-resk="M|M030201"]');
    await settle(q, 300);
    ok(
      'a row opens its budget lines and its actual items',
      await q.$eval(
        '#drawer',
        (e) => e.classList.contains('open') && /Budget – the BOQ lines/.test(e.textContent) && /Actual/.test(e.textContent)
      )
    );
    await q.click('#dClose');
    // a group that mixes items: the rate by item, and an item left out of the rate (it stays in the value)
    const X = await q.evaluate(() => {
      const C0 = __RES.data(),
        e0 = C0.B.get('M|M030201'),
        x = e0.act.filter((a) => a.unit === e0.unit && a.it.qtd > 0).sort((a, b) => a.it.qtd - b.it.qtd)[0];
      if (!x) return null;
      __WB.change([{ t: 'resx', v: JSON.stringify({ [x.it.bi + ':' + x.it.k]: 1 }) }], 'test: leave one item out of the rate');
      const e1 = __RES.data().B.get('M|M030201');
      return { aq0: e0.aq, aq1: e1.aq, q: x.it.qtd, av0: e0.av, av1: e1.av, xv: e1.xv, td: x.it.td, sp: e0.sp };
    });
    ok('…the spread of the item rates is known per group', !!X && X.sp >= 1, JSON.stringify(X));
    if (X) {
      eq('…an item left out of the rate leaves the actual quantity', X.aq1, X.aq0 - X.q, 0.001);
      eq('…but stays in the actual value', X.av1, X.av0, 0.01);
      eq('…its value is kept apart from the rate', X.xv, X.td, 0.01);
      await q.evaluate(() => __WB.undo());
    }
    // Data log: the data flow in groups, only what is in use, the ZSDPS with it
    await q.evaluate(() => {
      __ST.tab = 'dlog';
      document.getElementById('bDlog').click();
    });
    await settle(q, 400);
    ok(
      'Data log: SAP actuals · lookups · budget & your work, the ZSDPS listed, nothing "not loaded"',
      await q.evaluate(() => {
        const t = document.querySelector('#dlog .dlt').innerText;
        return /SAP – actuals/i.test(t) && /Budget & your work/i.test(t) && /ZSDPS/.test(t) && !/not loaded/.test(t);
      })
    );
    ok('the difference to CJI3 stays 0', await q.evaluate(() => Math.abs(R.diff) < 0.01));
    await c22.close();
  }
  if (RUN('7u')) {
    head('7u. Data: every table behind the register – filter, Σ, export to Excel');
    const { ctx: c23, p: q } = await open(APP);
    await navClick(q, '#bDx');
    await settle(q, 600);
    const D = await q.evaluate(() => {
      const T = __DX.T();
      return {
        tab: __ST.tab,
        t: __DX.V.t,
        rows: T.rows.length,
        n: __D.N,
        shown: T.idx.length,
        sum: T.rows.reduce((s, r) => s + r[14], 0),
        amt: Array.from(__D.L.amt).reduce((s, v) => s + v, 0),
        tables: __DX.list().map((x) => x.k),
      };
    });
    ok(
      'the Data tab opens on Lines: every line of the register',
      D.tab === 'data' && D.t === 'lines' && D.rows === D.n && D.shown === D.n,
      JSON.stringify(D)
    );
    eq('…Σ Amount = every line', D.sum, D.amt, 0.01);
    // a column filter on a number: "> 100000"
    const ai = await q.evaluate(() => __DX.T().cols.findIndex((c) => c.h === 'Amount'));
    await q.fill(`#dxm input[data-dxf="${ai}"]`, '> 100000');
    await settle(q, 600);
    const F = await q.evaluate((ai) => {
      const T = __DX.T();
      return {
        shown: T.idx.length,
        want: T.rows.filter((r) => r[ai] > 100000).length,
        foot: document.querySelector('.dxtb tfoot').innerText,
      };
    }, ai);
    ok(
      '…a number filter (> 100000) keeps those lines, the Σ row follows',
      F.shown === F.want && F.shown > 0 && /rows/.test(F.foot),
      JSON.stringify(F)
    );
    const [d] = await Promise.all([q.waitForEvent('download'), q.click('#dxm [data-dx="xl"]')]);
    const xp = path.join(OUT, 'data_export.xlsx');
    await d.saveAs(xp);
    const ExcelJS = require('exceljs'),
      wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xp);
    eq('…⇩ Export to Excel: the table as shown (header + the filtered rows)', wb.worksheets[0].rowCount, F.shown + 1);
    await q.click('#data [data-dxt="items"]');
    await settle(q, 400);
    ok('Items: every item of every bucket', await q.evaluate(() => __DX.T().rows.length === __BK.reduce((s, b) => s + b.items.length, 0)));
    ok(
      'the SAP file view asks for a data file when there is none',
      await q.evaluate(() => /data file/.test(document.querySelector('.dxl').textContent))
    );
    await c23.close();
  }
  if (RUN('7v')) {
    head('7v. Two-layer navigation: modules on top, their pages on the left, Coding with the buckets on the left, the footer bar');
    const { ctx: c24, p: q } = await open(APP);
    eq(
      'the top bar: Data · Data adjustment · Coding · Actual · Budget · Forecast · Client Invoices, and Mapping on the far right',
      await q.$$eval('#mods [data-mod]', (b) => b.map((x) => x.querySelector('.ml').textContent.trim())),
      ['Data', 'Data adjustment', 'Coding', 'Actual', 'Budget', 'Forecast', 'Client Invoices', 'Mapping']
    );
    // owner 5.43: Data has sheet tabs (no left menu): guide, SAP files, CJI3 coverage, checks, bridge, data log, explorer
    {
      await q.click('#mods [data-mod="data"]');
      await settle(q, 500);
      eq(
        'Data has 7 sheet tabs and no left menu',
        await q.$$eval('#dtabs [data-mgo]', (x) => x.map((e) => e.firstChild.textContent.trim())),
        ['How it works', 'SAP files', 'CJI3 coverage', 'Checks', 'Bridge to CJI3', 'Data log', 'Data explorer']
      );
      ok(
        '…it opens on SAP files, that tab lit, the side menu hidden',
        await q.evaluate(
          () =>
            __ST.tab === 'last' &&
            /SAP files/.test(document.querySelector('#dtabs .on').textContent) &&
            getComputedStyle(document.getElementById('nav')).display === 'none'
        )
      );
      await q.click('#dtabs [data-mgo="dcov"]');
      await settle(q, 500);
      ok(
        'CJI3 coverage: posting dates from–to, the month table with cost and revenue apart, the total ties to the file',
        await q.evaluate(() => {
          const t = document.querySelector('#last .cvtab');
          if (!t) return false;
          const h = [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim()),
            f = t.querySelector('tfoot').textContent;
          return (
            ['Month', 'Cost debit', 'Cost credit', 'Cost net', 'Revenue', 'File total', 'Covered'].every((x) => h.includes(x)) &&
            /3 May 2026/.test(document.querySelector('#last .cvks').textContent) &&
            /143,636,945/.test(f) &&
            /-54,403,560/.test(f) &&
            /89,233,385/.test(f) &&
            !!document.querySelector('#last .cvch svg')
          );
        })
      );
      await q.click('#dtabs [data-mgo="dguide"]');
      await settle(q, 500);
      ok(
        'How it works: the guide picture with the 6 reports, the tool and the 4 steps',
        await q.evaluate(() => document.querySelectorAll('#last .gsvg g.gbx').length >= 12)
      );
      await q.click('#last .gsvg [data-gmod="cod"]');
      await settle(q, 500);
      ok('…a click on Coding goes to Coding', await q.evaluate(() => __MOD.now() === 'cod'));
      await q.click('#mods [data-mod="data"]');
      await settle(q, 400);
      await q.click('#dtabs [data-mgo="chk"]');
      await settle(q, 400);
      ok(
        'Checks is its own tab and no longer carries the data log',
        await q.evaluate(() => __ST.tab === 'chk' && !document.querySelector('#chk #dlog'))
      );
      await q.click('#dtabs [data-mgo="dlog"]');
      await settle(q, 600);
      ok('Data log is its own tab', await q.evaluate(() => __ST.tab === 'dlog' && !!document.querySelector('#dlog .dlcard')));
      await q.click('#hSet');
      await settle(q, 500);
      ok('…Settings has Your changes', !!(await q.$('#bYlog')));
      await q.click('#bDlog');
      await settle(q, 1500);
      ok(
        '…Settings › Data log opens the Data log as a pop-up',
        await q.evaluate(() => __ST.tab === 'dlog' && !!document.querySelector('#dlog .dlcard'))
      );
      await q.keyboard.press('Escape');
      await settle(q, 400);
      await q.click('#mods [data-mod="data"]');
      await settle(q, 300);
      await q.click('#dtabs [data-mgo="sec:chk"]'); // back to SAP files, as the checks below expect
      await settle(q, 300);
    }
    // 5.39: the status legend on every module, the glossary from "?" and from the PKG ⓘ
    ok(
      'the status legend at the foot of the menu (✓ · number · !)',
      await q.$eval('#nleg', (e) => /✓[\s\S]*open[\s\S]*!/.test(e.textContent))
    );
    await q.click('#hHelp');
    await settle(q, 300);
    ok(
      '"?" opens the glossary with PKG, MNL, Cost element, cut date and the two kinds of rules',
      await q.evaluate(
        () =>
          !document.getElementById('gloss').hidden &&
          ['PKG', 'MNL', 'Cost element', 'Cut date', 'Your rules', 'Coding rules'].every((w) => __GL.words().includes(w))
      )
    );
    await q.keyboard.press('Escape');
    ok('Esc closes it', await q.evaluate(() => document.getElementById('gloss').hidden));
    await q.evaluate(() => __GO('cod'));
    await settle(q, 400);
    if (await q.$('#th th .tip')) {
      await q.evaluate(() =>
        [...document.querySelectorAll('#th th')]
          .find((t) => /^PKG/.test(t.textContent))
          .querySelector('.tip')
          .click()
      );
      await settle(q, 300);
      ok(
        'the PKG ⓘ opens PKG in the glossary, with the PKG list',
        await q.evaluate(
          () => /PKG/.test(document.querySelector('#gloss .gle.on b').textContent) && !!document.querySelector('#gloss .gle.on .glp')
        )
      );
      await q.evaluate(() => __GL.close());
    }
    await q.click('#mods [data-mod="act"]');
    await settle(q, 300);
    ok(
      '…it opens on Actual (the Summary), the Actual pages on the left',
      await q.evaluate(() => __MOD.now() === 'act' && /OVERVIEW/.test(document.getElementById('nmod').textContent))
    );
    for (const [m, page] of [
      ['data', 'last'],
      ['map', 'rules'],
      ['bud', 'bsum'],
      ['inv', 'cinv'],
    ]) {
      await q.click(`#mods [data-mod="${m}"]`);
      await settle(q, 400);
      const r = await q.evaluate(() => ({ m: __MOD.now(), tab: __ST.tab, on: !!document.querySelector('#nmod .nlk.on') }));
      ok(
        `…${m}: the module opens on its first page, lit on the left`,
        r.m === m && (r.tab === page || m === 'bud') && r.on,
        JSON.stringify(r)
      );
    }
    // a Mapping page keeps the Mapping module, even when it is the Resources page
    await q.click('#mods [data-mod="map"]');
    await settle(q, 300);
    await q.click('#nmod [data-mgo="rules:w"]');
    await settle(q, 400);
    ok(
      'Mapping › WBS rules opens the WBS rules tab',
      await q.evaluate(() => __ST.tab === 'rules' && !!document.querySelector('#nmod [data-mgo="rules:w"].on'))
    );
    // Coding: the buckets on the left (not as tabs on top), each with what is left to code
    await q.click('#mods [data-mod="cod"]');
    await settle(q, 500);
    const K = await q.evaluate(() => ({
      m: __MOD.now(),
      tab: __ST.tab,
      items: document.querySelectorAll('#nmod [data-mgo^="bk:"]').length,
      bk: __BK.length,
      lit: !!document.querySelector('#nmod [data-mgo^="bk:"].on'),
      topTabs: getComputedStyle(document.getElementById('side')).display,
      grpUp: !!document.querySelector('#phd .r1 [data-grpsel]'),
    }));
    ok(
      'Coding: All buckets and every bucket on the left, one lit; no tab row on top – the Group filter is in the title line',
      K.m === 'cod' && K.tab === 'cod' && K.items === K.bk + 1 && K.lit && K.topTabs === 'none' && K.grpUp,
      JSON.stringify(K)
    );
    await q.click('#mods [data-mod="adj"]');
    await settle(q, 400);
    ok(
      'Data adjustment (after Data): adjustment lines and the questions of the month on the left',
      await q.evaluate(() => __MOD.now() === 'adj' && __ST.tab === 'adjl' && !!document.querySelector('#nmod [data-mgo="adjl"].on'))
    );
    await q.click('#mods [data-mod="cod"]');
    await settle(q, 400);
    await q.click('#nmod [data-mgo="bk:0"]');
    await settle(q, 400);
    ok('…a bucket on the left opens its items', await q.evaluate(() => __ST.tab === 'cod' && __ST.bk === 0));
    await q.click('#nmod [data-mgo="bk:-1"]');
    await settle(q, 500);
    ok(
      '…All buckets › Items: every item still to code, of every bucket, in one list',
      await q.evaluate(
        () =>
          __ST.tab === 'cod' &&
          __ST.bk === -1 &&
          R.rows.length ===
            __BK
              .flatMap((b) => b.items)
              .filter(
                (it) =>
                  it.inc !== 'No' && it.pkg !== undefined && !['pkg', 'mnl', 'ce'].every((f) => it[f]) && !(it.n > 0 && it.nw === it.n)
              ).length
      )
    );
    await q.evaluate(() => document.querySelector('[data-cv="lines"]').click());
    await settle(q, 500);
    ok('…its SAP transaction lines tab stays on All buckets', await q.evaluate(() => __ST.tab === 'lines' && __ST.bk === -1));
    ok(
      'the month-close strip and ⇪ Update SAP files are not on the pages',
      await q.evaluate(
        () =>
          getComputedStyle(document.getElementById('mcs')).display === 'none' &&
          getComputedStyle(document.getElementById('cUpd')).display === 'none'
      )
    );
    ok(
      'the footer bar stays (CJI3 · To date · Difference)',
      await q.evaluate(
        () =>
          /Difference/.test(document.getElementById('sbar').innerText) &&
          document.getElementById('sbar').getBoundingClientRect().height > 10
      )
    );
    await c24.close();
  }
  if (RUN('7w')) {
    head('7w. Resource List: built in, names the material groups (Material only), Mapping › Resource List');
    const { ctx: c25, p: q } = await open(APP);
    const nm = await q.evaluate(() => {
      const n = __RL.names();
      return { m: n.M0302, mm: n.M030201, c: Object.keys(__RL.list()).length };
    });
    ok('the list is built in (' + nm.c + ' codes)', nm.c > 3000);
    eq('…M0302 and M030201 take their names from it', [nm.m, nm.mm], ['Concrete Reinforcing', 'Steel Bars']);
    ok(
      '…Subcontractor is not grouped by it (S0302 takes no name from the list)',
      await q.evaluate(() => __RL.names().S0302 !== (__RL.list().S0302 || [])[0])
    );
    await q.click('#mods [data-mod="map"]');
    await settle(q, 300);
    await q.click('#nmod [data-mgo="rlist"]');
    await settle(q, 500);
    ok(
      'Mapping › Resource List opens with the Material codes',
      await q.evaluate(() => __ST.tab === 'rlist' && document.querySelectorAll('#rlist .rlt tbody tr').length > 100)
    );
    await q.fill('#rlist [data-rlq]', 'steel bars');
    await settle(q, 600);
    ok('…search finds M030201', await q.evaluate(() => /M030201/.test(document.querySelector('#rlist .rlt tbody').textContent)));
    // Coding › Material: the level-3 heads (M0302 …) under each division, the multi-level Group filter, the Groups zoom
    await q.click('#mods [data-mod="cod"]');
    await settle(q, 300);
    await q.evaluate(() => [...document.querySelectorAll('#nmod [data-mgo^="bk:"]')].find((x) => /Material/.test(x.textContent)).click());
    await settle(q, 400);
    await q.evaluate(() => document.querySelector('[data-cm="all"]').click());
    await settle(q, 500);
    const l3 = await q.evaluate(() => [...document.querySelectorAll('#tb tr.grp.l3')].map((x) => x.textContent));
    ok(
      'Coding › Material › All shows level-3 heads (' + l3.length + ')',
      l3.length > 0 && l3.every((t) => /^[−+]\s*M\d{4} · /.test(t.trim()))
    );
    const o3 = await q.$$eval('#phd [data-grpsel] option', (o) => o.filter((x) => x.value.startsWith('L3:')).map((x) => x.value));
    ok('…the Group filter lists the level-3 groups under their divisions (' + o3.length + ')', o3.length > 0);
    await q.selectOption('#phd [data-grpsel]', o3[0]);
    await settle(q, 500);
    ok(
      '…picking one shows only its items',
      await q.evaluate((c) => R.rows.length > 0 && R.rows.every((r) => String(r.it.vals[2]).startsWith(c)), o3[0].slice(3))
    );
    ok(
      '…the "still to code" banner counts only that group',
      await q.evaluate(() => /M0\d{3} · /.test(document.getElementById('codmiss').textContent))
    );
    await q.evaluate(() => document.querySelector('[data-cv="lines"]').click());
    await settle(q, 500);
    ok('…and SAP transaction lines shows that group’s lines', await q.evaluate(() => R.rows.length > 0));
    await q.evaluate(() => document.querySelector('[data-cv="cod"]').click());
    await settle(q, 400);
    await q.selectOption('#phd [data-grpsel]', '');
    await settle(q, 400);
    await q.evaluate(() => document.querySelector('[data-zm="l3"]').click());
    await settle(q, 400);
    ok(
      '…Zoom › Groups folds to level 3 (no item rows open)',
      await q.evaluate(
        () =>
          document.querySelectorAll('#tb tr.grp.l3').length > 0 &&
          ![...document.querySelectorAll('#tb tr.it')].some((r) => /^M\d{5}/.test(r.textContent.trim()))
      )
    );
    await c25.close();
  }
  if (RUN('7x')) {
    head('7x. Drill-down pop-up: a link in a page opens the page framed; ‹ / Esc / ✕ / Open as a page bring you back');
    const { ctx: c26, p: q } = await open(APP);
    const at = () => q.evaluate(() => __ST.tab + ' ' + __PEEK.stack.length + ' ' + document.body.classList.contains('peek'));
    const drill = async () => {
      await q.evaluate(() => __GO('cod'));
      await settle(q, 300);
      const si = await q.evaluate(() => __BK.findIndex((x) => x.items && x.items.length > 3));
      await q.$eval('#side [data-gt="cod"][data-bk="' + si + '"]', (x) => x.click());
      await settle(q, 400);
      await q.evaluate(() => (document.getElementById('wrap').scrollTop = 90));
      await settle(q, 300); // the table draws the rows of the new scroll
      const k = await q.evaluate(() => {
        const r = document.querySelectorAll('#tb tr.it')[2];
        r.querySelector('td a.lk').click();
        return r.dataset.k;
      });
      await q.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
      await settle(q, 300);
      await q.click('#dBody .golines');
      await settle(q, 600);
      return k;
    };
    const k = await drill();
    ok(
      'Code › an item › show lines opens the SAP lines as a pop-up (one level, the bar on top, Line text in the table)',
      (await at()) === 'xpm 1 true' &&
        (await q.evaluate(
          () =>
            !!document.querySelector('#peekbar [data-peek="close"]') &&
            /Line text/.test(document.getElementById('tb').closest('table').textContent)
        ))
    );
    await q.evaluate(() => document.querySelectorAll('#side [data-gt="xpm"]')[0].click());
    await settle(q, 400);
    eq('…a page tab inside it keeps the pop-up', await at(), 'xpm 1 true');
    await q.click('#peekbar [data-peek="close"]');
    await settle(q, 800);
    eq('✕ Close: back on the Code page', await at(), 'cod 0 false');
    ok(
      '…on the same row, lit',
      await q.evaluate(
        (k) => getComputedStyle(document.querySelector('#tb tr[data-k="' + k + '"] td')).backgroundColor === 'rgb(255, 243, 196)',
        k
      )
    );
    await drill();
    await q.keyboard.press('Escape');
    await settle(q, 600);
    eq('Esc: one level back', await at(), 'cod 0 false');
    await drill();
    await q.click('#peekbar [data-peek="page"]');
    await settle(q, 400);
    ok(
      'Open as a page: the page stays, a ‹ Back button in the command bar',
      (await at()) === 'xpm 0 false' && !!(await q.$('#cmdbar #peekback'))
    );
    await q.click('#peekback');
    await settle(q, 600);
    eq('…‹ Back returns to the Code page', await at(), 'cod 0 false');
    await drill();
    ok(
      '…behind the pop-up the menu still shows where you came from (Coding)',
      await q.evaluate(() => /Coding/.test(document.querySelector('#mods .mod.on').textContent))
    );
    await q.$eval('.xlf .open2', (x) => x.click()); // the item in the "Lines of …" chip opens it
    await settle(q, 400);
    ok(
      '…the item in the "Lines of …" chip opens the item',
      await q.evaluate(() => document.getElementById('drawer').classList.contains('open'))
    );
    await q.keyboard.press('Escape');
    await settle(q, 400);
    eq(
      'Esc with the drawer open closes the drawer only',
      [await at(), await q.evaluate(() => document.getElementById('drawer').classList.contains('open'))],
      ['xpm 1 true', false]
    );
    await q.$$eval('#tabs button', (a) => a[0].click());
    await settle(q, 500);
    ok('the main menu ends the pop-up', (await at()).endsWith(' 0 false'));
    await drill();
    await q.click('#peekbar [data-peek="page"]');
    await settle(q, 400);
    await q.$$eval('#mods [data-mod]', (a) => a[a.length - 1].click());
    await settle(q, 400);
    ok('…and the ‹ Back button goes with your next move in the menu', !(await q.$('#peekback')));
    await c26.close();
  }
  if (RUN('7o')) {
    head('7o. Reports › Client invoices: invoice register by month, WBS × month with cost and margin');
    const { ctx: c18, p: q } = await open(APP);
    await q.evaluate(() => document.body.classList.add('navpin'));
    await navClick(q, '#bReports');
    await settle(q, 200);
    await q.click('#repm [data-rgo="cinv"]');
    await settle(q, 500);
    ok(
      'the Reports menu opens Client invoices',
      await q.$eval('#cli', (e) => /Invoice register/.test(e.textContent) && !!e.querySelector('.civc'))
    );
    const X = await q.evaluate(() => {
      const rows = __CIV.rows(),
        inv = __CIV.inv(rows),
        T = __CIV.tree(rows),
        tops = [...T.values()].filter((n) => n.lv === 0);
      return {
        n: inv.length,
        rv: rows.every((r) => r.ty === 'RV' || r.p === 0),
        net: inv.reduce((s, e) => s + e.g - e.dt, 0),
        lines: -rows.reduce((s, r) => s + r.a, 0),
        tree: tops.reduce((s, t) => s + t.inv, 0),
        cost: tops.reduce((s, t) => s + t.cost, 0),
        cji: __CIV.cost(),
      };
    });
    ok('…invoices: billing documents RV and the opening balance only', X.n > 0 && X.rv, JSON.stringify(X));
    eq('…the register net = its lines', X.net, X.lines);
    eq('…the WBS tree net = the register net', X.tree, X.net);
    eq('…cost to date in the tree = the CJI3 cost to the cut', X.cost, X.cji, 1);
    const iv = await q.$('#cli [data-civi]');
    await iv.click();
    await settle(q, 300);
    ok(
      '…an invoice opens its lines by WBS',
      await q.$eval('#drawer', (e) => e.classList.contains('open') && /Invoice/.test(e.textContent))
    );
    await q.click('#dClose');
    await q.click('[data-civt="w"]');
    await settle(q, 300);
    ok(
      '…tab 2: WBS × month with cost and billed vs cost',
      await q.$eval('#cli', (e) => /Cost to date/.test(e.textContent) && /Billed vs cost/.test(e.textContent))
    );
    await c18.close();
  }
  if (RUN('7p')) {
    head('7p. Budget: another layout – item totals only, Match the columns when a column is not found, kept for next time');
    const ExcelJS = require('exceljs'),
      mk = async (doneHdr, file) => {
        const wb = new ExcelJS.Workbook(),
          dp = wb.addWorksheet('Direct plan'),
          ca = wb.addWorksheet('Cost Analysis');
        dp.addRow(['', '', '', '', '', 'Building 04', 'Building 05']);
        dp.addRow([
          'PKG',
          'Item code',
          'Division',
          'Description',
          'UNIT',
          'B04 Q.',
          'B05 Q.',
          'Contract Quantity',
          'B04 Takeoff',
          'B05 Takeoff',
          'Takeoff',
          'B04 EV Q.',
          'B05 EV Q.',
          doneHdr,
        ]);
        dp.addRow(['S03', 'X-01-03', 'S03', 'DIVISION 03 - Concrete']);
        dp.addRow(['', 'X-01-03-0001', 'S03', 'Slab', 'm3', 10, 20, 30, 10, 20, 30, 5, 0, 5]);
        dp.addRow(['', 'X-01-03-0002', 'S03', 'Beam', 'm3', 4, 0, 4, 4, 0, 4, 4, 0, 4]);
        ca.addRow(['', '', '', '', '', '', '', '', '', '', '', '', '', 'BAC']);
        ca.addRow(['', '', '', '', '', '', '', '', '', '', '', '', '', 3350]);
        ca.addRow([
          'Cost Code',
          'Level',
          'CSI Code (PKG)',
          'EXP Code',
          'Cost Element Code\n(= Estimate Res. Code)',
          'Item Name',
          'Description',
          'Unit',
          'Quantity',
          'Res Unit',
          'Waste %',
          'Budget Rate',
          'TAKE OFF',
          'BAC',
          'Resource takeoff Qty',
        ]);
        ca.addRow(['X-01-03-0001', 4, 'S03', '', '', 'Slab', 'Slab', 'm3', 30]);
        ca.addRow(['X-01-03-0001', 5, 'S03', 'M', 'M001', 'Slab', 'Concrete', 'm3', 30, 'm3', 0.05, 100, 30, 3150, 31.5]);
        ca.addRow(['X-01-03-0002', 5, 'S03', 'S', 'S001', 'Beam', 'SC beams', 'm3', 4, 'm3', 0, 50, 4, 200, 4]);
        const f = path.join(OUT, file);
        await wb.xlsx.writeFile(f);
        return f;
      };
    const fA = await mk('EV Q.', 'cost_report_layout2.xlsx'),
      fB = await mk('Done to date', 'cost_report_layout3.xlsx');
    const { ctx: c19, p: q } = await open(APP);
    await q.evaluate(() => __GO('bud'));
    await settle(q, 400);
    const read = async (f) => {
      const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.$eval('[data-bud="read"]', (b) => b.click())]);
      await fc.setFiles(f);
      await q.waitForTimeout(2500);
    };
    const bud = () =>
      q.evaluate(() => {
        const b = __ST.bud;
        return (
          b && {
            file: b.file,
            items: b.items.map((x) => [x.c, x.p, x.tq, x.dq]),
            bac: b.res.reduce((s, x) => s + x.bac, 0),
            n: b.res.length,
            name: b.names.S03,
            cai: Object.keys(b.cai),
          }
        );
      });
    await read(fA);
    ok(
      'every column found by its header: read at once, no Match the columns',
      !(await q.$('#bmx')) || (await q.$eval('#bmx', (e) => e.style.display === 'none'))
    );
    const B = await bud();
    eq(
      '…the item totals (Takeoff, EV Q.) – no building columns; the PKG from the Cost Analysis; the division row a heading',
      B && B.items,
      [
        ['X-01-03-0001', 'S03', [30], [5]],
        ['X-01-03-0002', 'S03', [4], [4]],
      ]
    );
    eq('…the resources and BAC from one header row, items at level 4, the PKG name', B && [B.n, B.bac, B.name, B.cai], [
      2,
      3350,
      'Concrete',
      ['X-01-03-0001'],
    ]);
    // a done column the tool does not know: the screen opens with the rest found; pick it, read
    await read(fB);
    ok(
      'a column not found (done qty): Match the columns opens',
      await q.$eval(
        '#bmx',
        (e) => e.style.display === 'flex' && /Done qty/.test(e.textContent) && !!e.querySelector('[data-bmx-a="go"][disabled]')
      )
    );
    await q.selectOption('#bmx [data-bmx="dp.c.ev"]', {
      label: (await q.$$eval('#bmx [data-bmx="dp.c.ev"] option', (o) => o.map((x) => x.textContent))).find((t) => /^Done to date/.test(t)),
    });
    await settle(q, 300);
    ok(
      '…after the pick: BAC and EV checked against the file, Read on',
      await q.$eval(
        '#bmx',
        (e) => /BAC READ/.test(e.textContent) && /= the file ✓/.test(e.textContent) && !e.querySelector('[data-bmx-a="go"]').disabled
      )
    );
    await q.click('#bmx [data-bmx-a="go"]');
    await settle(q, 800);
    eq('…read with your pick', await q.evaluate(() => __ST.bud.file), 'cost_report_layout3.xlsx');
    await q.evaluate(() => (__ST.bud = null));
    await read(fB);
    ok(
      'the same layout again: read in one click (the matching is kept)',
      (await q.$eval('#bmx', (e) => e.style.display === 'none')) && (await q.evaluate(() => !!__ST.bud && __ST.bud.items.length === 2))
    );
    await c19.close();
  }
  if (RUN('7k')) {
    head('7k. A row coded under a filter stays (marked) until the filter changes or Refresh');
    const { ctx: c15, p: q } = await open(APP);
    await q.$eval('#tabs [data-s="cod"]', (x) => x.click());
    await settle(q, 600);
    await q.click('[data-cm="todo"]');
    await settle(q, 500);
    const n0 = await q.evaluate(() => R.rows.length);
    for (const [f, v] of [
      ['pkg', 'T81'],
      ['mnl', 'MAT'],
      ['ce', 'T81-CE'],
    ]) {
      const inp = q.locator('#tb tr.it').first().locator(`input[data-f="${f}"]`);
      await inp.fill(v);
      await inp.press('Tab');
      await settle(q, 300);
    }
    await settle(q, 500);
    ok(
      'To code: the row just coded stays, marked, with the note and Refresh',
      await q.evaluate(
        (n) =>
          R.rows.length === n &&
          document.querySelectorAll('#tb tr.pin').length === 1 &&
          /1 coded row no longer match/.test(document.getElementById('cnt').textContent),
        n0
      )
    );
    await q.$eval('[data-pinr]', (b) => b.click()); // the auto-save question may sit on top
    await settle(q, 500);
    ok('Refresh: it leaves the list', await q.evaluate((n) => R.rows.length === n - 1 && !document.querySelector('#tb tr.pin'), n0));
    // VAT before date: the date box sits inside the side navigation, on its own line
    {
      const later = await q.$('#asLater');
      if (later) await later.click(); // the auto-save question after the first code
    }
    await q.evaluate(() => __GO('dash')); // the menu is folded while coding
    await settle(q, 400);
    await more(q);
    await q.selectOption('#vat', 'Include VAT before date');
    await q.hover('#vat');
    await settle(q, 500);
    ok(
      'VAT before date: the date box is on the More page, under the VAT list, inside its card',
      await q.evaluate(() => {
        const d = document.getElementById('vatFrom').getBoundingClientRect(),
          v = document.getElementById('vat').getBoundingClientRect(),
          c = document.getElementById('vat').closest('.mc').getBoundingClientRect();
        return d.width > 100 && d.right <= c.right && d.top >= v.bottom && __ST.tab === 'more';
      })
    );
    await c15.close();
  }

  if (RUN('7g')) {
    head('7g. Data log and the data file (SQLite)');
    {
      const dl = D.META.dlog || {};
      const srcs = (dl.files || []).map((f) => f.src);
      ok(
        'the build logs every file it read (source, months, cut type, rows, merge rule)',
        srcs.includes('cji3') && srcs.includes('zintc1') && dl.files.every((f) => f.name && f.cut && f.merge),
        srcs.join(',')
      );
      eq(
        'CJI3 coverage by month adds up to the CJI3 cost',
        r2(Object.values(dl.cov.cji3).reduce((t, c) => t + c.amt, 0)),
        r2(D.META.cost),
        1
      );
      ok(
        'ZSCPRG01: certificates per month (all POs)',
        !dl.cov.zscprg01 || Object.values(dl.cov.zscprg01).reduce((t, c) => t + c.n, 0) === dl.certs.length
      );
      // the newer ZSCPRG01 output: unit (BUn) and type of works (SC Type) on every line – it replaces ZSCSRV1; the PO title = its type of works
      {
        const SCm = require('../src/subcontract'),
          XL = require('xlsx'),
          pf = path.join(DATA, [].concat(F.zscprg01)[0]),
          wb0 = XL.readFile(pf),
          ws0 = wb0.Sheets[wb0.SheetNames[0]],
          rows = XL.utils.sheet_to_json(ws0, { header: 1, defval: '' }),
          h = rows.findIndex((r) => r.includes('SC Work Current Cost')),
          ip = rows[h].indexOf('Pur. Doc.');
        // the unit goes in the existing BUn column (the file may already have an empty one), else a new one
        let iu = rows[h].indexOf('BUn');
        if (iu < 0) iu = rows[h].push('BUn') - 1;
        const it = rows[h].push('SC Type') - 1;
        rows.slice(h + 1).forEach((r) => {
          r[iu] = r[ip] ? 'M3' : '';
          r[it] = r[ip] ? 'مقاولين-خرسانه' : '';
        });
        const nwb = XL.utils.book_new();
        XL.utils.book_append_sheet(nwb, XL.utils.aoa_to_sheet(rows), 'Data');
        const nf = path.join(OUT, 'zscprg01_new_output.xlsx');
        XL.writeFile(nwb, nf);
        const a = SCm.readProg([pf]),
          b = SCm.readProg([nf]),
          po = b.lines[0].po;
        ok(
          'new ZSCPRG01 output (BUn, SC Type): read as before – the same lines and amount',
          b.lines.length === a.lines.length && r2(b.lines.reduce((t, l) => t + l.amt, 0)) === r2(a.lines.reduce((t, l) => t + l.amt, 0))
        );
        eq(
          '…and it carries what ZSCSRV1 gave: unit, type of works, PO title = type of works',
          [b.serv.unit.get(b.lines[0].svc), b.serv.poType.get(po), b.serv.poTitle.get(po)],
          ['M3', 'مقاولين-خرسانه', 'مقاولين-خرسانه']
        );
        ok('…the old output gives none of it (ZSCSRV1 still needed there)', !a.serv);
      }
      // ZINTC1 merge: order + month, newest file wins – the same file twice is counted once and listed as an overlap
      const ZI = require('../src/zintc1'),
        zf = [].concat(F.zintc1).map((f) => path.join(DATA, f)),
        one = ZI.readZint(zf),
        two = ZI.readZint([...zf, zf[zf.length - 1]]);
      eq(
        'ZINTC1: a file loaded twice is not counted twice',
        r2(two.rows.reduce((t, r) => t + r.amt, 0)),
        r2(one.rows.reduce((t, r) => t + r.amt, 0))
      );
      ok(
        '…and the overlap is listed (newest file kept, rows dropped)',
        two.overlaps.length > 0 && two.files[two.files.length - 2].dropped === two.files[two.files.length - 2].rows
      );
    }
    {
      const { ctx: c11, p: p11 } = await open(APP);
      await p11.evaluate(() => __GO('chk'));
      await settle(p11, 300);
      await p11.$eval('#side [data-gt="dlog"]', (x) => x.click());
      await settle(p11, 700);
      ok(
        'Check › Data log: this build, coverage by month',
        await p11.evaluate(
          () =>
            __ST.tab === 'dlog' &&
            document.querySelectorAll('#dlog .dlcard').length >= 3 &&
            /Coverage by month/.test(document.getElementById('dlog').textContent)
        )
      );
      ok('…without a data file it offers to create one', (await p11.$('#dlog [data-asgo="pick"]')) !== null);
      // Chrome / Edge: the data file is written directly (a stand-in for the file the user picks)
      await p11.evaluate(() => {
        window.__file = null;
        window.showSaveFilePicker = async () => ({
          name: 'Test_register.db',
          queryPermission: async () => 'granted',
          requestPermission: async () => 'granted',
          getFile: async () => new Blob([window.__file || new Uint8Array()]),
          createWritable: async () => {
            const parts = [];
            return {
              write: async (d) => parts.push(d),
              close: async () => {
                window.__file = new Uint8Array(await new Blob(parts).arrayBuffer());
              },
            };
          },
        });
      });
      await p11.click('#dlog [data-asgo="pick"]');
      await p11.waitForFunction(() => window.__file && window.__file.length > 1e5, null, { timeout: 60000 });
      await p11.waitForTimeout(1500);
      const s1 = await p11.evaluate(() => ({
        st: DBF.st,
        b: dbBuilds().length,
        lines: dbOne('SELECT count(*) AS n FROM lines').n,
        codes: dbOne('SELECT count(*) AS n FROM codes').n,
        n: __D.N,
        pill: document.getElementById('nprj').textContent,
      }));
      ok(
        'Create data file: written to the file, this build and its lines inside',
        s1.st === 'ok' && s1.b === 1 && s1.lines === s1.n && s1.codes > 0,
        JSON.stringify(s1)
      );
      ok('…the project card in the menu shows the data file', /Test_register\.db/.test(s1.pill), s1.pill);
      const k = await p11.evaluate(() => {
        const it = __BK[0].items.find((x) => !x.pkg);
        __ST.tab = 'cod';
        return it.k;
      });
      await p11.evaluate((kk) => {
        const it = __BK[0].items.find((x) => x.k === kk);
        it.pkg = 'T99';
        return __DL.save();
      }, k);
      await settle(p11, 500);
      const bytes = Buffer.from(
        await p11.evaluate(() => {
          // the data file out of the browser as base64 text (a number array of a large file is too big to pass)
          const u = window.__file;
          let s = '';
          for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
          return btoa(s);
        }),
        'base64'
      );
      const SQL = await require('sql.js')(),
        db = new SQL.Database(Uint8Array.from(bytes));
      const q = (sql) => {
        const r = db.exec(sql);
        return r.length ? r[0].values : [];
      };
      ok(
        'the .db opens in any SQLite tool: builds, files, coverage, certificates, lines, codes, view expenses',
        ['builds', 'files', 'coverage', 'certificates', 'lines', 'codes', 'expenses'].every(
          (t) => q(`SELECT count(*) FROM ${t}`)[0][0] >= 0
        ) && q('SELECT count(*) FROM files')[0][0] === D.META.dlog.files.length
      );
      eq(
        '…a code typed in the Tool is in the file (view expenses)',
        q(`SELECT count(*) FROM expenses WHERE item_key = '${k.replace(/'/g, "''")}' AND pkg = 'T99'`)[0][0] > 0,
        true
      );
      eq(
        '…the lines in the file add up to the register lines',
        r2(q('SELECT sum(amount) FROM lines')[0][0]),
        r2(
          await p11.evaluate(() => {
            let t = 0;
            for (let i = 0; i < __D.N; i++) t += __D.L.amt[i];
            return t;
          })
        ),
        1
      );
      eq('difference stays 0', await p11.evaluate(() => R.diff), 0);
      await c11.close();
    }
  }

  if (RUN('9')) {
    head('9. Excel export');
    const [dlX] = await Promise.all([p.waitForEvent('download', { timeout: 180000 }), p.click('#bExport')]);
    const xl = path.join(OUT, 'export.xlsx');
    await dlX.saveAs(xl);
    const ExcelJS = require('exceljs'),
      wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xl);
    const sheets = wb.worksheets.map((w) => w.name);
    ok('the export opens in Excel format', sheets.length > 5, sheets.join(', '));
    for (const n of ['Summary', 'Expenses', 'PKG summary', 'Lines', 'Checks']) ok(`sheet "${n}"`, sheets.includes(n));
    // the trail (5.39): what was read, what was decided, every PO – and one name per thing
    for (const n of ['Data log', 'Data adjustment', 'Your changes', 'Material groups', 'PKG names'])
      ok(`sheet "${n}" (the trail · one name per thing)`, sheets.includes(n));
    ok(
      'no old sheet names (Changes, Packages, Material families)',
      !['Changes', 'Packages', 'Material families'].some((n) => sheets.includes(n))
    );
    {
      const wd = wb.getWorksheet('Data log'),
        rep = [];
      wd.eachRow((r, n) => n > 4 && r.getCell(1).value && rep.push(String(r.getCell(1).value)));
      ok(
        'Data log: a row for CJI3, with the difference to CJI3 in its header',
        rep.includes('CJI3') && /difference to CJI3 0\.00/.test(String(wd.getCell('A2').value)),
        rep.join(',')
      );
      ok('Data adjustment: its questions with the decision', wb.getWorksheet('Data adjustment').rowCount >= 5);
      if (await p.evaluate(() => __BK.some((b) => b.id === 'Subcontractor')))
        ok(
          'PO register sheet: one row per PO under the header',
          sheets.includes('PO register') && wb.getWorksheet('PO register').rowCount > 5
        );
    }
    {
      // Lines: the CJI3 Name next to the description, and the sheet reads back with nothing changed
      const wl = wb.getWorksheet('Lines'),
        h = wl.getRow(4).values,
        cn = h.indexOf('Name (CJI3)'),
        filled = [];
      wl.eachRow((r, n) => n > 4 && r.getCell(cn).value && filled.push(n));
      ok(
        'Lines: a Name (CJI3) column after Description, filled',
        cn === h.indexOf('Description') + 1 && filled.length > 0,
        cn + ' · ' + filled.length
      );
      eq('Lines: Amount is still a number column', typeof wl.getRow(5).getCell(h.indexOf('Amount')).value, 'number');
      const codes = () => p.evaluate(() => JSON.stringify(__BK.map((b) => b.items.map((it) => [it.pkg, it.mnl, it.ce, it.inc]))));
      const c0 = await codes();
      await p.setInputFiles('#file', xl);
      await p.waitForTimeout(2500);
      eq('the export read back: no code changes, difference 0', [(await codes()) === c0, await p.evaluate(() => R.diff)], [true, 0]);
      // a PKG typed on one line of the Lines sheet comes back as that line's code
      const r5 = wl.getRow(5),
        id = String(r5.getCell(h.indexOf('Line ID')).value);
      r5.getCell(h.indexOf('PKG')).value = 'ZZ9';
      const xl2 = path.join(OUT, 'export_edit.xlsx');
      await wb.xlsx.writeFile(xl2);
      await p.setInputFiles('#file', xl2);
      await p.waitForTimeout(2500);
      eq('…a PKG typed on the Lines sheet is read back for that line', await p.evaluate((x) => (__OVR()[x] || {}).pkg, id), 'ZZ9');
      await p.keyboard.press('Control+z');
      await settle(p, 500);
    }
    {
      const JSZip = require('jszip'),
        z = await JSZip.loadAsync(fs.readFileSync(path.join(OUT, 'export.xlsx'))),
        bad = [],
        ORD = ['tabColor', 'outlinePr', 'pageSetUpPr'];
      for (const n of Object.keys(z.files)) {
        if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(n)) continue;
        const x = await z.files[n].async('string'),
          m = x.match(/<sheetPr>(.*?)<\/sheetPr>/);
        if (/<v>(NaN|-?Infinity|undefined|null)<\/v>/.test(x)) bad.push(n + ': a cell holds a value that is not a number');
        if (m) {
          const tags = [...m[1].matchAll(/<(\w+)/g)].map((t) => ORD.indexOf(t[1]));
          if (tags.some((v, i) => v < 0 || (i && v < tags[i - 1]))) bad.push(n + ': ' + m[0]);
        }
      }
      ok("Excel opens every sheet without repair (sheet settings in Excel's order, no broken numbers)", !bad.length, bad.join(' · '));
    }

    // ---------------------------------------------------------------------------- 10. the empty Tool: drop the files, build
  }
  await ctx.close();
  if (RUN('10')) {
    head('10. Tool start page: drop files and build');
    const ctx3 = await browser.newContext({ viewport: { width: 1600, height: 900 } }),
      p3 = await ctx3.newPage();
    p3.on('pageerror', (e) => errs.push(e.message));
    p3.on('dialog', (d) => d.dismiss());
    await p3.goto('file://' + TOOL);
    await p3.waitForSelector('#pick', { state: 'attached' });
    await p3.setInputFiles('#pick', files());
    await p3.waitForFunction(
      () => /CJI3 loaded/.test(document.querySelector('.stchk') ? document.querySelector('.stchk').textContent : ''),
      null,
      { timeout: 120000 }
    );
    if (SETS[SET].other)
      ok(
        'warns that the MB52 is another project',
        await p3.$eval('.stchk', (e, o) => new RegExp('is project ' + o).test(e.textContent), SETS[SET].other)
      );
    else ok('no wrong-project warning (every file is this project)', await p3.$eval('.stchk', (e) => !/is project/.test(e.textContent)));
    await p3.click('#sBuild');
    await p3.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 180000 });
    await p3.waitForTimeout(1500);
    eq('built from the start page: difference 0', await p3.evaluate(() => R.diff), 0);
    eq('same to date as the test app', r2(await p3.evaluate(() => R.toDate)), r2(R0.toDate));
    await ctx3.close();
  }
  const mkAug = () => {
    const cAug = path.join(OUT, 'cji3-aug.xlsx'),
      F1 = path.join(DATA, [].concat(F.cji3)[0]);
    if (!fs.existsSync(cAug)) {
      const XLm = require('xlsx'),
        wb = XLm.readFile(F1, { cellDates: true }),
        ws = wb.Sheets[wb.SheetNames[0]],
        rows = XLm.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
      const h = rows.findIndex((r) => r && r.includes('Posting Date')),
        c = rows[h].indexOf('Posting Date'),
        last = rows
          .slice(h + 1)
          .map((r) => r && r[c])
          .filter((d) => d instanceof Date)
          .sort((a, b) => b - a)[0],
        ym = (d) => d.getFullYear() * 100 + d.getMonth();
      const keep = rows.filter((r, k) => k <= h || !(r && r[c] instanceof Date && ym(r[c]) === ym(last)));
      const nb = XLm.utils.book_new();
      XLm.utils.book_append_sheet(nb, XLm.utils.aoa_to_sheet(keep, { cellDates: true }), wb.SheetNames[0]);
      XLm.writeFile(nb, cAug);
    }
    return { cAug, F1 };
  };
  if (RUN('10b')) {
    head('10b. Data file: create the register, open it next month, update it');
    const SP = path.join(OUT, 'db');
    fs.mkdirSync(SP, { recursive: true });
    const fresh = async () => {
      const c = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
      await c.addInitScript(() => {
        delete window.showSaveFilePicker;
        delete window.showOpenFilePicker;
      });
      const q = await c.newPage();
      q.on('pageerror', (e) => errs.push(e.message));
      q.on('dialog', (d) => d.dismiss());
      await q.goto('file://' + TOOL);
      await q.waitForSelector('#pick', { state: 'attached' });
      return { c, q };
    };
    const openDb = async (q, f) => {
      const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#sDbOpen')]);
      await fc.setFiles(f);
    };
    const buildInto = async (q, f, list) => {
      await q.setInputFiles('#pick', list || files());
      await q.waitForFunction(
        () => /CJI3 loaded/.test(document.querySelector('.stchk') ? document.querySelector('.stchk').textContent : ''),
        null,
        { timeout: 120000 }
      );
      const [d] = await Promise.all([q.waitForEvent('download', { timeout: 240000 }), q.click('#sBuild')]);
      await d.saveAs(f);
      return d.suggestedFilename();
    };
    // month 1: a new data file, build into it
    let { c, q } = await fresh();
    ok('start page asks for a data file (open or create)', (await q.$('#sDbNew')) !== null && (await q.$('#sDbOpen')) !== null);
    const { cAug, F1 } = mkAug(),
      aug = files().map((f) => (f === F1 ? cAug : f));
    await q.click('#sDbNew');
    await q.waitForFunction(() => /_register\.db/.test(document.querySelector('.dbc').textContent));
    const f1 = path.join(SP, 'm1.db');
    ok(
      'the new data file is named after the project (not Project_register.db)',
      /^[A-Z]+_register\.db$/.test(await buildInto(q, f1, aug)) && !/^Project_/.test(await q.evaluate(() => DBF.name))
    );
    await c.close();
    // open it: the build comes from the file; type a code
    ({ c, q } = await fresh());
    await openDb(q, f1);
    await q.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 120000 });
    await q.waitForTimeout(1500);
    eq('opened from the data file: difference 0', await q.evaluate(() => R.diff), 0);
    const k = await q.evaluate(() => __BK[0].items.find((x) => !x.pkg).k);
    await q.evaluate((kk) => {
      __BK[0].items.find((x) => x.k === kk).pkg = 'T77';
      return __DL.save();
    }, k);
    await q.waitForFunction(() => !DBF.busy && !DBF.again);
    const f2 = path.join(SP, 'm1b.db');
    {
      const [d] = await Promise.all([q.waitForEvent('download'), q.click('#hasv [data-dbgo="dl"]')]);
      await d.saveAs(f2);
    }
    await c.close();
    // next month: open the data file, build again – no last report dropped, the codes come from the data file
    ({ c, q } = await fresh());
    await openDb(q, f2);
    await q.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 120000 });
    await settle(q, 1000);
    const f3 = path.join(SP, 'm2.db');
    {
      const [fc] = await Promise.all([q.waitForEvent('filechooser'), more(q).then(() => q.click('#bAdd'))]);
      await fc.setFiles(files());
      await q.waitForFunction(
        () => document.querySelector('#updm [data-upd="go"]') && !document.querySelector('#updm [data-upd="go"]').disabled,
        null,
        { timeout: 120000 }
      );
      const [d] = await Promise.all([q.waitForEvent('download', { timeout: 300000 }), q.click('#updm [data-upd="go"]')]);
      await d.saveAs(f3);
    }
    await c.close(); // next month: Update with new SAP files (this browser downloads the data file)
    ({ c, q } = await fresh());
    await q.setInputFiles('#pick', f3);
    /* a .db chosen with the files opens straight away – no CJI3 needed */ await q.waitForFunction(
      () => document.querySelector('#tabs button'),
      null,
      { timeout: 120000 }
    );
    await q.waitForTimeout(1500);
    eq('two updates in the data file', await q.evaluate(() => dbBuilds().length), 2);
    eq('…after the update: the same to date as the test app (every file)', r2(await q.evaluate(() => R.toDate)), r2(R0.toDate));
    eq(
      "…the new build has last month's code (from the data file)",
      await q.evaluate((kk) => __BK[0].items.find((x) => x.k === kk).pkg, k),
      'T77'
    );
    await q.evaluate(() => __GO('chk'));
    await q.$eval('#side [data-gt="dlog"]', (x) => x.click());
    await settle(q, 800);
    ok(
      'Data log compares with the last update: the CJI3 grew by the month the first file did not have',
      await q.evaluate(() => {
        const t = [...document.querySelectorAll('#dlog .dlcard')].find((c) => /Against the last update/.test(c.textContent));
        if (!t) return false;
        const r = [...t.querySelectorAll('tr')].find((x) => /^CJI3/.test(x.textContent.trim()));
        if (!r) return false;
        const n = [...r.children].map((td) => +td.textContent.replace(/[^0-9.-]/g, ''));
        return n[2] > n[1];
      }),
      await q.$eval('#dlog', (e) => e.textContent.slice(0, 300))
    );
    eq('difference 0', await q.evaluate(() => R.diff), 0);
    await c.close();
    // two last reports at the create (the earlier Material and Subcontractor reports, made in section 8): both are read
    // run as a second part (npm test), section 8 runs at the same time in the main part: wait for its fresh reports there
    const RD = PART ? path.join(ROOT, 'out', 'test', SET) : OUT,
      oi = path.join(RD, 'old_inventory_coding.xlsx'),
      os2 = path.join(RD, 'old_subcontract_coding.xlsx'),
      fresh8 = () => [oi, os2].every((f) => fs.existsSync(f) && (!PART || fs.statSync(f).mtimeMs >= t0));
    for (let w = 0; PART && !fresh8() && w < 300; w++) await new Promise((r) => setTimeout(r, 1000));
    if (fresh8()) {
      ({ c, q } = await fresh());
      await q.click('#sDbNew');
      await q.waitForFunction(() => /_register\.db/.test(document.querySelector('.dbc').textContent));
      await q.setInputFiles('#pick', [...files(), oi, os2]);
      await q.waitForFunction(
        () => /CJI3 loaded/.test(document.querySelector('.stchk') ? document.querySelector('.stchk').textContent : ''),
        null,
        {
          timeout: 120000,
        }
      );
      ok(
        'two last reports are accepted: "codes come back – from 2 reports"',
        /from 2 reports/.test(await q.$eval('.stchk', (e) => e.textContent))
      );
      await Promise.all([q.waitForEvent('download', { timeout: 240000 }), q.click('#sBuild')]);
      await q.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 120000 });
      await q
        .waitForFunction(() => __BK.find((x) => x.id === 'Subcontractor').items.some((i) => i.pkg === 'S.00'), null, { timeout: 30000 })
        .catch(() => {});
      ok(
        '…after the create: the codes of both reports are in (Material S.030, Subcontractor S.00)',
        await q.evaluate(
          () =>
            __BK.find((x) => x.id === 'Material').items.some((i) => i.pkg === 'S.030') &&
            __BK.find((x) => x.id === 'Subcontractor').items.some((i) => i.pkg === 'S.00')
        )
      );
      eq('…difference 0', await q.evaluate(() => R.diff), 0);
      await c.close();
    } else ok('two last reports: the earlier reports of section 8 are there', false);
  }
  const FAKE = () => {
    const fsDb = () =>
      new Promise((res) => {
        const r = indexedDB.open('fakefs', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('f');
        r.onsuccess = () => res(r.result);
      });
    const io = async (mode, fn) => {
      const d = await fsDb();
      return new Promise((res) => {
        const t = d.transaction('f', mode),
          q = fn(t.objectStore('f'));
        t.oncomplete = () => res(q && q.result);
      });
    };
    const H = () => ({
      __fake: 1,
      name: 'Test_register.db',
      kind: 'file',
      queryPermission: async () => (sessionStorage.getItem('fakePerm') === 'granted' ? 'granted' : 'prompt'),
      requestPermission: async () => {
        window.__asked = (window.__asked || 0) + 1;
        sessionStorage.setItem('fakePerm', 'granted');
        return 'granted';
      },
      getFile: async () => new Blob([(await io('readonly', (st) => st.get('file'))) || new Uint8Array()]),
      createWritable: async () => {
        const parts = [];
        return {
          write: async (d) => {
            parts.push(d);
          },
          close: async () => {
            const u = new Uint8Array(await new Blob(parts).arrayBuffer());
            await io('readwrite', (st) => st.put(u, 'file'));
            window.__writes = (window.__writes || 0) + 1;
          },
        };
      },
    });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) {
      return put.call(this, v && v.__fake ? '__FAKEH__' : v, k);
    };
    const g = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result').get;
    Object.defineProperty(IDBRequest.prototype, 'result', {
      get() {
        const v = g.call(this);
        return v === '__FAKEH__' ? H() : v;
      },
    });
    window.showSaveFilePicker = async () => {
      sessionStorage.setItem('fakePerm', 'granted');
      return H();
    };
    window.showOpenFilePicker = async () => {
      sessionStorage.setItem('fakePerm', 'granted');
      return [H()];
    };
  };
  if (RUN('10c')) {
    head('10c. Close the Tool and open it again: it opens at once, the first click reconnects the data file');
    // a stand-in for Chrome's file handles: kept in IndexedDB like the real ones; the permission is forgotten when the browser closes (sessionStorage)
    const dir = path.join(OUT, 'profile');
    fs.rmSync(dir, { recursive: true, force: true });
    const launch = async () => {
      const c = await chromium.launchPersistentContext(dir, { viewport: { width: 1600, height: 900 } });
      await c.addInitScript(() => (window.__ASK_IDLE = 300));
      await c.addInitScript(FAKE);
      const q = c.pages()[0] || (await c.newPage());
      q.on('pageerror', (e) => errs.push(e.message));
      q.on('dialog', (d) => d.dismiss());
      return { c, q };
    };
    let { c, q } = await launch();
    await q.goto('file://' + TOOL);
    await q.waitForSelector('#pick', { state: 'attached' });
    await q.click('#sDbNew');
    await q.waitForFunction(() => /Test_register\.db/.test(document.querySelector('.dbc').textContent));
    await q.setInputFiles('#pick', files());
    await q.waitForFunction(
      () => /CJI3 loaded/.test(document.querySelector('.stchk') ? document.querySelector('.stchk').textContent : ''),
      null,
      { timeout: 120000 }
    );
    await q.click('#sBuild');
    await q.waitForFunction(() => document.querySelector('#tabs button') && typeof DBF !== 'undefined' && DBF.db && DBF.st === 'ok', null, {
      timeout: 240000,
    });
    await q.waitForTimeout(2000);
    ok(
      'after the build the Tool opens from the data file by itself',
      await q.evaluate(
        () =>
          DBF.cur === 1 &&
          /Test_register\.db/.test(document.getElementById('nprj').textContent) &&
          /Saved/.test(document.getElementById('hasv').textContent)
      )
    );
    await q.evaluate(() => __GO('cod'));
    await settle(q, 400);
    {
      const m = await q.$('#asLater');
      if (m) await m.click();
    }
    const iq = await q.$('#tb input[data-f="pkg"]');
    await iq.fill('T55');
    await iq.press('Enter');
    await settle(q, 800);
    {
      const m = await q.$('#asLater');
      if (m) await m.click();
    }
    const k = await q.evaluate(() => __BK.flatMap((b) => b.items).find((x) => x.pkg === 'T55').k);
    await q.waitForFunction(() => !DBF.busy && !DBF.again);
    await c.close();
    // close and open again: no choosing, the build is there at once
    ({ c, q } = await launch());
    const t1 = Date.now();
    await q.goto('file://' + TOOL);
    await q.waitForFunction(() => document.querySelector('#tabs button'), null, { timeout: 60000 });
    ok(
      'opened again: the register is there at once – nothing to choose',
      await q.evaluate(() => document.getElementById('start').style.display === 'none' && !!DBF.pendH),
      `${Date.now() - t1} ms`
    );
    ok('…with your code', (await q.evaluate((kk) => __BK.flatMap((b) => b.items).find((x) => x.k === kk).pkg, k)) === 'T55');
    ok(
      '…the top bar says the first click reconnects the data file',
      /click to reconnect/.test(await q.$eval('#hasv', (e) => e.textContent)),
      await q.$eval('#hasv', (e) => e.textContent)
    );
    await q.mouse.click(700, 400);
    await q.waitForFunction(() => DBF.db && DBF.st === 'ok', null, { timeout: 30000 });
    await settle(q, 800);
    ok(
      'first click: the browser asks once, the data file is connected',
      await q.evaluate(
        () =>
          window.__asked === 1 &&
          /Saved/.test(document.getElementById('hasv').textContent) &&
          /Test_register\.db/.test(document.querySelector('#hasv [title]').title)
      ),
      await q.$eval('#hasv', (e) => e.textContent)
    );
    // 5.434: SAP files › ⇩ Download gives the SAP file back as uploaded, from the data file
    {
      await q.evaluate(() => __GO('chk'));
      await settle(q, 500);
      const [d] = await Promise.all([q.waitForEvent('download'), q.click('#last [data-lgo="dl"][data-k="cji3"]')]);
      ok(
        'SAP files › ⇩ Download gives CJI3 back as uploaded (from the data file)',
        /CJI3/i.test(d.suggestedFilename()),
        d.suggestedFilename()
      );
    }
    const w = await q.evaluate(() => window.__writes || 0);
    await q.evaluate((kk) => {
      __BK.flatMap((b) => b.items).find((x) => x.k === kk).pkg = 'T56';
      return __DL.save();
    }, k);
    await q.waitForFunction(() => !DBF.busy && !DBF.again);
    ok(
      '…and changes go to the file again',
      await q.evaluate((ww) => (window.__writes || 0) > ww && JSON.parse(dbOne('SELECT codes FROM builds WHERE id = 1').codes).at > '', w)
    );
    await more(q).then(() => q.click('#bDb'));
    await settle(q, 300);
    ok(
      'side navigation › Data file: open another, new, download a copy, data log',
      (await q.$$eval('#dbm.on [data-dbm]', (b) => b.map((x) => x.dataset.dbm).join(','))) === 'open,new,copy,log'
    );
    eq('difference 0', await q.evaluate(() => R.diff), 0);
    await c.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  if (RUN('10d')) {
    head('10d. Next month from inside the register: drop only the new files, Update');
    // month 1: a CJI3 to the end of August (the September lines taken out) and one ZINTC1 file; month 2: the full CJI3 and the 2026 ZINTC1
    const { cAug, F1 } = mkAug();
    const zf = [].concat(F.zintc1).map((f) => path.join(DATA, f)),
      first = [cAug, ...files().filter((f) => f !== F1 && (zf.length < 2 || f !== zf[zf.length - 1]))],
      neu = [F1, ...(zf.length > 1 ? [zf[zf.length - 1]] : [])];
    const dir = path.join(OUT, 'profile2');
    fs.rmSync(dir, { recursive: true, force: true });
    const launch = async () => {
      const c = await chromium.launchPersistentContext(dir, { viewport: { width: 1600, height: 900 } });
      await c.addInitScript(() => (window.__ASK_IDLE = 300));
      await c.addInitScript(FAKE);
      const q = c.pages()[0] || (await c.newPage());
      q.on('pageerror', (e) => errs.push(e.message));
      q.on('dialog', (d) => d.dismiss());
      return { c, q };
    };
    let { c, q } = await launch();
    await q.goto('file://' + TOOL);
    await q.waitForSelector('#pick', { state: 'attached' });
    await q.click('#sDbNew');
    await q.waitForFunction(() => /Test_register\.db/.test(document.querySelector('.dbc').textContent));
    await q.setInputFiles('#pick', first);
    await q.waitForFunction(
      () => /CJI3 loaded/.test(document.querySelector('.stchk') ? document.querySelector('.stchk').textContent : ''),
      null,
      { timeout: 120000 }
    );
    await q.click('#sBuild');
    await q.waitForFunction(() => document.querySelector('#tabs button') && typeof DBF !== 'undefined' && DBF.db && DBF.st === 'ok', null, {
      timeout: 240000,
    });
    await q.waitForTimeout(1500);
    const m1 = await q.evaluate(() => ({ cut: __DL.data.META.cut, files: dbBuildFiles(DBF.cur).length }));
    ok('month 1 built into the data file, with its SAP files kept in it', m1.files === first.length, JSON.stringify(m1));
    await q.evaluate(() => __GO('cod'));
    await settle(q, 300);
    {
      const m = await q.$('#asLater');
      if (m) await m.click();
    }
    const iq = await q.$('#tb input[data-f="pkg"]');
    await iq.fill('T66');
    await iq.press('Enter');
    await settle(q, 600);
    {
      const m = await q.$('#asLater');
      if (m) await m.click();
    }
    const k = await q.evaluate(() => __BK.flatMap((b) => b.items).find((x) => x.pkg === 'T66').k);
    await q.waitForFunction(() => !DBF.busy && !DBF.again);
    await q.waitForTimeout(1500);
    // month 2: Add new SAP files…
    const [fc] = await Promise.all([q.waitForEvent('filechooser'), more(q).then(() => q.click('#bAdd'))]);
    await fc.setFiles(neu);
    await q.waitForFunction(() => document.querySelector('#updm [data-upd="go"]'), null, { timeout: 120000 });
    const box = await q.$eval('#updm', (e) => e.textContent);
    ok(
      'one box: what each new file does, what is kept from the data file',
      /Update the register with/.test(box) && /replaces/.test(box) && /Kept from the data file/.test(box),
      box.slice(0, 400)
    );
    {
      // owner 5.44: the new CJI3 is counted against the register – rows read · new · already in (duplicates); the old CJI3
      // (every line in the new one) leaves the data file
      const C = await q.evaluate(() => {
        const o = R.upd.good.find((x) => x.kind === 'cji3'),
          f = R.upd.old.find((x) => x.kind === 'cji3');
        return { ...o.cnt, oldN: f.ids.size, gone: R.upd.repl.has(f.fid), txt: document.getElementById('updm').textContent };
      });
      ok(
        '…the new CJI3 counted: rows read · new · already in the register – ignored as duplicates',
        /[\d,]+ rows read · [\d,]+ new · [\d,]+ already in the register – ignored as duplicates/.test(C.txt) &&
          C.dup + C.chg === C.oldN &&
          C.nw > 0 &&
          C.nw + C.dup + C.chg === C.rows,
        JSON.stringify({ ...C, txt: undefined })
      );
      ok('…the old CJI3 (every line in the new one) leaves the data file', C.gone);
      ok(
        '…the new lines by posting month: their count adds up to the new lines',
        /New by posting month/.test(C.txt) && Object.values(C.byM).reduce((t, m) => t + m.n, 0) === C.nw,
        JSON.stringify(C.byM)
      );
      ok(
        '…a CJI3 that starts after a missing month is warned (the gap months named), none when it follows on',
        await q.evaluate(() => {
          const old = [{ kind: 'cji3', last: '2026-09' }],
            g = __UPD.gap({ kind: 'cji3', first: '2026-12' }, old);
          return (
            g &&
            g.ms.join() === '2026-10,2026-11' &&
            !__UPD.gap({ kind: 'cji3', first: '2026-10' }, old) &&
            !__UPD.gap({ kind: 'cji3', first: '2026-05' }, old) &&
            !/a gap:/.test(document.getElementById('updm').textContent)
          );
        })
      );
      if (process.env.SHOT_DIR) await (await q.$('#updm .ub')).screenshot({ path: path.join(process.env.SHOT_DIR, 'upd_month2.png') });
    }
    await q.click('#updm [data-upd="go"]');
    await q.waitForFunction(() => typeof DBF !== 'undefined' && DBF.db && DBF.cur === 2 && document.querySelector('#tabs button'), null, {
      timeout: 300000,
    });
    await q.waitForTimeout(2000);
    const m2 = await q.evaluate(() => ({
      cut: __DL.data.META.cut,
      diff: R.diff,
      td: R.toDate,
      b: dbBuilds().length,
      roles: dbBuildFiles(DBF.cur)
        .map((f) => f.role)
        .sort()
        .join(','),
    }));
    ok(
      'Update: a new build in the data file, difference 0',
      m2.b === 2 && m2.cut >= m1.cut && Math.abs(m2.diff) < 0.01,
      JSON.stringify(m2)
    );
    eq('…the same to date as building from every file', r2(m2.td), r2(R0.toDate));
    ok(
      '…the history: new files, kept files, the replaced one',
      /new/.test(m2.roles) && /kept/.test(m2.roles) && /replaced/.test(m2.roles),
      m2.roles
    );
    eq('…your code came along', await q.evaluate((kk) => __BK.flatMap((b) => b.items).find((x) => x.k === kk).pkg, k), 'T66');
    await q.evaluate(() => __GO('chk'));
    await q.$eval('#side [data-gt="dlog"]', (x) => x.click());
    await settle(q, 800);
    ok(
      'Data log › Updates: both updates with their SAP files',
      await q.evaluate(
        () => document.querySelectorAll('#dlog .bfs').length === 2 && /replaced/.test(document.getElementById('dlog').textContent)
      )
    );
    // Data: the SAP files as uploaded, from the data file
    await q.evaluate(() => document.getElementById('bDx').click());
    await settle(q, 400);
    const fk = await q.evaluate(() => (__DX.list().find((x) => x.k.startsWith('f:') && /CJI3/.test(x.name)) || {}).k);
    ok('Data lists the SAP files kept in the data file', !!fk);
    if (fk) {
      await q.click(`#data [data-dxt="${fk}"]`);
      await q.waitForFunction(() => document.querySelector('.dxtb'), null, { timeout: 60000 });
      const S = await q.evaluate(() => {
        const T = __DX.T();
        return { cols: T.cols.length, rows: T.rows.length, upd: !!document.querySelector('#dxm [data-dx="upd"]') };
      });
      ok(
        '…a CJI3 opens as uploaded: every column and its rows, with ⇪ Update this file',
        S.cols > 20 && S.rows > 100 && S.upd,
        JSON.stringify(S)
      );
    }
    {
      const [fc2] = await Promise.all([q.waitForEvent('filechooser'), more(q).then(() => q.click('#bAdd'))]);
      await fc2.setFiles([F1]);
      await q.waitForFunction(
        () => document.querySelector('#updm [data-upd]') && /same file/.test(document.getElementById('updm').textContent),
        null,
        { timeout: 120000 }
      );
      ok(
        'the same file again: "same file as in the data file – no change", nothing to update',
        await q.evaluate(
          () =>
            /Nothing new to update/.test(document.getElementById('updm').textContent) &&
            document.querySelector('#updm [data-upd="go"]').disabled
        )
      );
      await q.click('#updm [data-upd="x"]');
    }
    {
      // a part download: the same months, only some WBS → lower than the register: the old CJI3 is kept too, unless "Replace anyway"
      const cPart = path.join(OUT, 'cji3-part.xlsx');
      if (!fs.existsSync(cPart)) {
        const XLm = require('xlsx'),
          wb = XLm.readFile(F1, { cellDates: true }),
          ws = wb.Sheets[wb.SheetNames[0]],
          rows = XLm.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
        const h = rows.findIndex((r) => r && r.includes('Object')),
          c = h >= 0 ? h : rows.findIndex((r) => r && r.includes('Posting Date')),
          w = rows[c].findIndex((x) => /^(Object|WBS element)$/.test(String(x || '')));
        const keep = rows.filter((r, k) => k <= c || !r || String(r[w] || '').length % 2 === 0);
        const nb = XLm.utils.book_new();
        XLm.utils.book_append_sheet(nb, XLm.utils.aoa_to_sheet(keep, { cellDates: true }), wb.SheetNames[0]);
        XLm.writeFile(nb, cPart);
      }
      const [fc3] = await Promise.all([q.waitForEvent('filechooser'), more(q).then(() => q.click('#bAdd'))]);
      await fc3.setFiles([cPart]);
      await q.waitForFunction(() => document.querySelector('#updm [data-upd="go"]'), null, { timeout: 120000 });
      ok(
        'a part CJI3 (fewer WBS, same months): warned with the missing WBS, the old CJI3 kept too',
        await q.evaluate(
          () =>
            /part download/.test(document.getElementById('updm').textContent) &&
            /missing \d+ WBS/.test(document.getElementById('updm').textContent) &&
            R.upd.kept.some((f) => f.kind === 'cji3')
        ),
        await q.$eval('#updm', (e) => e.textContent.slice(0, 300))
      );
      ok(
        '…every line of the part CJI3 is already in the register: 0 new',
        await q.evaluate(() => {
          const o = R.upd.good.find((x) => x.kind === 'cji3');
          return o.cnt.nw === 0 && o.cnt.dup > 0 && /0 new · /.test(document.getElementById('updm').textContent);
        })
      );
      if (process.env.SHOT_DIR) await (await q.$('#updm .ub')).screenshot({ path: path.join(process.env.SHOT_DIR, 'upd_part.png') });
      ok(
        '…a CJI3 of exactly 5,000 rows is warned as maybe cut off by SAP',
        await q.evaluate(() => {
          const o = R.upd.good.find((x) => x.kind === 'cji3'),
            r = o.rows;
          o.rows = 5000;
          __UPD.show();
          const t = /exactly 5,000 rows – SAP may have stopped/.test(document.getElementById('updm').textContent);
          o.rows = r;
          __UPD.show();
          return t && !/exactly 5,000 rows/.test(document.getElementById('updm').textContent);
        })
      );
      ok(
        '…an old CJI3 leaves only when another holds every line; of two alike only one leaves',
        await q.evaluate(() => {
          const m = (a) => new Map(a.map((k) => [k, 1])),
            a = { kind: 'cji3', fid: 1, ids: m(['x', 'y']), lastDate: '2026-01-31' },
            b = { kind: 'cji3', fid: 2, ids: m(['x', 'y', 'z']), lastDate: '2026-02-28' },
            c = { kind: 'cji3', fid: 3, ids: m(['x', 'w']), lastDate: '2026-03-31' },
            d = { kind: 'cji3', fid: 4, ids: m(['x', 'y', 'z']), lastDate: '2026-02-28' };
          const r1 = __UPD.drop([a, b, c], [], new Map()),
            r2 = __UPD.drop([b, d], [], new Map());
          return r1.size === 1 && r1.get(1) === b && r2.size === 1;
        })
      );
      await q.click('#updm [data-upd="force"]');
      await settle(q, 300);
      ok(
        '…Replace anyway replaces it',
        await q.evaluate(
          () => !/part download/.test(document.getElementById('updm').textContent) && !R.upd.kept.some((f) => f.kind === 'cji3')
        )
      );
      await q.click('#updm [data-upd="x"]');
    }
    await c.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // every page of the Tool, one by one, as section 6 opens them: fn(label) runs on each (11–13)
  const eachPage = async (q, fn) => {
    for (const s of await q.evaluate(() => __SECS())) {
      await q.evaluate((x) => __GO(x), s);
      await settle(q, 250);
      const side = await q.$$eval('#side [data-gt]', (x) => [
        ...new Set(x.map((y) => [y.dataset.gt, y.dataset.bk || '', y.dataset.uv || '', y.dataset.sv || ''].join('|'))),
      ]);
      for (const k of side.length ? side : ['']) {
        if (k) {
          const [gt, bk, uv, sv] = k.split('|');
          await q.$eval(
            `#side [data-gt="${gt}"]${bk ? `[data-bk="${bk}"]` : ''}${uv ? `[data-uv="${uv}"]` : ''}${sv ? `[data-sv="${sv}"]` : ''}`,
            (x) => x.click()
          );
          await settle(q, 200);
        }
        await fn(s + (k ? ' › ' + k.split('|').filter(Boolean).join(' · ') : ''));
      }
    }
  };

  if (RUN('11')) {
    head('11. Smaller screens: the top bar and the title row fit, nothing runs off the side (1280 · 1366 · 1440)');
    for (const w of [1280, 1366, 1440]) {
      const { ctx: c, p: q } = await open(APP, { viewport: { width: w, height: 768 } });
      const bad = [];
      for (const m of await q.$$eval('#mods [data-mod]', (x) => x.map((y) => y.dataset.mod))) {
        await q.evaluate((k) => document.querySelector(`#mods [data-mod="${k}"]`).click(), m);
        await settle(q, 400);
        const r = await q.evaluate(() => {
          const bx = (s) => {
              const e = document.querySelector(s);
              return e && e.offsetParent !== null ? e.getBoundingClientRect() : null;
            },
            W = innerWidth,
            out = [],
            mods = [...document.querySelectorAll('#mods [data-mod]')].map((e) => e.getBoundingClientRect()),
            cut = bx('header.top .cut'),
            asv = bx('#hasv .asv'),
            hd = bx('header.top'),
            cmd = bx('#cmdbar'),
            h2 = bx('#phd .r1 h2');
          if (cut && mods.length && Math.max(...mods.map((r) => r.right)) > cut.left + 1) out.push('modules run under the cut date');
          if (cut && asv && cut.right > asv.left + 1) out.push('cut date runs under the save button');
          if (asv && asv.right > W + 1) out.push('save button off the screen');
          if (hd && hd.height > 60) out.push('top bar on two lines (' + Math.round(hd.height) + 'px)');
          if (cmd && cmd.right > W + 1) out.push('Undo / Export / Next off the screen');
          if (cmd && h2 && h2.right > cmd.left + 1) out.push('the buttons cover the page title');
          if (document.documentElement.scrollWidth > W + 1) out.push('the page scrolls sideways');
          return out.join(', ');
        });
        if (r) bad.push(m + ': ' + r);
      }
      ok(`${w}px: every module – nothing overlaps, nothing off the screen`, !bad.length, bad.join(' | '));
      await c.close();
    }
  }

  if (RUN('12')) {
    head('12. A SAP file left out (no ZSCPRG01): every page still opens, the PO register says which file to add');
    const o2 = { ...o };
    delete o2.zscprg01;
    const CACHE2 = path.join(OUT, 'engine-cache-no-zscprg01.json');
    let D2 = null;
    try {
      const c = JSON.parse(fs.readFileSync(CACHE2, 'utf8'));
      if (c.stamp === stamp) D2 = c.D;
    } catch (e) {
      /* no cache yet */
    }
    if (!D2) {
      D2 = toAppData(await prepare(o2), o2);
      fs.writeFileSync(CACHE2, JSON.stringify({ stamp, D: D2 }));
    }
    const APP2 = path.join(OUT, 'test_app_no_zscprg01.html');
    ok('built without ZSCPRG01 (no subcontractor invoice detail)', D2.SUB === null);
    fs.writeFileSync(APP2, require('../tools/build-app').page('const DATA0=' + JSON.stringify(D2) + ';'));
    const { ctx: c, p: q } = await open(APP2),
      e0 = errs.length,
      bad = [];
    eq('no ZSCPRG01: difference to CJI3 = 0', await q.evaluate(() => R.diff), 0);
    await eachPage(q, async (lbl) => {
      const n = errs.length;
      const filled = await q.evaluate(() => {
        const pg = document.querySelector('#pages .page.on');
        return pg ? pg.innerText.trim().length : 0;
      });
      if (errs.length > n || filled <= 20) bad.push(lbl + (errs.length > n ? ': ' + errs.slice(n).join(' | ') : ': empty page'));
    });
    ok('no ZSCPRG01: every page opens with no error and is not empty', !bad.length, bad.slice(0, 5).join(' || '));
    await navClick(q, '#nrep [data-ngo="sub:reg"]');
    await settle(q, 400);
    ok(
      'no ZSCPRG01: PO register shows "Load ZSCPRG01 …" with the Update button – not the last page’s table',
      await q.evaluate(
        () =>
          !document.getElementById('tblnone').hidden &&
          document.getElementById('wrap').hidden &&
          /Load ZSCPRG01/.test(document.getElementById('tblnone').textContent) &&
          !!document.querySelector('#tblnone [data-subupd]')
      )
    );
    ok('no ZSCPRG01: no JavaScript error', errs.length === e0, errs.slice(e0, e0 + 3).join(' | '));
    errs.splice(e0); // reported here once, not again under Page errors
    await c.close();
  }

  if (RUN('13')) {
    head('13. Accessibility: every button, link and box has a name; the top bar works by keyboard');
    const { ctx: c, p: q } = await open(APP, { viewport: { width: 1440, height: 900 } });
    {
      // the ⚙ in the top bar opens Settings (5.344, named Settings in 5.38) and shows it is open
      await q.focus('#hSet');
      await q.keyboard.press('Enter');
      await settle(q, 600);
      const g = await q.evaluate(() => ({
        sec: __SEC(),
        on: document.getElementById('hSet').classList.contains('on'),
        cur: document.getElementById('hSet').getAttribute('aria-current'),
        name: document.getElementById('hSet').getAttribute('aria-label'),
      }));
      ok(
        '⚙ in the top bar (by keyboard) opens Settings, marked as open',
        g.sec === 'more' && g.on && g.cur === 'page' && /^Settings$/.test(g.name),
        JSON.stringify(g)
      );
      await q.evaluate(() => document.querySelector('[data-mod="act"]').click());
      await settle(q, 600);
      ok(
        '…and is no longer marked once another page is open',
        !(await q.evaluate(() => document.getElementById('hSet').classList.contains('on')))
      );
      await q.evaluate(() => __GO('chk'));
      await settle(q, 600);
      const w = await q.evaluate(() => ({
        bar: !!document.querySelector('.cwhy'),
        t: document.querySelector('[data-mod="data"] b').getAttribute('aria-label'),
      }));
      ok(
        'Update: no "Why Update is red" line when all is fine; the Data badge says why it is green',
        !w.bar && /ties to CJI3/.test(w.t || ''),
        JSON.stringify(w)
      );
    }
    const noName = new Map(),
      noAlt = new Set();
    await eachPage(q, async (lbl) => {
      const r = await q.evaluate(() => {
        const vis = (e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden',
          nm = (e) =>
            (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim() ||
            (e.querySelector('img[alt]') || {}).alt ||
            '';
        const bad = [...document.querySelectorAll('button,[role=button],a,select,input:not([type=hidden]),textarea')]
          .filter(vis)
          .filter((e) =>
            /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)
              ? !(e.labels && e.labels.length) &&
                !e.getAttribute('aria-label') &&
                !e.getAttribute('title') &&
                !e.getAttribute('placeholder')
              : !nm(e)
          )
          .map((e) =>
            e.outerHTML
              .replace(/="[^"]*"/g, '')
              .replace(/>[\s\S]*$/, '>')
              .slice(0, 70)
          );
        const img = [...document.querySelectorAll('img')].filter(vis).filter((i) => !i.hasAttribute('alt')).length;
        return { bad: [...new Set(bad)], img };
      });
      r.bad.forEach((b) => noName.has(b) || noName.set(b, lbl));
      if (r.img) noAlt.add(lbl);
    });
    ok(
      'every visible button, link, box and list on every page has a name (text, aria-label or title)',
      !noName.size,
      [...noName]
        .slice(0, 6)
        .map(([b, l]) => `${l}: ${b}`)
        .join(' | ')
    );
    ok('every picture has alt text', !noAlt.size, [...noAlt].slice(0, 5).join(' | '));
    const kb = await q.evaluate(() => {
      const a = document.querySelector('#hasv .asv'),
        u = document.getElementById('bUndo'),
        r = document.getElementById('bRedo');
      return {
        save: !a || a.tagName === 'BUTTON' || a.hasAttribute('href') || a.tabIndex >= 0,
        saveName: !a || !!(a.getAttribute('aria-label') || a.textContent.trim()),
        icons: !!(u.getAttribute('aria-label') && r.getAttribute('aria-label')),
      };
    });
    ok('the save warning in the top bar can be reached with Tab and has a name', kb.save && kb.saveName, JSON.stringify(kb));
    ok('icon-only Undo / Redo have a spoken name', kb.icons);
    {
      // contrast (information, not a failure yet): visible text under 4.5 : 1 on the Summary
      await q.evaluate(() => __GO('dash'));
      await settle(q, 400);
      const low = await q.evaluate(() => {
        const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number),
          lum = ([r, g, b]) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          },
          bgOf = (e) => {
            for (; e; e = e.parentElement) {
              const c = rgb(getComputedStyle(e).backgroundColor);
              if (c.length && (c.length < 4 || c[3] > 0.5)) return c;
            }
            return [255, 255, 255];
          };
        const seen = new Set();
        let n = 0,
          all = 0;
        for (const e of document.querySelectorAll('#pages .page.on *, #phrow *')) {
          if (!e.offsetParent || ![...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())) continue;
          all++;
          const a = lum(rgb(getComputedStyle(e).color)),
            b = lum(bgOf(e)),
            cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (cr < 4.5) {
            n++;
            seen.add(getComputedStyle(e).color);
          }
        }
        return { n, all, colours: [...seen].slice(0, 6) };
      });
      console.log(
        `  i  contrast (information): ${low.n} of ${low.all} text pieces on the Summary are under 4.5 : 1 – ${low.colours.join(', ')}`
      );
    }
    await c.close();
  }
  // the Cost Register's own screen: one month, a coded source file back, the register – then the next month from that file
  if (RUN('14') && SET === 'sbay') {
    head('14. Cost Register: the five steps, a coded file back, the next month from last month’s Cost Register');
    const XLSX = require('xlsx'),
      ExcelJS = require('exceljs'),
      { readCji3 } = require('../src/cji3'),
      { readTeamFile } = require('../src/teamread'),
      { historyLines } = require('../src/history');
    const MDIR = path.join(OUT, 'month'),
      tool = path.join(MDIR, 'register.html'),
      full = path.join(DATA, F.cji3),
      others = Object.entries(F)
        .filter(([k]) => k !== 'cji3')
        .flatMap(([, v]) => [].concat(v))
        .map((f) => path.join(DATA, f));
    fs.mkdirSync(MDIR, { recursive: true });
    fs.writeFileSync(tool, require('../tools/build-app').page(null, { register: true }));
    // the CJI3 cut in two as it is downloaded: up to a month, then from that month to the end (the month is in both)
    const all = readCji3([full]).lines,
      months = [...new Set(all.map((l) => l.ym).filter(Boolean))].sort(),
      mid = months[months.length - 3],
      wb = XLSX.readFile(full, { cellDates: true }),
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }),
      hr = rows.findIndex((r) => r.includes('Document Number')),
      dc = rows[hr].indexOf('Posting Date'),
      ymOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const cut = (name, keep) => {
      const out = XLSX.utils.book_new(),
        file = path.join(MDIR, name);
      XLSX.utils.book_append_sheet(
        out,
        XLSX.utils.aoa_to_sheet(
          rows.filter((r, i) => i <= hr || !(r[dc] instanceof Date) || keep(ymOf(r[dc]))),
          { cellDates: true }
        ),
        'Sheet1'
      );
      XLSX.writeFile(out, file);
      return file;
    };
    const first = cut('cji3_first.xlsx', (m) => m <= mid),
      later = cut('cji3_later.xlsx', (m) => m >= mid);
    const start = async () => {
      const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true }),
        q = await c.newPage();
      q.on('pageerror', (e) => errs.push('month: ' + e.message));
      q.on('dialog', (d) => d.accept());
      await q.goto('file://' + tool);
      await q.waitForSelector('#pick', { state: 'attached', timeout: 60000 });
      return { c, q };
    };
    const build = async (q, list) => {
      await q.setInputFiles('#pick', list);
      await q.waitForFunction(() => /CJI3 loaded/.test((document.querySelector('.stchk') || {}).textContent || ''), null, {
        timeout: 200000,
      });
      const chk = await q.$eval('.stchk', (e) => e.textContent);
      await q.click('#sBuild');
      await q.waitForSelector('#crFoot', { timeout: 250000 });
      await settle(q, 5000);
      return chk;
    };
    const save = async (q, sel, name) => {
      const [d] = await Promise.all([q.waitForEvent('download', { timeout: 250000 }), q.click(sel)]);
      const f = path.join(MDIR, name);
      await d.saveAs(f);
      return f;
    };
    const foot = (q) => q.$eval('#crFoot', (e) => e.innerText);
    const step = async (q, to) => {
      await q.click(`#crSteps [data-to="${to}"]`);
      await settle(q, 1200);
    };
    const seen = (q) => q.evaluate(() => (document.body.innerText.match(/\bteams?\b|data file/gi) || []).join(', '));
    const zz = (f) =>
      Object.values(readTeamFile({ name: 'x.xlsx', data: fs.readFileSync(f) }).codes)
        .flatMap((m) => Object.values(m))
        .map((x) => x.pkg)
        .filter((x) => /^ZZ/.test(x || ''))
        .sort()
        .join();

    const one = await start();
    eq('start page: no “team” and no data file in sight', await seen(one.q), '');
    await build(one.q, [first, ...others]);
    ok('month one: difference to CJI3 is 0', /Difference to CJI3: 0 ✓/.test(await foot(one.q)), await foot(one.q));
    eq('month one: no “team” and no data file in sight', await seen(one.q), '');
    eq(
      'five steps in order, Split open after the files',
      await one.q.$$eval('#crSteps [data-to]', (e) => e.map((x) => x.dataset.to + (x.classList.contains('on') ? '*' : ''))),
      ['tfiles', 'tsplit*', 'tadj', 'tout', 'tback']
    );
    {
      // New project, then Cancel: the step bar must still follow (the start screen once reused its ids)
      await one.q.click('#crHead [data-cr="new"]');
      await one.q.click('#sCancel');
      await step(one.q, 'tadj');
      eq('after New project › Cancel the step bar still follows', await one.q.$eval('body > #crSteps .on', (e) => e.dataset.to), 'tadj');
      await step(one.q, 'tsplit');
      // Save Page As keeps the screen as it was: the saved copy has to start clean
      const sv = await start(),
        copy = path.join(MDIR, 'saved_start.html'),
        copy2 = path.join(MDIR, 'saved_open.html'),
        reopen = async (to, ready) => {
          fs.writeFileSync(to, await sv.q.content());
          await sv.q.goto('file://' + to);
          await sv.q.waitForSelector(ready, { state: 'attached', timeout: 120000 });
          await settle(sv.q, 3000);
        },
        heads = () =>
          sv.q.evaluate(() => [document.querySelectorAll('#crHead').length, document.querySelectorAll('body > #crSteps').length]);
      await reopen(copy, '#pick');
      await build(sv.q, [first, ...others]);
      eq('a copy saved from the start screen creates and opens the register', await heads(), [1, 1]);
      // Chromium keeps one store for all files, so this copy opens the register at once
      await reopen(copy2, '#crFoot');
      eq('a copy saved with the register open: one header, one step bar', await heads(), [1, 1]);
      await sv.c.close();
    }
    const bands = () =>
        one.q.$$eval('#rul .crsplit tr.gh:not(.tot)', (x) =>
          x.map((r) => r.querySelector('b').innerText + ' ' + r.lastElementChild.innerText)
        ),
      totalRow = () => one.q.$eval('#rul .crsplit tr.tot td:last-child', (e) => e.innerText),
      sum = (b) => b.slice(0, 5).reduce((t, x) => t + (Number(x.split(' ').pop().replace(/,/g, '')) || 0), 0),
      goes = (g) => one.q.$eval(`#rul select[data-crto="${g}"]`, (e) => e.value),
      noBucket = () => one.q.evaluate(() => /bucket(?!s \/Bobcat)/i.test(document.querySelector('#rul').innerText));
    const b0 = await bands(),
      t0r = await totalRow();
    eq(
      'Split: one band per Excel file, in order',
      b0.slice(0, 5).map((x) => x.replace(/ [^ ]*$/, '')),
      ['Material', 'Subcontractors', 'G&A', 'Orders', 'Assets']
    );
    ok(
      '…their totals add to the cost to date in the footer',
      (await foot(one.q)).includes(t0r) && Math.abs(sum(b0) - Number(t0r.replace(/,/g, ''))) <= 2,
      t0r + ' ' + b0
    );
    eq('…a GL shows the file it goes to', await goes('30201100'), 'material');
    ok('…no “bucket” on the screen', !(await noBucket()));
    // a GL to another file (the register is split again), then ↺ back to the built-in rule
    const again = async (act) => {
      await Promise.all([one.q.waitForEvent('load', { timeout: 250000 }), act()]);
      await one.q.waitForSelector('#rul .crsplit', { timeout: 250000 });
      await settle(one.q, 5000);
    };
    await again(() => one.q.selectOption('#rul select[data-crto="30101500"]', 'ga'));
    eq('…“Goes to” moves the GL to that file', await goes('30101500'), 'ga');
    ok('…the total and the difference stay', (await totalRow()) === t0r && /0 ✓/.test(await foot(one.q)), await totalRow());
    await again(() => one.q.click('#rul [data-crback="30101500"]'));
    eq('…↺ brings the five files back as they were', await bands(), b0);
    for (const t of ['rules:d', 'rules:w', 'rules:s', 'rules:y']) {
      await one.q.click(`#crTabs [data-to="${t}"]`);
      await settle(one.q, 800);
      ok(`…no “bucket” on ${t}`, !(await noBucket()));
    }
    await one.q.click('#crTabs [data-to="rules:d"]');
    await settle(one.q, 800);
    ok('the Document types tab opens the document types', (await one.q.$$('#rul select[data-mrdb]')).length > 0);
    await step(one.q, 'tadj');
    const before = await foot(one.q);
    await one.q.click('#last [data-adla="c"]');
    await settle(one.q, 1000);
    ok('Adjust: a row opens with its invoices to tick', (await one.q.$$('#last [data-adln^="c|"]')).length > 0);
    await one.q.click('#last [data-adld="c:cut"]');
    await settle(one.q, 2000);
    const added = await foot(one.q);
    ok('Adjust: ticking all approved invoices adds them, difference to CJI3 stays 0', added !== before && /0 ✓/.test(added), added);
    await one.q.click('#last [data-adld="c:out"]');
    await settle(one.q, 2000);
    eq('Adjust: “Don’t add this month” brings the cost back', await foot(one.q), before);
    await step(one.q, 'tout');
    eq('previous years: off, and nothing to roll in one year of data', await one.q.$eval('.mxroll input', (e) => [e.checked, e.disabled]), [
      false,
      true,
    ]);
    ok(
      'Excel files: the Summary (Cost Register) has its own row and downloads',
      /Summary · SBAY Cost Register /.test(await one.q.$eval('#last tr.cr-sum', (e) => e.innerText))
    );
    const sumBook = XLSX.readFile(await save(one.q, '#last tr.cr-sum [data-mc="report"]', 'summary.xlsx'));
    eq('…and its first sheet is the Summary', sumBook.SheetNames[0], 'Summary');
    await settle(one.q, 1500);
    // codes typed on the Coding sheet of a source file, as the people do
    const blank = await save(one.q, '[data-mc="dl"][data-f="subs"]', 'subs.xlsx'),
      coded = path.join(MDIR, 'subs_coded.xlsx'),
      book = new ExcelJS.Workbook();
    await book.xlsx.readFile(blank);
    const ws = book.getWorksheet('Coding');
    let top = 0,
      col = 0;
    ws.eachRow((row, n) => {
      if (!top)
        row.eachCell((c, j) => {
          if (String(c.value).trim() === 'PKG') [top, col] = [n, j];
        });
    });
    const typed = ['ZZ-01', 'ZZ-02', 'ZZ-03'];
    for (let r = top + 1, k = 0; r <= ws.rowCount && k < typed.length; r++) {
      const row = ws.getRow(r);
      if (!row.getCell(col).formula && row.values.some((v) => typeof v === 'string')) row.getCell(col).value = typed[k++];
    }
    await book.xlsx.writeFile(coded);
    await step(one.q, 'tback');
    await one.q.setInputFiles('#mxin', coded);
    await one.q.waitForSelector('.mxmsg', { timeout: 100000 });
    await settle(one.q, 3000);
    const report = await save(one.q, '[data-mc="report"]', 'report.xlsx');
    // the next CJI3 added on the same computer keeps the earlier months: the start page says so, with no warning
    await step(one.q, 'tfiles');
    const [chooser] = await Promise.all([one.q.waitForEvent('filechooser'), one.q.click('#last [data-cr="add"]')]);
    await chooser.setFiles([later]);
    // the kept files show first; the line about months comes once the new CJI3 is read
    await one.q.waitForFunction(() => /is kept|only the months/.test((document.querySelector('.stchk') || {}).textContent || ''), null, {
      timeout: 200000,
    });
    const added2 = await one.q.$eval('.stchk', (e) => e.textContent);
    ok(
      'new CJI3 on the same computer: the earlier one is kept, no “only the months” warning',
      /is kept/.test(added2) && !/only the months/.test(added2),
      added2
    );
    await one.c.close();
    const two = await start(),
      chk = await build(two.q, [report, later, ...others]);
    ok('month two: last month’s Cost Register is recognised', /Last Cost Register: the history and the codes/.test(chk), chk);
    ok('month two: difference to CJI3 is 0', /Difference to CJI3: 0 ✓/.test(await foot(two.q)), await foot(two.q));
    await step(two.q, 'tout');
    eq(
      'month two: the codes come back with no source file',
      zz(await save(two.q, '[data-mc="dl"][data-f="subs"]', 'subs_2.xlsx')),
      typed.join()
    );
    await step(two.q, 'tback');
    const hist = historyLines(XLSX.readFile(await save(two.q, '[data-mc="report"]', 'report_2.xlsx')));
    eq(
      'month two: the Cost Register holds every CJI3 line once',
      [hist.length, new Set(hist.map((l) => l.id)).size],
      [all.length, all.length]
    );
    eq('month two: the same total as the full CJI3', r2(hist.reduce((s, l) => s + l.amt, 0)), r2(all.reduce((s, l) => s + l.amt, 0)));
    // ---- every other button of the Cost Register (owner, 27 Dec 2026: “does it cover the download button, upload…?”)
    const q = two.q,
      names = (f) => XLSX.readFile(f, { bookSheets: true }).SheetNames,
      click = async (sel, ms) => {
        await q.click(sel);
        await settle(q, ms || 1500);
      };
    await step(q, 'tout');
    for (const id of ['material', 'subs', 'ga', 'orders', 'assets']) {
      const f = await save(q, `#last [data-mc="dl"][data-f="${id}"]`, `dl_${id}.xlsx`);
      ok(`button: Download ${id} gives its Excel file`, names(f).length > 1, names(f).join());
      await settle(q, 1500);
    }
    const zip = await save(q, '#last [data-mc="dlall"]', 'all.zip'),
      inZip = require('child_process').execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
    ok(
      'button: Download all (ZIP) holds the five source files and the Cost Register',
      inZip.length === 6 &&
        ['Material', 'Subcontractors', 'G&A', 'Orders', 'Assets', 'Cost Register'].every((n) => inZip.some((x) => x.includes(n))),
      inZip.join(' · ')
    );
    await settle(q, 2000);
    // the Indirect list is edited on its page: DC- Caravans & cont sits on SP-01; move it, then reset
    await q.evaluate(() => window.__MOD.go('rules:i'));
    await settle(q, 1500);
    const at = () => q.$$eval('#rul .mrind [data-mrx$="|30602400"]', (x) => x.map((u) => u.dataset.mrx.split('|')[0]).join());
    eq('Indirect: DC- Caravans & cont is under SP-01', await at(), 'SP-01');
    await click('#rul [data-mrp="SP-02"]');
    await q.fill('#rul [data-mrin]', '30602400');
    await q.press('#rul [data-mrin]', 'Enter');
    await settle(q, 2000);
    eq('button: + GL moves it to another cost element', await at(), 'SP-02');
    const gaFile = await (async () => {
      await step(q, 'tout');
      return save(q, '#last [data-mc="dl"][data-f="ga"]', 'dl_ga_moved.xlsx');
    })();
    ok(
      '…and the G&A file carries the change on its Mapping sheet',
      XLSX.utils
        .sheet_to_json(XLSX.readFile(gaFile).Sheets.Mapping, { header: 1 })
        .some((r) => r.join('|').includes('30602400') && r.join('|').includes('SP-02'))
    );
    await settle(q, 2000);
    await q.evaluate(() => window.__MOD.go('rules:i'));
    await settle(q, 1500);
    await click('#rul [data-mrx="SP-02|30602400"]');
    eq('button: ✕ takes it off', await at(), '');
    await click('#rul [data-mra="indreset"]');
    eq('button: Reset to built-in puts it back', await at(), 'SP-01');
    await step(q, 'tsplit');
    const map = await save(q, '#rul [data-mra="xl"]', 'mapping.xlsx');
    eq('button: Export this table (Split)', names(map), ['GL list', 'File rules', 'Indirect rules']);
    ok(
      '…its GL list has the This month column too',
      XLSX.utils
        .sheet_to_json(XLSX.readFile(map).Sheets['GL list'], { header: 1 })[2]
        .some((h) => /^This month · [A-Z][a-z]{2}-\d\d$/.test(h))
    );
    // Split › Orbit: the same figures as the table, as circles
    const amounts = (sel, name, amt) =>
      q.$$eval(
        sel,
        (x, [name, amt]) => x.map((r) => r.querySelector(name).innerText.trim() + ' ' + r.querySelector(amt).innerText.trim()).sort(),
        [name, amt]
      );
    const inTable = (await amounts('#rul .crsplit tr.gh:not(.tot)', 'b', 'td:last-child')).filter((t) => !/^Revenue/.test(t)); // not cost, so not in the orbit
    await click('#rul [data-orbv="orbit"]');
    const inOrbit = await amounts('#rul .orbrow.h', 'span', 'b');
    ok(
      'Orbit: each file shows the same total as its band on the table',
      inTable.every((t) => inOrbit.includes(t.replace(/ -$/, ' 0'))) && inTable.length === 5,
      inTable.join(' | ') + ' / ' + inOrbit.join(' | ')
    );
    ok(
      'Orbit: the middle shows the difference to CJI3 as 0',
      /difference 0 ✓/.test(await q.$eval('#rul .orb .orbdiff', (e) => e.textContent))
    );
    ok(
      'Split table: a This month column, the same figures as the orbit’s month column',
      await (async () => {
        const o = await q.$$eval('#rul .orbrow.h em', (x) => x.reduce((s, e) => s + +e.innerText.replace(/,/g, ''), 0));
        await click('#rul [data-orbv="table"]');
        const t = await q.$$eval('#rul .crsplit tr.gh:not(.tot)', (x) =>
          x
            .filter((r) => !/^.?Revenue/.test(r.innerText))
            .reduce((s, r) => s + (+r.querySelector('td.mo').innerText.replace(/,/g, '') || 0), 0)
        );
        await click('#rul [data-orbv="orbit"]');
        return o > 0 && Math.abs(o - t) <= 3;
      })()
    );
    const num = (t) => +t.replace(/,/g, '') || 0;
    const orbSum = () => q.$$eval('#rul .orbrow b', (x) => x.reduce((s, b) => s + +b.innerText.replace(/,/g, ''), 0));
    const firstRow = async () => num(await q.$eval('#rul .orbrow b', (e) => e.innerText));
    const near = (x, y) => Math.abs(x - y) <= 20;
    const shut = () => q.evaluate(() => document.getElementById('drawer').classList.remove('open', 'wide'));
    const whole = (await q.$$eval('#rul .orbrow.h b', (x) => x.map((e) => e.innerText))).reduce((s, v) => s + num(v), 0);
    // every split of the whole project adds up to it, and so does what is inside its biggest value
    for (const d of ['gl', 'type', 'wbs', 'month', 'ind']) {
      await click('#rul .orbtop [data-orbf=""]');
      await click(`#rul [data-orbby="${d}"]`);
      const all = await orbSum();
      const rows = await q.$$eval('#rul .orbrow b', (x) => x.map((e) => +e.innerText.replace(/,/g, '')));
      const big = rows.indexOf(Math.max(...rows));
      await q.$$eval('#rul .orbrow', (x, i) => x[i].click(), big);
      await settle(q, 900);
      const inside = await orbSum();
      ok(
        `Orbit: split by ${d} adds up to the project, and its biggest value to what is inside`,
        near(all, whole) && near(inside, rows[big]),
        `${all} vs ${whole} · inside ${inside} vs ${rows[big]}`
      );
      await click('#rul .orbpath [data-orbup="-2"]');
    }
    await click('#rul .orbtop [data-orbf="subs"]');
    await click('#rul [data-orbby="sup"]');
    const sup = await q.$$eval('#rul .orbrow span', (x) => x.map((e) => e.innerText));
    ok(
      'Orbit: inside Subcontractors, by supplier, every one is named',
      sup.length > 3 && !sup.includes('Supplier not named'),
      sup.slice(0, 5).join()
    );
    const oneSup = await firstRow();
    await click('#rul .orbrow');
    ok('Orbit: a supplier opens into its months', near(await orbSum(), oneSup), (await orbSum()) + ' vs ' + oneSup);
    await click('#rul .orbseelines');
    ok('button: See the lines opens the CJI3 lines', /CJI3 lines/.test(await q.$eval('#dSub', (e) => e.textContent)));
    await q.keyboard.press('Escape');
    await shut();
    await q.focus('#rul canvas.orbsky');
    await q.keyboard.press('Enter');
    await settle(q, 800);
    ok(
      'Orbit: Enter on the picture opens the middle’s lines',
      await q.evaluate(() => document.getElementById('drawer').classList.contains('open'))
    );
    await shut();
    {
      // Material by group: division › group › material, the amounts add up on the way down
      await click('#rul .orbtop [data-orbf="material"]');
      await click('#rul [data-orbby="group"]');
      const divisions = await orbSum(),
        top = await firstRow();
      await click('#rul .orbrow.go');
      ok('Orbit: a material division opens its groups, adding up to it', near(await orbSum(), top), (await orbSum()) + ' vs ' + top);
      const g = await firstRow();
      await click('#rul .orbrow.go');
      ok('Orbit: a group opens its materials, adding up to it', near(await orbSum(), g), (await orbSum()) + ' vs ' + g);
      await click('#rul .orbpath [data-orbup="-1"]');
      eq('button: the path on top goes back to the divisions', await orbSum(), divisions);
    }
    await click('#rul .orbtop [data-orbf=""]');
    await click('#rul [data-orbby="file"]');
    {
      // This month: the orbit of the cut month only; its total is the month column of the to-date view
      const cols = async (sel) => (await q.$$eval(sel, (x) => x.map((e) => e.innerText))).map(num);
      const month = (await cols('#rul .orbrow.h em')).reduce((s, v) => s + v, 0);
      await click('#rul [data-orbm="1"]');
      const only = (await cols('#rul .orbrow.h b')).reduce((s, v) => s + v, 0);
      ok('Orbit: This month shows the same total as the month column', month > 0 && near(month, only), month + ' vs ' + only);
      await click('#rul .orbtop [data-orbf="material"]');
      await click('#rul .orbseelines');
      ok(
        'Orbit: the lines it opens in This month are that month’s',
        /[A-Z][a-z]{2}-\d\d$/.test((await q.$eval('#dTitle', (e) => e.textContent)).trim())
      );
      await shut();
      await click('#rul .orbtop [data-orbf=""]');
      await click('#rul [data-orbm=""]');
    }
    {
      // the picture itself: a canvas you turn, zoom and click; levels in any order, like a pivot
      const pts = () => q.$eval('#rul canvas.orbsky', (c) => c.orbPoints());
      const boxOf = async () => (await q.$('#rul canvas.orbsky')).boundingBox();
      const spot = async (pick) => {
        const b = await boxOf(),
          p = (await pts()).find(pick);
        return { p, x: b.x + p.x, y: b.y + p.y };
      };
      const txt = (sel) => q.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());
      await settle(q, 900);
      const before = await pts();
      let b = await boxOf();
      await q.mouse.move(b.x + 60, b.y + b.height - 90);
      await q.mouse.down();
      await q.mouse.move(b.x + 260, b.y + b.height - 60, { steps: 8 });
      await q.mouse.up();
      await settle(q, 300);
      const turned = await pts();
      const moved = before.filter((p) => {
        const n = turned.find((o) => o.name === p.name && o.kind === p.kind);
        return n && Math.hypot(n.x - p.x, n.y - p.y) > 15;
      }).length;
      ok('Orbit: dragging turns the picture', before.length > 8 && moved > before.length / 2, moved + ' of ' + before.length);
      await q.mouse.wheel(0, -400);
      await settle(q, 300);
      const zoomed = await txt('#rul .orbpct');
      await click('#rul [data-orbt="reset"]');
      ok('Orbit: the wheel zooms, ⌖ puts it back', parseInt(zoomed) > 100 && (await txt('#rul .orbpct')) === '100%', zoomed);
      // month › material group › material, then drop the month and keep the rest
      await click('#rul [data-orbby="month"]');
      const oct = num(await q.$eval('#rul .orbrow.go >> nth=-1', (e) => e.querySelector('b').innerText));
      await click('#rul .orbrow.go >> nth=-1');
      await click('#rul [data-orbby="group"]');
      const rows = await q.$$eval('#rul .orbrow', (x) => x.map((e) => e.innerText));
      ok(
        'Orbit: a month splits by material group, the other files as one value, adding up to the month',
        near(await orbSum(), oct) && rows.some((r) => /^No material/.test(r)) && rows.length > 3,
        (await orbSum()) + ' vs ' + oct
      );
      await settle(q, 900);
      const c = await spot((p) => p.kind === 'item' && !/^No /.test(p.name));
      await q.mouse.click(c.x, c.y);
      await settle(q, 900);
      ok('Orbit: a circle on the picture opens it', (await txt('#rul .orbpath')).includes(c.p.name), await txt('#rul .orbpath'));
      const inMonth = await orbSum();
      await click('#rul .orbpath .orbdrop >> nth=0');
      ok(
        'button: ✕ on the path drops that level and keeps the others',
        (await txt('#rul .orbpath')).includes(c.p.name) && (await orbSum()) >= inMonth && (await q.$$('#rul .orbpath .crumb')).length === 1
      );
      // many values: pages, show all, search
      await click('#rul .orbpath [data-orbup="-2"]');
      await click('#rul .orbtop [data-orbf="material"]');
      await click('#rul [data-orbby="item"]');
      const n = (await txt('#rul .orbpager')).match(/of ([\d,]+)/);
      const first = (await pts()).filter((p) => p.kind === 'item').map((p) => p.name);
      await click('#rul [data-orbp="next"]');
      const second = (await pts()).filter((p) => p.kind === 'item').map((p) => p.name);
      ok(
        'button: › turns to the next page of values',
        first.length === 10 && !second.some((x) => first.includes(x)),
        first.length + ' / ' + second.length
      );
      await click('#rul [data-orbp="all"]');
      ok('button: Show all draws every value', !!n && (await pts()).filter((p) => p.kind === 'item').length === num(n[1]), n && n[1]);
      await q.fill('#rul .orbq', 'no such thing');
      await settle(q, 400);
      ok('Orbit: the search box narrows the list and the picture', (await q.$$('#rul .orbrow')).length === 0 && (await pts()).length === 1);
      // compare two suppliers month by month
      await click('#rul .orbtop [data-orbf="subs"]');
      await click('#rul [data-orbk]');
      await click('#rul .orbrow >> nth=0');
      await click('#rul .orbrow >> nth=1');
      const tot = (await q.$$eval('#rul .orbcmp tr.tot td', (x) => x.map((e) => e.innerText))).slice(1).map(num);
      const amt = (await q.$$eval('#rul .orbrow b', (x) => x.slice(0, 2).map((e) => e.innerText))).map(num);
      ok(
        'button: Compare puts two values side by side by month',
        tot.length === 2 && near(tot[0], amt[0]) && near(tot[1], amt[1]),
        tot + ' vs ' + amt
      );
      await click('#rul [data-orbk]');
      await click('#rul [data-orbt="full"]');
      const big = await q.$eval('#rul .orb', (e) => e.getBoundingClientRect().width >= window.innerWidth - 20);
      await click('#rul [data-orbt="full"]');
      ok('button: full screen, and back', big && !(await q.$('#rul .orb.full')));
      await click('#rul .orbtop [data-orbf=""]');
    }
    await click('#rul [data-orbv="table"]');
    ok('button: Table brings the table back', (await q.$$('#rul .crsplit')).length === 1 && !(await q.$('#rul .orb')));
    await click('#crHead [data-ug="open"]');
    ok('button: Guide opens with its pages', (await q.$$('#ug section')).length === 4);
    await click('#ug [data-ug="x"]');
    ok('…and closes', await q.evaluate(() => !document.querySelector('#ug') || !document.querySelector('#ug').getClientRects().length));
    await step(q, 'tadj');
    const base = await foot(q);
    await click('#last [data-adld="o:cut"]', 2000);
    const withOrders = await foot(q);
    ok('button: Tick all orders adds them, difference 0', withOrders !== base && /0 ✓/.test(withOrders), withOrders);
    await click('#bUndo', 2000);
    eq('button: Undo takes them out', await foot(q), base);
    await click('#bRedo', 2000);
    eq('button: Redo brings them back', await foot(q), withOrders);
    await click('#last [data-adld="o:out"]', 2000);
    await click('#last [data-adld="cd:in"]', 2000);
    const cd = await foot(q);
    ok('button: client deductions Count as cost, difference 0', cd !== base && /0 ✓/.test(cd), cd);
    await click('#last [data-adld="cd:out"]', 2000);
    eq('…Leave with the revenue brings the cost back', await foot(q), base);
    const pagesLinks = await q.$$eval('#last [data-adlgo]', (x) => [...new Set(x.map((e) => e.dataset.adlgo))]);
    for (const go of pagesLinks) {
      await click(`#last [data-adlgo="${go}"]`);
      ok(`button: Full page ${go} opens, with a way back`, (await q.$$('#crTabs [data-to="tadj"]')).length === 1);
      await click('#crTabs [data-to="tadj"]');
    }
    const cuts = await q.$$eval('#cut option', (x) => x.map((o) => o.value)),
      now = await q.$eval('#cut', (e) => e.value),
      earlier = cuts[cuts.indexOf(now) - 1] || cuts[cuts.indexOf(now) + 1];
    await q.selectOption('#cut', earlier);
    await settle(q, 3000);
    const other = await foot(q);
    ok('cut date: another month changes the cost, difference 0', other !== base && /0 ✓/.test(other), other);
    await q.selectOption('#cut', now);
    await settle(q, 3000);
    eq('…and back', await foot(q), base);
    // drag and drop a coded file on Combine
    await step(q, 'tback');
    const drop = await q.evaluateHandle(
      (b64) => {
        const d = new DataTransfer();
        d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'subs_coded.xlsx'));
        return d;
      },
      fs.readFileSync(path.join(MDIR, 'subs_2.xlsx')).toString('base64')
    );
    await q.evaluate(() => document.querySelectorAll('.mxmsg').forEach((e) => e.remove()));
    await q.dispatchEvent('.mxdrop', 'drop', { dataTransfer: drop });
    await q.waitForSelector('.mxmsg', { timeout: 100000 });
    ok('drag and drop: a coded file dropped on Combine is read', /Read Subcontractors/.test(await q.$eval('#last', (e) => e.innerText)));
    await settle(q, 2000);
    await click('#crHead [data-cr="new"]');
    ok('button: New project opens an empty start page', (await q.$$('#start [data-x]')).length === 0 && (await q.isVisible('#start')));
    await two.c.close();
  }

  if (RUN('15') && SET === 'sbay') {
    head('15. Exports saved in other ways, two projects in one CJI3, save to a folder, Insights');
    const XLSX = require('xlsx'),
      { readCji3 } = require('../src/cji3'),
      { sniffInfo } = require('../src/sniff'),
      VDIR = path.join(OUT, 'variants');
    fs.mkdirSync(VDIR, { recursive: true });
    const rowsOf = (f) => {
        const wb = XLSX.readFile(f, { cellDates: true });
        return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
      },
      save = (name, sheets, bookType = 'xlsx') => {
        const wb = XLSX.utils.book_new(),
          file = path.join(VDIR, name);
        for (const [n, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), n);
        XLSX.writeFile(wb, file, { bookType, compression: true, cellDates: true });
        return file;
      },
      full = path.join(DATA, F.cji3),
      rows = rowsOf(full),
      header = rows[0],
      body = rows.slice(1),
      sum = (l) => r2(l.reduce((t, x) => t + x.amt, 0)),
      base = readCji3([full]).lines,
      note = ['Notes', [['exported by the cost team']]];
    const ways = {
      'data on the second sheet': ['second.xlsx', [note, ['Data', rows]]],
      'titles in capitals': ['capitals.xlsx', [['Sheet1', [header.map((h) => String(h).toUpperCase()), ...body]]]],
      'titles with double spaces': ['spaces.xlsx', [['Sheet1', [header.map((h) => ' ' + String(h).replace(/ /g, '  ') + ' '), ...body]]]],
      'rows above the titles': ['above.xlsx', [['Sheet1', [['CJI3 actual cost'], [], ...rows]]]],
      'saved as .xlsb': ['binary.xlsb', [['Sheet1', rows]], 'xlsb'],
      'saved as .xls': ['old.xls', [['Sheet1', rows]], 'biff8'],
      'saved as .csv': ['text.csv', [['Sheet1', rows]], 'csv'],
    };
    for (const [how, [name, sheets, type]] of Object.entries(ways)) {
      const file = save(name, sheets, type),
        got15 = readCji3([file]).lines;
      eq(
        `CJI3 ${how}: recognised, same lines, same total`,
        [sniffInfo(file).kind, got15.length, sum(got15)],
        ['cji3', base.length, sum(base)]
      );
    }
    for (const [k, v] of Object.entries(F)) {
      if (k === 'cji3') continue;
      const src = path.join(DATA, [].concat(v)[0]),
        r = rowsOf(src),
        file = save(`odd-${k}.xlsx`, [note, ['Data', [['Report'], ...r]]]);
      eq(`${k} on a second sheet, under a title row: recognised`, sniffInfo(file).kind, sniffInfo(src).kind);
    }

    // two projects in one CJI3: never added together unless asked
    const at = header.indexOf('Document Number'),
      w = header.indexOf('WBS Element'),
      other = body
        .filter((r, i) => r[at] && i < 600)
        .map((r) => r.map((c, j) => (j === at ? String(c) + '9' : j === w && c ? String(c).replace('SBAY', 'TEST') : c))),
      both = save('two_projects.xlsx', [['Sheet1', [...rows, ...other]]]),
      lines2 = readCji3([both]).lines,
      only = readCji3([{ name: 'two.xlsx', data: fs.readFileSync(both), skip: ['SBAY'] }]).lines;
    eq(
      'leaving a project out keeps only the other one’s lines',
      [only.length, sum(only)],
      [lines2.length - base.length, r2(sum(lines2) - sum(base))]
    );
    const tool15 = path.join(VDIR, 'register.html');
    fs.writeFileSync(tool15, require('../tools/build-app').page(null, { register: true }));
    const c = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
    // a stand-in for the folder the user picks: it keeps what is written
    await c.addInitScript(() => {
      const dir = (name) => {
        const kids = new Map();
        return {
          name,
          kids,
          async getDirectoryHandle(n, o) {
            if (kids.has(n)) return kids.get(n);
            if (!o || !o.create) throw new DOMException('none', 'NotFoundError');
            const d = dir(n);
            kids.set(n, d);
            return d;
          },
          async getFileHandle(n) {
            const f = { size: 0 };
            kids.set(n, f);
            return { createWritable: async () => ({ write: async (d) => (f.size += d.byteLength), close: async () => (f.closed = true) }) };
          },
        };
      };
      window.__root = dir('picked');
      window.showDirectoryPicker = async () => window.__root;
    });
    const q = await c.newPage();
    q.on('pageerror', (e) => errs.push('15: ' + e.message));
    await q.goto('file://' + tool15);
    await q.waitForSelector('#pick', { state: 'attached', timeout: 60000 });
    await q.setInputFiles('#pick', [
      both,
      ...Object.entries(F)
        .filter(([k]) => k !== 'cji3')
        .flatMap(([, v]) => [].concat(v))
        .map((f) => path.join(DATA, f)),
    ]);
    await q.waitForSelector('#sProj', { timeout: 200000 });
    await q.click('#sBuild');
    ok('two projects: nothing is made until one is chosen', /more than one project/.test(await q.$eval('#sMsg', (e) => e.textContent)));
    eq('two projects: both are offered, and all together', await q.$$eval('#sProj option', (o) => o.map((x) => x.value)), [
      '',
      'SBAY',
      'TEST',
      '*',
    ]);
    await q.selectOption('#sProj', 'SBAY');
    await q.click('#sBuild');
    await q.waitForSelector('#crFoot', { timeout: 250000 });
    await settle(q, 5000);
    const foot = await q.$eval('#crFoot', (e) => e.innerText),
      cost = (foot.match(/Cost to date ([\d,]+)/) || [])[1];
    eq(
      'two projects: the register is the chosen one only',
      [await q.$eval('#crProj', (e) => e.textContent), /0 ✓/.test(foot)],
      ['SBAY', true]
    );

    await q.click('[data-orbv="insights"]');
    await q.waitForSelector('.crins');
    eq(
      'Insights: cost to date as in the footer, difference 0',
      await q.$$eval('.instile b', (e) => [e[0].textContent, e[e.length - 1].textContent]),
      [cost, '0 ✓']
    );
    ok('Insights: a month chart, checks, changes and top lists', (await q.$$('.inscol')).length > 0 && (await q.$$('.instb')).length >= 7);
    await q.click('.instb.inschk .lk');
    ok('Insights: a figure opens its CJI3 lines', (await q.$$('#drawer.open #dBody tr')).length > 1);
    await q.click('#drawer [data-close], #dClose').catch(() => q.keyboard.press('Escape'));
    await settle(q, 500);
    await q.click('[data-orbv="orbit"]');
    await q.waitForSelector('.orb canvas');
    ok('the Orbit is still there beside it', (await q.$eval('.orb canvas', (e) => e.width)) > 100);

    await q.click('#crSteps [data-to="tout"]');
    await settle(q, 1500);
    const folders = () =>
      q.evaluate(() => [...window.__root.kids].map(([n, d]) => [n, [...d.kids].filter(([, f]) => f.closed && f.size > 1000).length]));
    for (let k = 1; k <= 2; k++) {
      await q.click('[data-mc="folder"]');
      await q.waitForFunction((k) => window.__root.kids.size === k && !document.getElementById('pgbar'), k, { timeout: 250000 });
    }
    const saved = await folders();
    eq('Save to a folder: the five files and the Summary, all written', saved[0] && saved[0][1], 6);
    {
      // a value Excel cannot read makes it call the file damaged
      const JSZip = require('jszip'),
        [d] = await Promise.all([q.waitForEvent('download', { timeout: 250000 }), q.click('[data-mc="dlall"]')]),
        zipFile = path.join(VDIR, 'all.zip');
      await d.saveAs(zipFile);
      const bad = [],
        all = await JSZip.loadAsync(fs.readFileSync(zipFile));
      for (const name of Object.keys(all.files).filter((n) => n.endsWith('.xlsx'))) {
        const x = await JSZip.loadAsync(await all.files[name].async('nodebuffer'));
        for (const part of Object.keys(x.files).filter((n) => n.endsWith('.xml'))) {
          const xml = await x.files[part].async('string'),
            colour = [...xml.matchAll(/ rgb="([^"]*)"/g)].find((m) => !/^([0-9A-F]{2})?[0-9A-F]{6}$/i.test(m[1]));
          if (colour || /="[^"<>]{0,40}(undefined|NaN)"|<v>(undefined|NaN|-?Infinity)<\/v>/.test(xml))
            bad.push(`${name} ${part} ${colour ? colour[1] : ''}`);
        }
      }
      eq('Excel files: no colour or value that Excel cannot read', bad.slice(0, 5), []);
      // the Summary reads the codes out of the source files: every link names a file of the ZIP, and its columns are where the formulas look
      const { LAYOUT } = require('../src/report-live'),
        entries = Object.keys(all.files),
        regName = entries.find((n) => /Cost Register/.test(n)),
        reg = await JSZip.loadAsync(await all.files[regName].async('nodebuffer')),
        linked = [];
      for (const part of Object.keys(reg.files).filter((n) => /externalLinks\/_rels\/.*\.rels$/.test(n))) {
        const target = (await reg.files[part].async('string')).match(/Target="([^"]*)"/)[1].replace(/&amp;/g, '&');
        linked.push(decodeURIComponent(target));
      }
      const base = (n) => path.basename(n);
      eq(
        'Summary links: one to each source file of the ZIP that has lines',
        linked.filter((n) => !entries.map(base).includes(n)).concat(linked.length >= 4 ? [] : [`only ${linked.length} links`]),
        []
      );
      const KEY = { Material: 'material', Subcontractors: 'subs', 'G&A': 'ga', Orders: 'orders', Assets: 'assets' },
        moved = [];
      for (const name of linked) {
        const k = KEY[Object.keys(KEY).find((n) => name.includes(' ' + n + ' '))],
          wb = XLSX.read(await all.files[entries.find((n) => base(n) === name)].async('nodebuffer'), { sheets: ['Data'], sheetRows: 1 }),
          head = XLSX.utils.sheet_to_json(wb.Sheets.Data, { header: 1 })[0] || [],
          at = (h) => XLSX.utils.encode_col(head.indexOf(h)),
          now = { pkg: at('PKG'), mnl: at('MNL'), ce: at('Cost element'), id: at('Line id') };
        if (JSON.stringify(now) !== JSON.stringify(LAYOUT[k])) moved.push([name, now]);
      }
      eq('Summary links: PKG, MNL, cost element and line id are in the columns it reads', moved, []);
    }
    ok(
      '…a second time goes into a new folder, nothing is written over',
      saved.length === 2 && saved[1][0] === saved[0][0] + ' (2)',
      JSON.stringify(saved)
    );
    await c.close();
  }
  {
    // only the CJI3: one file, the Summary and the lines, nothing to code (owner, 29 Dec 2026)
    const c = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true }),
      q = await c.newPage(),
      XLSX = require('xlsx');
    q.on('pageerror', (e) => errs.push('15 CJI3 only: ' + e.message));
    await q.goto('file://' + path.join(OUT, 'variants', 'register.html'));
    await q.waitForSelector('#pick', { state: 'attached', timeout: 60000 });
    await q.setInputFiles('#pick', [path.join(DATA, F.cji3)]);
    await q.waitForSelector('#sBuild:not([disabled])', { timeout: 200000 });
    await q.waitForFunction(() => /CJI3 loaded/.test((document.querySelector('.stchk') || {}).textContent || ''), null, {
      timeout: 200000,
    });
    await q.click('#sBuild');
    await q.waitForSelector('#crFoot', { timeout: 250000 });
    await settle(q, 5000);
    await q.click('#crSteps [data-to="tout"]');
    await q.waitForSelector('[data-mc="report"]');
    eq('CJI3 only: no team files are offered', (await q.$$('[data-mc="dlall"], [data-mc="folder"]')).length, 0);
    const [d] = await Promise.all([q.waitForEvent('download', { timeout: 250000 }), q.click('[data-mc="report"]')]),
      file = path.join(OUT, 'variants', 'cji3-only.xlsx');
    await d.saveAs(file);
    const wb = XLSX.readFile(file),
      shown = wb.SheetNames.filter((n, i) => !((wb.Workbook || {}).Sheets || [])[i].Hidden),
      sumRows = XLSX.utils.sheet_to_json(wb.Sheets.Summary, { header: 1, raw: true }),
      cards = sumRows[sumRows.findIndex((r) => r[0] === 'CJI3 cost') + 1],
      dataHead = XLSX.utils.sheet_to_json(wb.Sheets.Data, { header: 1 }).find((r) => r.includes('Cost element')) || [];
    eq('CJI3 only: the file holds the Summary and the Data sheet', shown, ['Summary', 'Data']);
    eq('CJI3 only: cost to date and difference 0', [Math.round(cards[2]), cards[4]], [Math.round(cards[0] - cards[1]), 0]);
    ok('CJI3 only: no subcontractor column', dataHead.includes('Cost element') && !dataHead.includes('Subcontractor'), dataHead.join(', '));
    await c.close();
  }

  await browser.close();
  head('Page errors');
  ok('no JavaScript errors on any page', errs.length === 0, [...new Set(errs)].slice(0, 5).join(' | '));

  if (UPDATE && !PART) {
    fs.writeFileSync(EXP, JSON.stringify(got, null, 1) + '\n');
    console.log('\n' + path.basename(EXP) + ' updated');
  }
  if (TIMES.length) TIMES[TIMES.length - 1].s = (Date.now() - TIMES[TIMES.length - 1].t) / 1000;
  console.log(
    '\nTime per section (s): ' +
      TIMES.filter((x) => x.s >= 1)
        .sort((x, y) => y.s - x.s)
        .map((x) => `${x.name.split(' ')[0].replace(/\.$/, '')} ${x.s.toFixed(0)}`)
        .join(' · ')
  );
  const bad = results.filter((r) => !r.pass);
  console.log(`\n${results.length - bad.length} passed · ${bad.length} failed · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (bad.length) {
    console.log('FAILED:');
    bad.forEach((r) => console.log(`  ${r.section} › ${r.name}: ${r.detail}`));
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
