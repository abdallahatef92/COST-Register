// =====================================================================================  the one-sheet Register (steps preview only)
// Download register (step 7) writes one Excel sheet people code in; Upload (step 1) reads last month's back. The rules are
// src/registercore.js (RegisterBook, bundled into the --steps page only). A code typed in Excel wins; step 5 fills blank rows.
// Adjustments (pending invoices, unsettled orders, VAT, owner material, depreciation, client deductions) go in as their own
// rows, Source "Adjustment · …", so the sheet totals To date (and what is dated after the cut).
const SREG = { file: undefined, sum: null, busy: false, err: '', read: '' },
  SREG_KEY = 'stpRegister';
const sregOn = () => SUI && typeof RegisterBook !== 'undefined';
const sregCents = (x) => Math.round((Number(x) || 0) * 100),
  sregSum = (list) => list.reduce((t, r) => t + sregCents(r.Amount), 0) / 100;
let SREG_IX = null;
const sregIx = () => SREG_IX || (SREG_IX = new Map(L.id.map((id, i) => [String(id), i])));

// the tool's codes of the lines behind a row – blank where they differ
function sregCodes(is) {
  const c = {};
  is.forEach((i, n) => {
    const it = BK[L.b[i]].items[L.it[i]],
      o = lnO(i) || {},
      v = {
        PKG: o.pkg ?? it.pkg,
        MNL: o.mnl ?? it.mnl,
        'Cost element code': o.ce ?? it.ce,
        Include: (o.inc ?? it.inc) === 'No' ? 'No' : 'Yes',
      };
    for (const k in v) c[k] = !n ? v[k] || '' : c[k] === (v[k] || '') ? c[k] : '';
  });
  return c;
}

// this update's Register rows (coded = with the tool's codes) and the adjustment rows on top of them
function sregRows(coded = true) {
  const G = DATA.REG,
    ix = sregIx(),
    linesOf = (ids) => ids.map((id) => ix.get(id)).filter((i) => i !== undefined),
    counted = (is) => is.reduce((t, i) => t + (R.inc[i] ? R.amt[i] : 0), 0),
    main = RegisterBook.unpack(G.main),
    adj = [];
  const add = (r, kind, amount, id, codes, ids) => {
    if (!sregCents(amount)) return;
    adj.push({
      ...r,
      ...codes,
      Amount: r2(amount),
      Include: 'Yes',
      Source: 'Adjustment · ' + kind,
      Description: 'Adjustment · ' + kind + ' · ' + r.Description,
      ...(ids.length ? {} : { Qty: 0 }),
      'Row ID': id,
      _ids: ids,
    });
  };
  for (const r of main) {
    if (r.Bucket === 'Revenue') {
      // a client deduction counted as cost on step 4: the CJI3 row stays Excluded, its cost comes as an adjustment
      const gl = String(r.GL);
      if (gl[0] === '4' || !HASCD || BK.length <= CDI || !R.cdOnL(String(PER.indexOf(monLab(r.Month + '-01'))), gl)) continue;
      const it = CDB.items.find((x) => x.k === 'CD:' + gl);
      if (it && it.inc !== 'No')
        add(
          { ...r, Bucket: CDB.id, Part: CDB.id },
          ADJK.cd,
          r.Amount,
          'AJ|cd|' + r['Row ID'],
          { PKG: it.pkg, MNL: it.mnl, 'Cost element code': it.ce },
          []
        );
      continue;
    }
    const is = linesOf(r._ids);
    if (!is.length) continue;
    const c = sregCodes(is);
    if (coded) for (const k in c) if (c[k]) r[k] = c[k];
    const delta = counted(is) - (c.Include === 'No' ? 0 : r.Amount);
    if (!sregCents(delta)) continue;
    const kind = is.some((i) => L.b[i] === DEPI && !R.inc[i])
      ? ADJK.dep
      : is.some((i) => R.vin[i] || L.vat[i])
        ? ADJK.vat
        : HASOWN && is.some((i) => ownOn(i))
          ? ADJK.own
          : ADJK.exc;
    add(r, kind, delta, 'AJ|' + kind + '|' + r['Row ID'], c, []);
  }
  for (const r of RegisterBook.unpack(G.uns)) {
    const is = linesOf(r._ids).filter((i) => R.inc[i]);
    if (is.length) add(r, L.b[is[0]] === SUBI ? ADJK.cert : ADJK.ord, counted(is), 'AJ|' + r['Row ID'], sregCodes(is), r._ids);
  }
  return { rows: main.concat(adj), main, adj };
}

