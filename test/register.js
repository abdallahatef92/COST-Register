'use strict';
// The five Register rule checks (master-data/Handover.md, part 4) on the masked SBAY files:  npm run test:register
const fs = require('fs'),
  path = require('path');
const ExcelJS = require('exceljs');
const XLSX = require('xlsx');
const { prepare } = require('../src/prepare');
const R = require('../src/registerbook');

const DATA = path.join(__dirname, 'data-sbay'),
  OUT = path.join(__dirname, '..', 'out', 'test', 'register');
fs.mkdirSync(OUT, { recursive: true });
const FILES = {
  cji3: 'cji3.xlsx',
  zscprg01: 'zscprg01.xlsx',
  zscsrv1: 'zscsrv1.xlsx',
  zintc1: 'zintc1.xlsx',
  zscd04: 'zscd04.xlsx',
  mb52: 'mb52.xlsx',
};
const inDir = (dir) => Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, path.join(dir, f)]));
const load = (files) => prepare({ ...files });
// made-up months and changes: the "CJI3" they must tie to is their own lines
const cjiOf = (lines) => ({ lines: lines.filter((l) => !l.uns), files: [] });
const out = (n) => path.join(OUT, n);

let passed = 0,
  failed = 0;
const check = (name, ok, more = '') => {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (more ? ' – ' + more : ''));
};
const rejects = async (fn, re) => {
  try {
    await fn();
  } catch (e) {
    return re.test(e.message);
  }
  return false;
};

async function open(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Register'),
    at = {},
    rows = new Map();
  ws.getRow(1).eachCell((c, i) => (at[R.text(c.value)] = i));
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o = {};
    for (const c of R.COLUMNS) o[c] = R.text(row.getCell(at[c]).value);
    if (o['Row ID']) rows.set(o['Row ID'], { ...o, n });
  });
  return { wb, ws, at, rows };
}
const cents = (x) => Math.round(Number(x) * 100);
const total = (rows) => [...rows.values()].reduce((s, r) => s + cents(r.Amount), 0) / 100;
// every cell of the Register sheet as text, for "nothing changed"
const snapshot = (b) => JSON.stringify([...b.rows.entries()].map(([id, r]) => [id, R.COLUMNS.map((c) => r[c])]));

// the same SAP file with its data rows in another order
function shuffled(src, dest) {
  const wb = XLSX.readFile(src, { cellDates: true }),
    ws = wb.Sheets[wb.SheetNames[0]],
    rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r.filter(Boolean).length > 5),
    body = rows.slice(h + 1);
  let seed = 7;
  for (let i = body.length - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647;
    const j = seed % (i + 1);
    [body[i], body[j]] = [body[j], body[i]];
  }
  wb.Sheets[wb.SheetNames[0]] = XLSX.utils.aoa_to_sheet(rows.slice(0, h + 1).concat(body), { cellDates: true });
  XLSX.writeFile(wb, dest);
}

