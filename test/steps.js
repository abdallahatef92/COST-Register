'use strict';
// The Cost Register page (app/steps/) walked as a user does, on the masked SBAY files:  npm run test:steps
// Month 1: files → split → adjust → Excel files → coded files back → Cost Register. Month 2: that file + the new CJI3.
// Every total is read back from the Excel files and compared with the CJI3 itself.
const fs = require('fs'),
  path = require('path'),
  XLSX = require('xlsx'),
  JSZip = require('jszip'),
  ExcelJS = require('exceljs');
let playwright;
try {
  playwright = require('playwright');
} catch (e) {
  playwright = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'));
}
const { readCji3 } = require('../src/cji3');
const DATA = path.join(__dirname, 'data-sbay'),
  OUT = path.join(__dirname, '..', 'out', 'test', 'steps'),
  PAGE = path.join(OUT, 'page.html'),
  file = (n) => path.join(DATA, n),
  r2 = (x) => Math.round(x * 100) / 100;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(PAGE, require('../tools/build-steps').stepsPage());
let bad = 0,
  good = 0;
const check = (name, ok, more = '') => {
  ok ? good++ : bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${more !== '' ? ' – ' + more : ''}`);
};
// the CJI3 by hand: cost up to a date without revenue and client deductions
const costOf = (lines, to) =>
  r2(
    lines
      .filter(
        (l) =>
          l.date <= to &&
          l.ce[0] !== '4' &&
          !/^Client-?\s*Deduction/i.test(l.cen) &&
          !l.ce.startsWith('30402') &&
          !(l.type === 'RV' && l.amt > 0)
      )
      .reduce((s, l) => s + l.amt, 0)
  );
// the CJI3 as it is downloaded: only the months wanted
function part(name, keep) {
  const wb = XLSX.readFile(file('cji3.xlsx'), { cellDates: true }),
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }),
    h = rows.findIndex((r) => r.includes('Document Number')),
    d = rows[h].indexOf('Posting Date'),
    doc = rows[h].indexOf('Document Number'),
    ym = (x) => new Date(x.getTime() + 432e5).toISOString().slice(0, 7),
    out = XLSX.utils.book_new(),
    f = path.join(OUT, name);
  XLSX.utils.book_append_sheet(
    out,
    XLSX.utils.aoa_to_sheet(
      rows.filter((r, i) => i <= h || (r[doc] && r[d] instanceof Date && keep(ym(r[d])))),
      { cellDates: true }
    ),
    'Sheet1'
  );
  XLSX.writeFile(out, f);
  return f;
}
(async () => {
  const browser = await playwright.chromium.launch(),
    errors = [];
  const open = async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }),
      p = await c.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('dialog', (d) => d.accept());
    await p.goto('file://' + PAGE);
    await p.waitForFunction(() => globalThis.CR);
    return p;
  };
  const idle = async (p) => {
      await p.waitForTimeout(40);
      await p.waitForFunction(() => CR.idle() && !document.querySelector('#prog').className, null, { timeout: 60000, polling: 30 });
      await p.waitForTimeout(40);
    },
    add = async (p, list, sel = '#pick') => {
      await p.setInputFiles(sel, list);
      await p.waitForTimeout(200);
      await idle(p);
    },
    go = async (p, n) => {
      await p.click(`nav [data-n="${n}"]`);
      await idle(p);
    },
    get = async (p, sel, name) => {
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click(sel)]),
        f = path.join(OUT, name || d.suggestedFilename());
      await d.saveAs(f);
      await idle(p);
      return f;
    },
    td = (p) => p.evaluate(() => CR.state.view.td),
    diff = (p) => p.evaluate(() => CR.state.view.tie.diff),
    text = (p) => p.evaluate(() => document.querySelector('main').innerText);
  // the amounts on the Data sheets of the five files of a ZIP (counted lines only)
  const zipTotals = async (f) => {
    const z = await JSZip.loadAsync(fs.readFileSync(f)),
      out = {};
    for (const n of Object.keys(z.files)) {
      const wb = XLSX.read(await z.file(n).async('nodebuffer')),
        ws = wb.Sheets.Data,
        rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }),
        h = rows.findIndex((r) => r.includes('Amount') && r.includes('Period key')),
        a = rows[h].indexOf('Amount'),
        k = rows[h].indexOf('Period key');
      // 999999 = listed but not counted (pending, not added)
      out[n] = {
        sheets: wb.SheetNames,
        sum: r2(rows.slice(h + 1).reduce((s, r) => s + (typeof r[k] === 'number' && r[k] < 999999 ? r[a] || 0 : 0), 0)),
      };
    }
    return out;
  };

  const all = readCji3([file('cji3.xlsx')]).lines,
    months = [...new Set(all.map((l) => l.ym))].sort(),
    last = months[months.length - 1],
    mid = months[months.length - 2],
    others = ['zscprg01.xlsx', 'zscsrv1.xlsx', 'zscd04.xlsx', 'zintc1.xlsx', 'mb52.xlsx'].map(file),
    first = part('cji3_first.xlsx', (m) => m <= mid),
    later = part('cji3_later.xlsx', (m) => m >= mid);

  // ---------------------------------------------------------------- everything at once, with adjustments and mistakes
  const whole = async () => {
    const p = await open();
    await p.click('#build');
    check('no CJI3: says so', /Add the CJI3 first/.test(await text(p)));
    fs.writeFileSync(path.join(OUT, 'notes.xlsx'), 'not an Excel file');
    fs.writeFileSync(path.join(OUT, 'empty.xlsx'), '');
    await add(p, [file('cji3.xlsx'), ...others, path.join(OUT, 'notes.xlsx'), path.join(OUT, 'empty.xlsx')]);
    check(
      'six files taken, two wrong ones named',
      (await p.evaluate(() => CR.state.files.length)) === 6 && (await p.locator('.msg.bad').count()) === 2
    );
    await add(p, [file('cji3.xlsx')]);
    check('the same file again is not doubled', /already added/.test(await text(p)));
    await add(p, [path.join(__dirname, 'data', 'zintc1-2025.xlsx')]);
    check('a file of another project is warned about', /looks like project SUTH/.test(await text(p)));
    await p.click('[aria-label="Remove zintc1-2025.xlsx"]');
    await p.click('#build');
    await idle(p);
    const cost = costOf(all, last + '-31');
    check('cost to date = CJI3', (await td(p)) === cost && (await diff(p)) === 0, `${await td(p)} vs ${cost}`);
    // a cut date in the past
    const cuts = await p.$$eval('#cut option', (o) => o.map((x) => x.value));
    await p.selectOption('#cut', cuts[2]);
    await idle(p);
    check('an earlier cut date ties too', (await td(p)) === costOf(all, cuts[2]) && (await diff(p)) === 0, `${cuts[2]}: ${await td(p)}`);
    await p.selectOption('#cut', cuts[cuts.length - 1]);
    await idle(p);
    // move a GL and take it back
    const was = await p.evaluate(() => CR.state.view.files.map((f) => f.td)),
      gl = await p.evaluate(() => CR.state.view.gls.find((g) => g.file === 'ga').gl);
    await p.selectOption(`[data-ch=gl][data-gl="${gl}"]`, 'material');
    await idle(p);
    const moved = await p.evaluate(() => CR.state.view.files.map((f) => f.td));
    check(
      'a GL moved to another file: the files change, the total does not',
      moved[0] !== was[0] && (await td(p)) === cost && (await diff(p)) === 0
    );
    await p.click(`[data-do=unrule][data-gl="${gl}"]`);
    await idle(p);
    check('undo puts it back', JSON.stringify(await p.evaluate(() => CR.state.view.files.map((f) => f.td))) === JSON.stringify(was));
    await p.click('[data-do=lines]');
    await p.waitForSelector('tr.sub table');
    check('the largest lines of a GL open', (await p.locator('tr.sub tbody tr').count()) > 0);
    // adjust: all, one, none
    await go(p, 2);
    const sumOn = () => p.evaluate(() => ['c', 'o'].flatMap((v) => CR.state.view.adj[v]).reduce((s, d) => s + d.on, 0));
    for (const v of ['c', 'o']) {
      await p.click(`[data-do=uns][data-v=${v}][data-m=cut]`);
      await idle(p);
    }
    let on = r2(await sumOn());
    check('all approved invoices and orders added', on > 0 && Math.abs((await td(p)) - cost - on) < 0.011 && (await diff(p)) === 0, on);
    await p.click('details[data-adj=c] summary');
    await p.waitForSelector('[data-ch=doc]');
    check(
      'what is after the cut date cannot be ticked and is not in Added',
      await p.evaluate(() => {
        const l = CR.state.view.adj.c.filter((d) => d.late);
        return l.length > 0 && l.every((d) => !d.on) && document.querySelectorAll('[data-ch=doc]:disabled').length === l.length;
      })
    );
    const n0 = await p.locator('[data-ch=doc]:checked').count();
    await p.locator('[data-ch=doc]:checked').first().click();
    await idle(p);
    on = r2(await sumOn());
    check(
      'one invoice left out',
      (await p.locator('[data-ch=doc]:checked').count()) === n0 - 1 && Math.abs((await td(p)) - cost - on) < 0.011 && (await diff(p)) === 0
    );
    await p.selectOption('[data-ch=vat]', 'Include VAT');
    await idle(p);
    check('VAT included: still ties', (await td(p)) > cost + on && (await diff(p)) === 0, await td(p));
    await go(p, 3);
    const sum = await td(p),
      Z = await zipTotals(await get(p, '#zip')),
      names = Object.keys(Z);
    check('the ZIP holds six files', names.length === 6, names.join(', '));
    const five = names.filter((n) => !/Cost Register/.test(n));
    check(
      'the lines in the five files add up to the cost to date',
      Math.abs(five.reduce((s, n) => s + Z[n].sum, 0) - sum) < 0.02,
      `${r2(five.reduce((s, n) => s + Z[n].sum, 0))} vs ${sum}`
    );
    const book = Z[names.find((n) => /Cost Register/.test(n))].sum;
    check('the Data sheet of the Cost Register too', Math.abs(book - sum) < 0.02, `${book} vs ${sum}`);
    const t = Date.now();
    await get(p, '#zip');
    check('the same ZIP again is at once', Date.now() - t < 1500, Date.now() - t + ' ms');
    await p.reload();
    await p.waitForFunction(() => globalThis.CR && CR.state.view, null, { timeout: 60000 });
    await idle(p);
    check('after a reload everything is there', (await td(p)) === sum && (await p.evaluate(() => CR.state.step)) === 3);
    // the worker dies: the page starts it again and goes on
    await p.evaluate(() => {
      const W = Worker.prototype.postMessage;
      let n = 0;
      Worker.prototype.postMessage = function (m) {
        if (m.job === 'make' && !n++) return this.onerror({ preventDefault() {}, message: 'out of memory' });
        return W.call(this, m);
      };
    });
    await get(p, '[data-f=ga]');
    check('after a memory failure it tries again by itself', (await p.locator('.msg.bad').count()) === 0);
    await p.context().close();
  };

  // ---------------------------------------------------------------- two months, with coding in Excel between them
  const twoMonths = async () => {
    const p = await open();
    await add(p, [first, ...others]);
    await p.click('#build');
    await idle(p);
    check('month 1 = CJI3', (await td(p)) === costOf(all, mid + '-31') && (await diff(p)) === 0, await td(p));
    await go(p, 3);
    const f = await get(p, '[data-f=material]'),
      g = await get(p, '[data-f=ga]');
    // the team types: an item, a line of its own; and a mapping row in the G&A file
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(f);
    const find = (ws, h) => {
      for (let r = 1; r < 25; r++) {
        const at = {};
        ws.getRow(r).eachCell(
          (c, i) => (at[String((c.value && c.value.richText ? c.value.richText.map((x) => x.text).join('') : c.value) ?? '')] ??= i)
        );
        if (h.every((x) => at[x])) return { r, at };
      }
      throw new Error('no header ' + h);
    };
    const co = wb.getWorksheet('Coding'),
      C = find(co, ['No.', 'Key', 'Default PKG']),
      da = wb.getWorksheet('Data'),
      D = find(da, ['No.', 'Line id']);
    let row = C.r + 1;
    while (!co.getRow(row).getCell(C.at.Key).value) row++;
    const key = String(co.getRow(row).getCell(C.at.Key).value).split('¦')[1];
    [
      ['PKG', 'civ-01'],
      ['MNL', 'MAT'],
      ['Cost element', 'CE-77'],
    ].forEach(([h, v]) => (co.getRow(row).getCell(C.at[h]).value = v));
    let lr = D.r + 1;
    while (!da.getRow(lr).getCell(D.at['Line id']).value) lr++;
    const line = String(da.getRow(lr).getCell(D.at['Line id']).value);
    da.getRow(lr).getCell(D.at.PKG).value = 'LINE-9';
    await wb.xlsx.writeFile(f);
    const wg = new ExcelJS.Workbook();
    await wg.xlsx.readFile(g);
    const ma = wg.getWorksheet('Mapping'),
      M = find(ma, ['SAP cost element', 'Cost element']),
      mapGl = String(ma.getRow(M.r + 1).getCell(M.at['SAP cost element']).value);
    ma.getRow(M.r + 1).getCell(M.at['Cost element']).value = 'SP-28';
    await wg.xlsx.writeFile(g);
    await go(p, 4);
    await add(p, [f, g], '#coded');
    const code = (q) =>
      q.evaluate(
        ([k, l, m]) => {
          const c = CR.state.codes;
          return [
            c.codes.Material[k].pkg,
            c.codes.Material[k].ce,
            (c.lines[l] || {}).pkg,
            Object.entries(c.indgl || {}).find(([, x]) => x.split(' ').includes(m))?.[0],
          ].join(' ');
        },
        [key, line, mapGl]
      );
    check('the codes of the teams came in', (await code(p)) === 'CIV-01 CE-77 LINE-9 SP-28', await code(p));
    check('the cost is the same after Combine', (await td(p)) === costOf(all, mid + '-31') && (await diff(p)) === 0);
    const again = await p.evaluate(() => CR.state.back);
    await add(p, [f], '#coded');
    check('the same coded file twice changes nothing', /0 codes came in/.test(await text(p)), again.map((x) => x[1]).join(' '));
    const rep = await get(p, '#report');
    const S = XLSX.readFile(rep);
    check(
      'the Cost Register opens with its sheets',
      ['Summary', 'PKG Summary', 'Expenses', 'Data', 'Checks'].every((n) => S.SheetNames.includes(n))
    );
    await p.context().close();
    // month 2 on another computer: only that file and the new downloads
    const q = await open();
    await add(q, [rep, later, ...others]);
    check(
      'month 2: no gap, no warning',
      (await q.locator('.msg:not(.ok)').count()) === 0,
      (await q.locator('.msg').allInnerTexts()).join(' ')
    );
    await q.click('#build');
    await idle(q);
    check('month 2 = the full CJI3', (await td(q)) === costOf(all, last + '-31') && (await diff(q)) === 0, await td(q));
    check('month 2: every code is back', (await code(q)) === 'CIV-01 CE-77 LINE-9 SP-28', await code(q));
    // a coded file of the month before is refused
    await go(q, 4);
    await add(q, [f], '#coded');
    check('a coded file of another month is refused', /not read/.test(await text(q)));
    // a phone: nothing wider than the screen
    await q.setViewportSize({ width: 390, height: 800 });
    const wide = [];
    for (let i = 0; i < 5; i++) {
      await go(q, i);
      if (await q.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(i + 1);
    }
    check('no sideways scrolling on a phone', !wide.length, wide.join());
    await q.context().close();
  };
  const res = await Promise.allSettled([whole(), twoMonths()]);
  for (const r of res) if (r.status === 'rejected') check('walked to the end', false, r.reason.stack);
  check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${good} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})();