// ---- last month's Register: kept in the data file (else this browser)
async function sregLoad() {
  if (SREG.file !== undefined) return SREG.file;
  let f = null;
  try {
    if (DBF.db) f = dbOne('SELECT name, project, at, coded, data FROM register_book WHERE id = 1');
  } catch (e) {
    /* no Register in this data file yet */
  }
  if (!f)
    try {
      f = await idbGet(SREG_KEY);
    } catch (e) {
      /* none */
    }
  SREG.file = f && f.project === META.project ? f : null;
  return SREG.file;
}
async function sregSave(f) {
  if (DBF.db && !DBF.ro) {
    DBF.db.run(
      'CREATE TABLE IF NOT EXISTS register_book(id INTEGER PRIMARY KEY, name TEXT, project TEXT, at TEXT, coded INTEGER, data BLOB)'
    );
    DBF.db.run('INSERT OR REPLACE INTO register_book VALUES (1, ?, ?, ?, ?, ?)', [f.name, f.project, f.at, f.coded, f.data]);
    await dbWrite();
  }
  try {
    await idbSet(SREG_KEY, f);
  } catch (e) {
    /* the data file has it */
  }
  SREG.file = f;
  SREG.sum = null;
}
const sregOpen = async (data) => {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data.slice().buffer);
  } catch (e) {
    throw new Error(
      'Excel file could not be opened (' + e.message + ') – a chart or picture added to it can cause this: move it to another file'
    );
  }
  if (!wb.getWorksheet('Register')) throw new Error('the workbook has no "Register" sheet');
  return wb;
};
const sregCell = (ws, at) => (row, c) => RegisterBook.text(row.getCell(at[c]).value);
const sregFull = (ws, at) => {
  const g = sregCell(ws, at);
  let n = 0;
  ws.eachRow((row, i) => {
    if (i > 1 && ['PKG', 'MNL', 'Cost element code'].every((c) => g(row, c))) n++;
  });
  return n;
};

// codes typed in Excel → the tool: on the item when all its lines agree, else on the line
function sregImport(codes, lineIds, name) {
  const ix = sregIx(),
    excel = new Map(),
    items = new Map(),
    list = [];
  for (const [rid, c] of codes)
    for (const id of lineIds.get(rid) || []) {
      const i = ix.get(id);
      if (i !== undefined) excel.set(i, c);
    }
  for (let i = 0; i < N; i++) {
    const k = L.b[i] + '|' + L.it[i];
    (items.get(k) || items.set(k, []).get(k)).push(i);
  }
  for (const [k, is] of items) {
    if (!is.some((i) => excel.has(i))) continue;
    const [bi, ii] = k.split('|').map(Number),
      it = BK[bi].items[ii];
    for (const f of ['pkg', 'mnl', 'ce', 'inc']) {
      // codes get the tool's one spelling (sf-02 → SF-02); Include stays "Yes" / "No"
      const vals = is.map((i) => (excel.has(i) && excel.get(i)[f] ? (f === 'inc' ? excel.get(i)[f] : canon(f, excel.get(i)[f])) : '')),
        all = vals[0] && vals.every((v) => v === vals[0]);
      if (all && vals[0] !== it[f]) list.push({ t: 'item', bi, ii, f, v: vals[0] });
      is.forEach((i, n) => {
        const v = vals[n],
          o = lnO(i) || {};
        if (v && v !== (o[f] !== undefined ? o[f] : all ? v : it[f])) list.push({ t: 'line', i, f, v });
      });
    }
  }
  if (list.length) change(list, 'Codes from ' + name);
  return list.length;
}