(async () => {
  const P = load(inDir(DATA)),
    all = R.registerRows(P.lines);

  // 1 and 2
  await R.writeRegister({ prepared: P, out: out('m1.xlsx') });
  const b1 = await open(out('m1.xlsx'));
  check('1 Register total equals CJI3', cents(total(b1.rows)) === cents(P.cji.grand), `${total(b1.rows)} vs ${P.cji.grand}`);
  check('2 every Row ID is unique', b1.rows.size === all.length && b1.ws.rowCount === all.length + 1, `${b1.rows.size} rows`);
  const short = { ...P, lines: P.lines.slice(1) };
  check(
    '1 (can fail) a lost line is refused',
    await rejects(() => R.writeRegister({ prepared: short, out: out('x.xlsx') }), /does not tie/)
  );
  const cjiLine = P.lines.find((l) => !l.uns && /\|/.test(l.id) && !/^(Z|ADJ|ZADJ)/.test(l.id) && !l.source);
  check(
    '2 (can fail) a doubled line is refused',
    await rejects(async () => R.registerRows(P.lines.concat(cjiLine)), /two rows have the Row ID/)
  );

  // 3 the same files again
  const r3 = await R.writeRegister({ prepared: load(inDir(DATA)), prev: out('m1.xlsx'), out: out('m1b.xlsx') });
  check(
    '3 importing the same month twice changes nothing',
    snapshot(await open(out('m1b.xlsx'))) === snapshot(b1) && !r3.added && !r3.changed && !r3.gone && !r3.warnings.length,
    `added ${r3.added}, changed ${r3.changed}, gone ${r3.gone}`
  );

  // 4 codes typed by people, their rows sorted their way, then next month's SAP files in another order
  const months = [...new Set(all.map((r) => r.Month))].sort(),
    lastM = months[months.length - 1],
    month1 = { ...P, lines: P.lines.filter((l) => l.ym < lastM) };
  month1.cji = cjiOf(month1.lines);
  await R.writeRegister({ prepared: month1, out: out('prev.xlsx') });
  const u = await open(out('prev.xlsx')),
    typed = new Map();
  let k = 0;
  for (const [id, r] of u.rows) {
    if (k++ % 7) continue;
    const row = u.ws.getRow(r.n),
      code = { PKG: 'PKG-' + (k % 9), MNL: 'MNL-' + (k % 4), 'Cost element code': String(1000 + (k % 50)), Include: k % 35 ? 'Yes' : 'No' };
    for (const c of R.CODING) row.getCell(u.at[c]).value = code[c];
    typed.set(id, code);
  }
  // a formula typed by a person stays a formula
  const [fid, fr] = [...u.rows].find(([id]) => !typed.has(id));
  u.ws.getRow(fr.n).getCell(u.at.PKG).value = { formula: '"PKG-"&"F"', result: 'PKG-F' };
  // the person sorts the rows: move them into reverse order
  const rowsNow = [];
  for (let n = 2; n <= u.ws.rowCount; n++) rowsNow.push(u.ws.getRow(n).values.slice(1));
  rowsNow.reverse().forEach((v, i) => {
    const row = u.ws.getRow(i + 2);
    R.COLUMNS.forEach((c, j) => (row.getCell(j + 1).value = c === 'Status' ? null : (v[j] ?? null)));
  });
  await u.wb.xlsx.writeFile(out('typed.xlsx'));

  const SH = path.join(OUT, 'shuffled');
  fs.mkdirSync(SH, { recursive: true });
  for (const [kind, f] of Object.entries(FILES))
    if (['cji3', 'zscprg01', 'zintc1'].includes(kind)) shuffled(path.join(DATA, f), path.join(SH, f));
    else fs.copyFileSync(path.join(DATA, f), path.join(SH, f));
  const r4 = await R.writeRegister({ prepared: load(inDir(SH)), prev: out('typed.xlsx'), out: out('m2.xlsx') });
  const b2 = await open(out('m2.xlsx'));
  const lost = [...typed].filter(([id, code]) => !b2.rows.has(id) || R.CODING.some((c) => b2.rows.get(id)[c] !== code[c]));
  check(
    '4 typed codes are still there after next month, SAP rows in another order',
    typed.size > 100 && !lost.length,
    `${typed.size} rows coded, ${lost.length} lost; ${r4.added} new rows`
  );
  check('4 a typed formula stays a formula', b2.ws.getRow(b2.rows.get(fid).n).getCell(b2.at.PKG).value.formula === '"PKG-"&"F"');
  const fresh = [...b2.rows.values()].filter((r) => r.Month === lastM);
  check(
    '4 the new month arrives uncoded',
    r4.added > 0 && fresh.every((r) => r.PKG === '' && r.Status === 'Not coded'),
    `${fresh.length} rows`
  );
  check(
    '1 next month still ties to CJI3',
    cents(total(b2.rows)) === cents(P.cji.grand) && r4.diff === 0,
    `changed ${r4.changed}, gone ${r4.gone}`
  );
  const diffIds = [...new Set(all.map((r) => r['Row ID']))].filter((id) => !b2.rows.has(id));
  check('2 reshuffled SAP files give the same Row IDs', !diffIds.length && b2.rows.size === all.length, `${diffIds.length} missing`);
  check(
    '4 reshuffled SAP files change no existing row',
    !r4.changed && !r4.gone,
    r4.warnings
      .slice(0, 3)
      .map((w) => w.id + ' ' + w.note)
      .join(' | ')
  );

  // 5 a changed line, a line that disappears, a reversal
  const pick = P.lines.filter((l) => !l.uns && !l.source && !String(l.id).startsWith('Z') && l.amt > 1000 && l.ym === lastM).slice(0, 3),
    [chg, gone, rev] = pick;
  const reversal = { ...rev, id: rev.id + '-REV', amt: -rev.amt };
  const lines = P.lines.filter((l) => l !== gone).map((l) => (l === chg ? { ...l, amt: l.amt + 10 } : l));
  lines.push(reversal);
  const changedP = { ...P, lines, cji: cjiOf(lines) };
  // code the three rows first
  const c = await open(out('m1.xlsx'));
  for (const l of pick) c.ws.getRow(c.rows.get(l.id).n).getCell(c.at.PKG).value = 'KEEP';
  await c.wb.xlsx.writeFile(out('c.xlsx'));
  const r5 = await R.writeRegister({ prepared: changedP, prev: out('c.xlsx'), out: out('m3.xlsx') });
  const b3 = await open(out('m3.xlsx')),
    w = (id) => r5.warnings.filter((x) => x.id === id).map((x) => x.type);
  check('5 a changed amount is flagged, codes kept', w(chg.id).includes('Changed') && b3.rows.get(chg.id).PKG === 'KEEP');
  check(
    '5 a missing line is flagged and kept with its codes at 0',
    w(gone.id).includes(R.GONE) &&
      b3.rows.get(gone.id).PKG === 'KEEP' &&
      b3.rows.get(gone.id).Source === R.GONE &&
      +b3.rows.get(gone.id).Amount === 0
  );
  check('5 a reversal is flagged', w(reversal.id).includes('Possible reversal'));
  check('5 the warnings are in the workbook', b3.wb.getWorksheet('Warnings').rowCount === r5.warnings.length + 1);
  const r6 = await R.writeRegister({ prepared: P, prev: out('m3.xlsx'), out: out('m4.xlsx') });
  const b4 = await open(out('m4.xlsx'));
  check(
    '5 a line that comes back gets its amount and keeps its codes',
    cents(b4.rows.get(gone.id).Amount) === cents(gone.amt) && b4.rows.get(gone.id).PKG === 'KEEP' && r6.diff === 0
  );

  // found by review: part downloads, late detail, renumbering, overlapping files
  const newOnly = (l) => l.ym === lastM;
  for (const [what, src] of [
    ['ZSCPRG01', (l) => l.source === 'Certificate' || l.source === 'Opening certificate'],
    ['ZINTC1', (l) => String(l.id).startsWith('Z|')],
  ]) {
    const part = P.lines.filter((l) => !src(l) || newOnly(l));
    check(
      `guard: a ${what} with only the new month is refused`,
      await rejects(
        () => R.writeRegister({ prepared: { ...P, lines: part, cji: cjiOf(part) }, prev: out('m1.xlsx'), out: out('x.xlsx') }),
        new RegExp(what)
      )
    );
  }
  // a CJI3 line is coded, and only next month its order / certificate detail arrives: the code follows the money
  for (const [what, has] of [
    ['order', (l) => String(l.id).startsWith('Z|')],
    ['certificate', (l) => l.source === 'Certificate'],
  ]) {
    const key = (l) => (what === 'order' ? l.order : l.po) + '|' + l.ym,
      one = P.lines.find((l) => has(l) && !l.uns && Math.abs(l.amt) > 100),
      detail = P.lines.filter((l) => has(l) && !l.uns && key(l) === key(one)),
      sum = detail.reduce((s, l) => s + cents(l.amt), 0) / 100,
      plain = { ...one, id: 'LATE|1|2026', source: undefined, amt: sum, order: what === 'order' ? one.order : '', act: '' },
      before = P.lines.filter((l) => !detail.includes(l)).concat(plain),
      wbA = R.newBook();
    R.updateRegister(wbA, R.registerRows(before));
    wbA.getWorksheet('Register').eachRow((row) => {
      if (R.text(row.getCell(R.COLUMNS.indexOf('Row ID') + 1).value) === 'LATE|1|2026')
        row.getCell(R.COLUMNS.indexOf('PKG') + 1).value = 'LATE-PKG';
    });
    const res = R.updateRegister(wbA, R.registerRows(P.lines)),
      pkg = [];
    const ids = new Set(R.registerRows(detail).map((r) => r['Row ID']));
    wbA.getWorksheet('Register').eachRow((row) => {
      if (ids.has(R.text(row.getCell(R.COLUMNS.indexOf('Row ID') + 1).value)))
        pkg.push(R.text(row.getCell(R.COLUMNS.indexOf('PKG') + 1).value));
    });
    check(
      `4 late ${what} detail takes the code of its CJI3 line, and says so`,
      pkg.length === ids.size && pkg.every((x) => x === 'LATE-PKG') && res.warnings.some((w) => w.type === 'Codes carried over'),
      `${pkg.filter((x) => x === 'LATE-PKG').length} of ${ids.size}`
    );
  }
  // one certificate line on two WBS rows, then a third appears that sorts first: codes stay with their WBS
  const cert = P.lines.find((l) => l.source === 'Certificate' && !l.uns);
  const onWbs = (w, i) => ({ ...cert, id: 'PO|1|1|1|1' + (i ? '#' + (i + 1) : ''), wbs: w, amt: 500 + i });
  const wbB = R.newBook(),
    colOf = (c) => R.COLUMNS.indexOf(c) + 1;
  R.updateRegister(wbB, R.registerRows([onWbs('W2', 0), onWbs('W3', 1)]));
  wbB
    .getWorksheet('Register')
    .eachRow((row, n) => n > 1 && (row.getCell(colOf('PKG')).value = 'on-' + row.getCell(colOf('WBS element')).value));
  R.updateRegister(wbB, R.registerRows([onWbs('W2', 0), onWbs('W3', 1), { ...onWbs('W1', 2), amt: 900 }]));
  const pairs = [];
  wbB
    .getWorksheet('Register')
    .eachRow(
      (row, n) => n > 1 && pairs.push(R.text(row.getCell(colOf('WBS element')).value) + '=' + R.text(row.getCell(colOf('PKG')).value))
    );
  check('4 codes stay with their WBS when a repeated line is renumbered', pairs.sort().join() === 'W1=,W2=on-W2,W3=on-W3', pairs.join());

  const two = load({ ...inDir(DATA), cji3: [path.join(DATA, 'cji3.xlsx'), path.join(SH, 'cji3.xlsx')] });
  check('1 two overlapping CJI3 downloads tie', !(await rejects(() => R.writeRegister({ prepared: two, out: out('two.xlsx') }), /./)));
  const bad = { ...P, cji: { ...P.cji, files: [{ name: 'f', grand: P.cji.grand + 1, sum: P.cji.sum }] } };
  check(
    '1 (can fail) a CJI3 file that misses its own SAP total is refused',
    await rejects(() => R.writeRegister({ prepared: bad, out: out('x.xlsx') }), /grand total/)
  );
  const late = P.lines.filter(newOnly),
    r7 = await R.writeRegister({ prepared: { ...P, lines: late, cji: cjiOf(late) }, prev: out('m1.xlsx'), out: out('x.xlsx') });
  check(
    '1 months these files do not cover are named, not silently left',
    r7.left.join() === months.slice(0, -1).join() && r7.diff === 0 && !r7.gone,
    r7.left.join()
  );

  // owner's choices on the sheet: status of a row that left SAP, pick lists, certificate number in Description
  const wsCell = (n, col) => b3.ws.getRow(n).getCell(b3.at[col]);
  check('a row not in SAP says so in Status', b3.rows.get(gone.id).Status === 'Not in SAP');
  check(
    'MNL and Include have pick lists, PKG has none',
    wsCell(2, 'MNL').dataValidation.formulae[0].includes('OTHER') &&
      wsCell(2, 'Include').dataValidation.formulae[0] === '"Yes,No"' &&
      !wsCell(2, 'PKG').dataValidation
  );
  const services = [...b1.rows.values()].filter((r) => r.Source === 'Subcontractor service');
  check(
    'a service row starts with its certificate number',
    services.length > 0 && services.every((r) => /^Cert \S+ · /.test(r.Description))
  );

  // the look: folded detail, filtered to the new month, header notes, colour rules – and all of it survives next month
  const raw = async (f) => {
    const zip = await require('jszip').loadAsync(fs.readFileSync(f));
    return zip.file('xl/worksheets/sheet1.xml').async('string');
  };
  for (const [when, file, book] of [
    ['first month', 'm1.xlsx', b1],
    ['next month', 'm2.xlsx', b2],
  ]) {
    const xml = await raw(out(file)),
      col = (c) => book.ws.getColumn(book.at[c]),
      shown = [...book.rows.values()].filter((r) => !book.ws.getRow(r.n).hidden);
    check(
      `look (${when}): detail folded, Work, Coding and Row ID open`,
      col('Source').hidden && col('Business partner').hidden && !col('PKG').hidden && !col('Row ID').hidden
    );
    check(
      `look (${when}): filtered to the new month`,
      xml.includes(`<filter val="${lastM}"/>`) && shown.length > 0 && shown.every((r) => r.Month === lastM),
      `${shown.length} rows shown`
    );
    check(`look (${when}): colour rules and frozen A–H`, xml.includes('Not in SAP') && xml.includes('xSplit="8"'));
    check(`look (${when}): hover note on PKG`, /package/.test(JSON.stringify(book.ws.getCell(1, book.at.PKG).note || '')));
  }

  // changes are marked on the sheet itself, and Include = No is not left "Not coded"
  const note = (book, id) => JSON.stringify(book.ws.getRow(book.rows.get(id).n).getCell(book.at.Amount).note || '');
  check('a changed amount has a note with was and now', /Changed by the last update.*Amount [\d.-]+ → [\d.-]+/.test(note(b3, chg.id)));
  check('a reversal and a row not in SAP have notes', /reversal/.test(note(b3, reversal.id)) && /Not in SAP/.test(note(b3, gone.id)));
  await R.writeRegister({ prepared: changedP, prev: out('m3.xlsx'), out: out('m3b.xlsx') });
  check('the same files again keep the notes', /Changed by/.test(note(await open(out('m3b.xlsx')), chg.id)));
  // next update: the old notes go, a note a person wrote stays
  const own = await open(out('m3.xlsx')),
    mine = [...own.rows].find(([id]) => ![chg.id, gone.id, reversal.id].includes(id));
  own.ws.getRow(mine[1].n).getCell(own.at.Amount).note = 'my own note';
  own.ws.getRow(own.rows.get(rev.id).n).getCell(own.at.Include).value = 'No';
  await own.wb.xlsx.writeFile(out('own.xlsx'));
  const r8 = await R.writeRegister({ prepared: P, prev: out('own.xlsx'), out: out('m5.xlsx') }),
    b5 = await open(out('m5.xlsx'));
  check("a person's own note stays", /my own note/.test(note(b5, mine[0])));
  check(
    'the next update replaces the old notes',
    r8.changed > 0 &&
      /Amount [\d.-]+ → [\d.-]+/.test(note(b5, chg.id)) &&
      !/reversal/.test(note(b5, chg.id)) &&
      !/Not in SAP:/.test(note(b5, gone.id).split('\\n').slice(2).join())
  );
  const exc = b5.rows.get(rev.id),
    stillOpen = [...b5.rows.values()].filter((r) => r.Month === exc.Month && r.Status === 'Not coded').length;
  check(
    'Include = No reads Excluded and is not counted as uncoded',
    exc.Status === 'Excluded' && r8.uncoded[exc.Month] === stillOpen,
    `${exc.Status}, ${r8.uncoded[exc.Month]} of ${stillOpen}`
  );

  // guards
  check(
    'guard: a forgotten ZSCPRG01 is refused, not shown as lost rows',
    await rejects(() => R.writeRegister({ prepared: { ...P, prog: null }, prev: out('m1.xlsx'), out: out('x.xlsx') }), /ZSCPRG01/)
  );
  const d = await open(out('m1.xlsx'));
  d.ws.getRow(d.ws.rowCount + 1).values = d.ws.getRow(2).values;
  await d.wb.xlsx.writeFile(out('dup.xlsx'));
  check(
    'guard: a copied row is refused',
    await rejects(() => R.writeRegister({ prepared: P, prev: out('dup.xlsx'), out: out('x.xlsx') }), /more than one row/)
  );

  console.log(`\n${passed} passed · ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