// a Register among the dropped files is read first. All or nothing: if it is not read, nothing else is uploaded either
// (else the update would run without the codes typed in it)
async function sregTake(list) {
  const rest = [];
  let mine = null;
  for (const f of list) {
    const data = /\.xlsx$/i.test(f.name) ? new Uint8Array(await f.arrayBuffer()) : null;
    if (data && RegisterBook.isRegister({ name: f.name, data })) mine = { name: f.name, data };
    else rest.push(f);
  }
  SREG.read = '';
  return mine && !(await sregRead(mine, rest.length)) ? [] : rest;
}
// returns true when its codes were read
async function sregRead(o, others) {
  const stop = () => {
    updClose();
    toast(others ? 'Nothing was uploaded' : `${o.name} was not read`);
    return false;
  };
  updBox('<h3>Reading your Register…</h3><div class="sub">a few seconds</div>');
  await pause(40);
  try {
    if (!DATA.REG || DATA.REG.err)
      throw new Error(DATA.REG ? DATA.REG.err : 'update the register from the SAP files once, then drop it again');
    const wb = await sregOpen(o.data),
      ws = wb.getWorksheet('Register'),
      at = RegisterBook.headerOf(ws),
      g = sregCell(ws, at),
      had = new Set();
    let other = '';
    ws.eachRow((row, n) => {
      if (n === 1) return;
      had.add(g(row, 'Row ID'));
      const p = (g(row, 'WBS element').match(/^[A-Z]-([A-Z0-9]{2,8})[.\-]/) || [])[1];
      if (p && META.project && p !== META.project) other = p;
    });
    if (other && !confirm(`${o.name} is a Register of ${other} – this register is ${META.project}.\n\nRead its codes anyway?`))
      return stop();
    const coded = sregFull(ws, at),
      before = await sregLoad(),
      n = (v) => v.toLocaleString('en-US');
    if (
      before &&
      before.coded > coded &&
      !confirm(
        `${o.name} has ${n(coded)} coded rows – the Register uploaded before (${before.name}) has ${n(before.coded)}.\n\nIt may be an older copy. Use it anyway?`
      )
    )
      return stop();
    const res = RegisterBook.updateRegister(wb, sregRows(false).rows),
      codes = new Map();
    res.warnings.filter((w) => w.type === 'Codes carried over').forEach((w) => had.add(w.id));
    ws.eachRow((row, n) => {
      const id = n > 1 && g(row, 'Row ID');
      if (!id || !had.has(id)) return; // rows new this month hold nothing a person typed
      const inc = g(row, 'Include').toLowerCase();
      codes.set(id, {
        pkg: g(row, 'PKG'),
        mnl: g(row, 'MNL'),
        ce: g(row, 'Cost element code'),
        inc: inc === 'no' ? 'No' : inc === 'yes' ? 'Yes' : '',
      });
    });
    await sregSave({ name: o.name, project: META.project, at: new Date().toISOString(), coded, data: o.data });
    updClose();
    if (!sregImport(codes, res.lineIds, o.name)) toast(`${o.name} read – its codes are the same as in the tool`);
    SREG.read = o.name;
    render();
    return true;
  } catch (e) {
    console.error(e);
    updBox(
      `<h3>Could not read the Register</h3><div class="sub bad">${esc(String(e.message || e))}</div><div class="sub">${esc(o.name)}: nothing was read from it${others ? ', and the other files were not uploaded' : ''}. Fix it in Excel, save, and drop it again with <b>Upload files</b>.</div><div class="bt"><button data-upd="x">Close</button></div>`
    );
    return false;
  }
}

// last month's workbook (or a new one) with this update's rows – ties to CJI3 or throws
async function sregBuild(prev) {
  const G = DATA.REG;
  if (G.bad.length) throw new Error(`a CJI3 file does not add up to its SAP total (${G.bad[0]})`);
  const wb = prev ? await sregOpen(prev) : RegisterBook.newBook(ExcelJS);
  if (prev) {
    const ws = wb.getWorksheet('Register'),
      g = sregCell(ws, RegisterBook.headerOf(ws)),
      had = new Set();
    ws.eachRow((row) => had.add(g(row, 'Source')));
    if (had.has('Subcontractor service') && !G.prog)
      throw new Error('last month had subcontractor services – upload ZSCPRG01 in step 1 first');
    if (had.has('Order breakdown') && !G.z) throw new Error('last month had order breakdowns – upload ZINTC1 in step 1 first');
  }
  const res = RegisterBook.updateRegister(wb, sregRows().rows);
  if (sregCents(res.covered) !== sregCents(G.cji)) throw new Error(`the sheet differs from CJI3 by ${fmt2(res.covered - G.cji)}`);
  return { wb, res };
}
async function sregDownload() {
  if (SREG.busy) return;
  SREG.busy = true;
  SREG.err = '';
  toast('Building the Register…');
  render();
  await new Promise((r) => setTimeout(r, 60));
  try {
    const f = await sregLoad(),
      { wb, res } = await sregBuild(f && f.data),
      bytes = await RegisterBook.setFilter(await wb.xlsx.writeBuffer(), res.filter.colId, res.filter.month),
      diff = res.included - (R.toDate + R.pend);
    dl(
      new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `Register_${META.project}_${monLab(ST.cut)}.xlsx`
    );
    try {
      localStorage.setItem(JOBK(), ST.cut);
    } catch (e) {
      /* this browser only */
    }
    renderJob();
    toast(
      Math.abs(diff) < 1
        ? `Register downloaded – total ${fmt(res.included)} ✓`
        : `Register downloaded – its total differs from To date by ${fmt2(diff)}`
    );
  } catch (e) {
    console.error(e);
    SREG.err = String(e.message || e);
  }
  SREG.busy = false;
  render();
}

// what last month's Register becomes with this update – for the card on Upload
const sregKey = () => [META.buildId, SREG.file && SREG.file.at, ST.cut, ST.log.length, (ST.log[ST.log.length - 1] || {}).at].join('|');
async function sregStats() {
  if (!SREG.file || SREG.busy) return;
  SREG.busy = true;
  const key = sregKey();
  await new Promise((r) => setTimeout(r, 60));
  try {
    const wb = await sregOpen(SREG.file.data),
      ws = wb.getWorksheet('Register'),
      kept = sregFull(ws, RegisterBook.headerOf(ws)),
      res = RegisterBook.updateRegister(wb, sregRows().rows);
    SREG.sum = {
      key,
      before: res.before,
      kept,
      open: res.addedOpen,
      earlier: Object.entries(res.uncoded).reduce((t, [m, n]) => t + (m < res.newest ? n : 0), 0),
      changed: res.changed,
      gone: res.gone,
    };
  } catch (e) {
    SREG.sum = { key, err: String(e.message || e) };
  }
  SREG.busy = false;
  render();
}

// ---- step 1 Upload: the card above the CJI3 file
function sregCard() {
  if (!sregOn()) return '';
  if (SREG.file === undefined) {
    sregLoad().then(() => render());
    return '';
  }
  const f = SREG.file,
    card = (cls, body) =>
      `<div class="stpmain sregc${cls}"><div class="stpic">XLSX</div><div style="min-width:0;flex:1"><div class="stpk">LAST MONTH’S REGISTER – WITH YOUR CODES</div>${body}</div></div>`;
  if (!f)
    return '<div class="sregnone help"><b>Last month’s Register: none yet.</b> Once you have coded one, drop it in <b>Upload files…</b>, alone or with the SAP files.</div>';
  const s = SREG.sum && SREG.sum.key === sregKey() ? SREG.sum : null,
    n = (v) => v.toLocaleString('en-US');
  if (!s) sregStats();
  const chips = s && !s.err ? [] : null;
  if (chips && s.earlier) chips.push(`⚠ ${n(s.earlier)} rows in earlier months not coded`);
  if (chips && (s.changed || s.gone))
    chips.push(
      `${[s.changed ? plural(s.changed, 'amount') + ' changed' : '', s.gone ? n(s.gone) + ' not in SAP' : ''].filter(Boolean).join(', ')} – see the notes on Amount`
    );
  return card(
    '',
    `<div style="font-size:18px;font-weight:800;overflow-wrap:anywhere">${esc(f.name)} ${!s ? '' : s.err ? '<span class="stpst a">To check</span>' : '<span class="stpst g">Codes read</span>'}</div><div class="help">uploaded ${esc(dLong(String(f.at).slice(0, 10)))}</div>` +
      (!s
        ? '<div class="help">Comparing it with this update…</div>'
        : s.err
          ? `<div class="help sregbad">⚠ ${esc(s.err)}</div>`
          : `<div class="help">${n(s.before)} rows · ${n(s.kept)} with codes · <b>${n(s.open)} new rows to code</b></div>${chips.length ? `<div class="sregch">${chips.map((c) => `<span class="stpst a">${esc(c)}</span>`).join('')}</div>` : ''}`) +
      '<div class="help">A newer copy? Drop it in <b>Upload files…</b>, alone or with the SAP files.</div>'
  );
}

// ---- step 7 Download register
function sregPage() {
  const G = DATA.REG,
    report = `<div class="help sregrep"><b>Report workbook</b> – Summary, Expenses, PKG summary, PO register and the checks, as today. <a class="lk" data-stpx="1" role="button" tabindex="0">⇩ Download report workbook</a></div>`,
    wrap = (body) => `<div class="stp"><div class="stpx"><h3>Download register</h3>${body}${report}</div></div>`;
  if (!G || G.err)
    return wrap(
      G
        ? `<p class="help sregbad">⚠ The Register could not be made: ${esc(G.err)}</p>`
        : `<p class="help">This update was made before the Register – update it once from its SAP files.</p><button class="pri" data-sreg="rebuild">Update from the SAP files</button>`
    );
  if (SREG.file === undefined) sregLoad().then(() => render());
  const X = sregRows(),
    n = (v) => v.toLocaleString('en-US'),
    newest = X.main.reduce((m, r) => (r.Month > m ? r.Month : m), ''),
    month = newest ? monLab(newest + '-01') : '',
    total = sregSum(X.rows.filter((r) => r.Include !== 'No')),
    left = sregSum(X.main.filter((r) => r.Include === 'No' && r.Part !== 'Excluded')),
    plus = sregSum(X.adj),
    off = total - (R.toDate + R.pend),
    cji = sregSum(X.main) - G.cji,
    blank = X.rows.filter((r) => r.Include !== 'No' && !(r.PKG && r.MNL && r['Cost element code'])).length,
    bad = SREG.err || (SREG.sum && SREG.sum.err);
  const sum = [
    `CJI3 ${fmt(META.cost)}`,
    sregCents(R.cdOut) ? `− client deductions ${fmt(R.cdOut)}` : '',
    sregCents(left) ? `− left out (Include = No) ${fmt(left)}` : '',
    X.adj.length ? `+ ${n(X.adj.length)} adjustment rows ${fmt(plus)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return wrap(
    `<p class="help">One Excel sheet, <b>Register</b>: every CJI3 line, with subcontractor services and order charges broken out. All months; it opens on ${esc(month)}. Type the codes in the blue columns and save. Next month, upload it in step 1 with the new SAP files.</p>` +
      `<p class="help">${n(X.rows.length)} rows · ${n(X.main.filter((r) => r.Month === newest).length)} in ${esc(month)} · difference to CJI3 <b>${Math.abs(cji) < 0.01 ? '0.00 ✓' : fmt2(cji)}</b><br>` +
      `Total <b>${fmt(total)}</b> = ${sum}.${Math.abs(off) >= 1 ? ` <span class="sregbad">⚠ differs from To date by ${fmt2(off)}</span>` : ''}${sregCents(R.pend) ? ` ${fmt(R.pend)} of it is dated after the cut.` : ''} Revenue and client deductions are in the sheet, marked Excluded.<br>` +
      (SREG.file
        ? `Built on <b>${esc(SREG.file.name)}</b>: codes typed there are kept; step 5 fills blank rows only.`
        : 'No earlier Register uploaded: step 5 codes are filled in.') +
      `</p>${stpXCheck(blank)}${bad ? `<p class="help sregbad">⚠ ${SREG.err ? 'Not downloaded: ' : ''}${esc(bad)}</p>` : ''}<button class="pri" data-sreg="dl"${SREG.busy ? ' disabled' : ''}>⇩ Download register</button>`
  );
}
function sregClick(k) {
  if (k === 'dl') sregDownload();
  else if (k === 'rebuild') updRebuild();
}
// a Register dropped on the start page, with the SAP files: read once the register is open
if (sregOn())
  idbGet('stpRegPending')
    .then(async (p) => {
      if (!p) return;
      await idbSet('stpRegPending', null);
      await sregRead(p);
    })
    .catch(() => {
      /* none */
    });
