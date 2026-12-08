// =====================================================================================  Check › Data log + saving to the data file (SQLite .db)
// The log of this build comes with the build (META.dlog). The data file adds the earlier builds: what changed since the last one.
const DLSRC = {
  cji3: 'CJI3',
  zscprg01: 'ZSCPRG01',
  zscsrv1: 'ZSCSRV1',
  zscd04: 'ZSCD04',
  zintc1: 'ZINTC1',
  mb52: 'MB52',
  me2n: 'ME2N',
  prev: 'Last report',
};
const DLWHAT = {
  cji3: 'actual cost line items',
  zscprg01: 'subcontractor invoices',
  zscsrv1: 'PO services',
  zscd04: 'subcontractor deductions (not in cost)',
  zintc1: 'internal orders (equipment, fuel, fleet, house rent)',
  mb52: 'stock – material groups',
  me2n: 'purchase orders – material groups',
  prev: 'your codes of last month',
};
const ymLbl = (ym) => (ym ? MON[+ym.slice(5, 7) - 1] + '-' + ym.slice(2, 4) : '');
const latestId = () => {
  const r = DBF.db && dbOne('SELECT max(id) AS id FROM builds');
  return r ? r.id : 0;
};
// codes into the data file: the codes of this build (JSON, as the Save file) and, for the latest build, the codes as tables for SQL
async function dbSave() {
  if (!DBF.db || DBF.ro) return;
  if (DBF.busy) {
    DBF.again = true;
    return DBF.busy;
  }
  let done;
  DBF.busy = new Promise((r) => {
    done = r;
  });
  try {
    const s = snapshot();
    DBF.db.run('BEGIN');
    DBF.db.run('UPDATE builds SET codes = ?, codes_at = ? WHERE id = ?', [JSON.stringify(s), s.at, DBF.cur]);
    if (DBF.cur === latestId()) {
      DBF.db.run('DELETE FROM codes');
      const st = DBF.db.prepare('INSERT INTO codes VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      BK.forEach((b) =>
        b.items.forEach((it) => st.run([b.id, it.k, itemCode(it), itemDesc(it), it.div || '', it.pkg || '', it.mnl || '', it.ce || '']))
      );
      st.free();
      DBF.db.run('DELETE FROM line_codes');
      const so = DBF.db.prepare('INSERT INTO line_codes VALUES (?, ?, ?, ?)');
      Object.entries(OVR).forEach(([id, o]) => {
        if (o && (o.pkg || o.mnl || o.ce)) so.run([id, o.pkg || null, o.mnl || null, o.ce || null]);
      });
      so.free();
    }
    DBF.db.run('COMMIT');
  } catch (e) {
    try {
      DBF.db.run('ROLLBACK');
    } catch (x) {
      /* none */
    }
    console.error(e);
  }
  if (await dbWrite()) setDirty(0);
  DBF.busy = false;
  done();
  if (DBF.again) {
    DBF.again = false;
    return dbSave();
  }
  renderStatus();
  navBadges();
} // a change made while saving is saved right after
// the lines of this build (the latest) as a table, and what changed in closed months against the build before
function dbFillLines() {
  if (!DBF.db || DBF.ro || DBF.cur !== latestId() || dbOne('SELECT 1 AS x FROM lines WHERE build_id = ? LIMIT 1', [DBF.cur])) return;
  const prev = dbOne(
    'SELECT DISTINCT l.build_id AS id, b.cut FROM lines l JOIN builds b ON b.id = l.build_id WHERE l.build_id < ? ORDER BY l.build_id DESC LIMIT 1',
    [DBF.cur]
  );
  const ds = (d) => (d ? String(d).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') : '');
  DBF.db.run('BEGIN');
  if (prev) {
    const pm = new Map();
    dbRows('SELECT line_id, month, amount, source FROM lines WHERE build_id = ?', [prev.id]).forEach((r) => pm.set(r.line_id, r));
    const pc = String(prev.cut).slice(0, 7),
      seen = new Set();
    const ch = DBF.db.prepare('INSERT INTO changes VALUES (?, ?, ?, ?, ?, ?)');
    for (let i = 0; i < N; i++) {
      const id = String(L.id[i]),
        ym = ds(L.d[i]).slice(0, 7);
      if (!ym || ym > pc) continue;
      const o = pm.get(id),
        src = S[L.src[i]] || 'CJI3';
      seen.add(id);
      if (!o) ch.run([DBF.cur, src, 'new in a closed month', ym, id, r2(L.amt[i])]);
      else if (Math.abs(o.amount - L.amt[i]) >= 0.01) ch.run([DBF.cur, src, 'amount changed', ym, id, r2(L.amt[i] - o.amount)]);
    }
    for (const [id, o] of pm) if (o.month && o.month <= pc && !seen.has(id)) ch.run([DBF.cur, o.source, 'gone', o.month, id, -o.amount]);
    ch.free();
  }
  DBF.db.run('DELETE FROM lines'); // the lines table holds the latest build; older builds stay complete in builds.data
  const st = DBF.db.prepare('INSERT INTO lines VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < N; i++) {
    const it = BK[L.b[i]].items[L.it[i]],
      d = ds(L.d[i]);
    st.run([
      DBF.cur,
      String(L.id[i]),
      d,
      d.slice(0, 7),
      BK[L.b[i]].id,
      it.k,
      itemCode(it),
      S[L.desc[i]] || itemDesc(it),
      S[L.ce[i]],
      S[L.cen[i]],
      L.amt[i],
      L.qty[i],
      S[L.wbs[i]],
      S[L.po[i]],
      S[L.ty[i]],
      S[L.src[i]] || 'CJI3',
    ]);
  }
  st.free();
  DBF.db.run('COMMIT');
}
// the Tool opens from the data file: codes of this build (when newer than this browser), lines table, status
function dbStart(late) {
  AS.ready = true;
  // the file's codes win when they are newer than what this browser had before opening (the automatic first-time changes do not count);
  // connected later (first click): changes you made meanwhile win and go to the file
  const c = dbCodes(DBF.cur),
    mine = late && DIRTY > 0;
  if (!mine && c && c.codes && (DBF.ro || !AS.locAt || (c.at || '') > AS.locAt)) {
    applySnap(c, true);
    undo = [];
    redo = [];
    if (!DBF.ro) persist();
    compute();
  }
  try {
    dbFillLines();
  } catch (e) {
    console.error(e);
  }
  if (!DBF.ro && (!c || mine)) dbSave();
  else dbWrite().then(() => renderStatus());
  render();
}
// opened from this browser's copy of the last build: the first click (or key) reconnects the data file – the browser asks once ("Allow on every visit")
async function dbConnect() {
  const h = DBF.pendH;
  if (!h || DBF.connecting) return;
  DBF.connecting = true;
  let ok = false;
  try {
    ok = await dbUseHandle(h, true);
  } catch (e) {
    console.error(e);
  }
  DBF.connecting = false;
  if (!ok) {
    DBF.st = 'perm';
    renderStatus();
    return;
  }
  const top = dbBuilds()[0];
  DBF.pendH = null;
  if (!top || top.id !== DBF.cacheId) {
    sessionStorage.setItem('crOpen', '');
    location.reload();
    return;
  } // the file holds a newer build (another PC): open that one
  DBF.cur = top.id;
  dbStart(true);
  toast('Connected to ' + DBF.name);
}
function dbWait() {
  AS.ready = true;
  const go = () => {
    document.removeEventListener('pointerdown', go, true);
    document.removeEventListener('keydown', go, true);
    dbConnect();
  };
  document.addEventListener('pointerdown', go, true);
  document.addEventListener('keydown', go, true);
  render();
}
// side navigation › Data file
$('bDb').onclick = (e) => {
  e.stopPropagation();
  let m = $('dbm');
  if (!m) {
    m = document.createElement('div');
    m.id = 'dbm';
    m.className = 'dbm';
    document.body.appendChild(m);
  }
  if (m.classList.contains('on')) {
    m.classList.remove('on');
    return;
  }
  const r = $('bDb').getBoundingClientRect(),
    bs = DBF.db ? dbBuilds() : [];
  const nm = DBF.db ? DBF.name : DBF.pendH ? DBF.pendH.name : '',
    st = DBF.db
      ? `${esc(bs[0] ? bs[0].project : '')} register · ${bs.length} update${bs.length === 1 ? '' : 's'} · cut ${esc(bs[0] ? bs[0].cut : '')}${DBF.at ? ' · saved ' + DBF.at : ''}`
      : DBF.pendH
        ? 'click anywhere to reconnect'
        : 'your work is only in this browser';
  m.innerHTML = `<div class="dbh"><span class="dbi">🗄</span><div><b>${nm ? esc(nm) : 'No data file'}</b><div class="s">${st}</div></div></div>
    <button data-dbm="open">Open another data file…</button><button data-dbm="new">New data file…</button><button data-dbm="copy"${DBF.db ? '' : ' disabled'}>Download a copy</button><button data-dbm="log">Data log (updates)</button>`;
  m.style.left = r.right + 8 + 'px';
  m.style.bottom = Math.max(8, innerHeight - r.bottom) + 'px';
  m.classList.add('on');
};
document.addEventListener('click', (e) => {
  const m = $('dbm');
  if (!m || !m.classList.contains('on')) return;
  const b = e.target.closest('[data-dbm]');
  if (!b) {
    if (!e.target.closest('#dbm')) m.classList.remove('on');
    return;
  }
  m.classList.remove('on');
  const k = b.dataset.dbm;
  if (k === 'open') dbMenuOpen();
  else if (k === 'new') dbMenuNew();
  else if (k === 'copy') dbDownload();
  else {
    ST.tab = 'dlog';
    sel.clear();
    render();
  }
});
async function dbMenuOpen() {
  if (!window.showOpenFilePicker) {
    toast('Use Chrome or Edge to switch the data file inside the Tool – or New build › Open…');
    return;
  }
  let h;
  try {
    [h] = await window.showOpenFilePicker({ types: DB_TYPES, multiple: false });
  } catch (e) {
    return;
  }
  if (await dbUseHandle(h, true)) {
    if (!dbBuilds().length) {
      DBF.cur = await dbAddBuild(DATA, '__VER__');
      dbFillLines();
      await dbSave();
    }
    sessionStorage.setItem('crOpen', '');
    location.reload();
  }
}
async function dbMenuNew() {
  if (!(await dbPickCreate(META.project))) return;
  DBF.ro = false;
  DBF.pendH = null;
  DBF.cur = await dbAddBuild(DATA, '__VER__');
  dbFillLines();
  await dbSave();
  try {
    await idbSet('dbCache', { name: DBF.name, id: DBF.cur, data: DATA });
  } catch (e) {
    /* none */
  }
  render();
  toast('New data file ' + DBF.name + ' – the register and your codes are in it');
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-dbgo]');
  if (!g) return;
  const k = g.dataset.dbgo;
  if (k === 'dl') {
    dbDownload();
    setDirty(0);
    renderStatus();
    return;
  }
  if (k === 'latest' || k === 'open') {
    sessionStorage.setItem('crOpen', k === 'open' ? g.dataset.id : '');
    location.reload();
    return;
  }
  if (k === 'more') {
    const t = g.closest('.dlcard').querySelector('.dlmore');
    if (t) t.hidden = !t.hidden;
  }
});

// a build's SAP files in one cell: the new ones by name, how many kept from the build before, how many replaced
const bfSum = (id) => {
  const f = dbBuildFiles(id);
  if (!f.length) return '<span class="help">not kept (before v3.4)</span>';
  const n = f.filter((x) => x.role === 'new'),
    k = f.filter((x) => x.role === 'kept').length,
    r = f.filter((x) => x.role === 'replaced');
  return `${n.map((x) => `<span class="srct un" title="${esc(x.name)}">+ ${esc(x.kind.toUpperCase())}${x.first ? ' ' + esc(x.first.slice(2)) + (x.last && x.last !== x.first ? '…' + esc(x.last.slice(2)) : '') : ''}</span>`).join(' ')}${k ? ` <span class="help">${k} kept</span>` : ''}${r.length ? ` <span class="help" title="${esc(r.map((x) => x.name).join(', '))}">· ${r.length} replaced</span>` : ''}`;
};
// the Data log's words for a file: its cut type, the months it covers, and its check (overlap / after the cut / ✓)
function dlHelp(D, cutYm) {
  const tag = (c) =>
    `<span class="dtg ${/^Cumulative/.test(c) ? 'cum' : /^Fiscal/.test(c) ? 'fy' : /^One month/.test(c) ? 'mon' : /^Budget/.test(c) ? 'bud' : 'snap'}">${esc(c)}</span>`;
  const covers = (f) =>
    f.src === 'zscprg01'
      ? `${ymLbl(f.first)} – ${ymLbl(f.last)} · ${fmt(f.pos)} POs · ${fmt(f.certs)} invoices`
      : f.first
        ? `${ymLbl(f.first)} – ${ymLbl(f.last)}`
        : f.src === 'prev'
          ? ''
          : 'as of the download';
  const ovOf = (f) => (D.ovl || []).filter((o) => o.src === f.src && (o.a === f.name || String(o.b).includes(f.name)));
  const chk = (f) => {
    const o = ovOf(f);
    if (o.length)
      return `<span class="bad" title="${esc(o.map((x) => `${ymLbl(x.from)}${x.to !== x.from ? '–' + ymLbl(x.to) : ''}: ${x.rule}`).join('\n'))}">⚠ overlap ${o.map((x) => ymLbl(x.from) + (x.to !== x.from ? '–' + ymLbl(x.to) : '')).join(', ')} · ${esc(o[0].rule)}</span>`;
    if (f.note) return `<span class="help">${esc(f.note)}</span>`;
    if (f.last && f.last > cutYm && f.src !== 'zscprg01') return `<span class="help">${ymLbl(f.last)} after the cut</span>`;
    return '<span class="ok">✓</span>';
  };
  return { tag, covers, chk };
}
// Against the last update (data file only): what each source added after the last cut, and that closed months did not change.
// full = the Data log (with the notes when there is no data file); else only the card itself, or nothing
function dlAgainst(full) {
  let h = '';
  const prev = DBF.db ? dbOne('SELECT id, built, cut FROM builds WHERE id < ? ORDER BY id DESC LIMIT 1', [DBF.cur]) : null;
  if (!DBF.db && DBF.pendH)
    h = `<div class="dlcard"><div class="dlh"><h3>Against the last update</h3></div><div class="dln">Click anywhere to reconnect <b>${esc(DBF.pendH.name)}</b> – then this card compares with the last build.</div></div>`;
  else if (!full && !DBF.db) h = '';
  else if (!DBF.db)
    h += `<div class="dlcard"><div class="dlh"><h3>Against the last update</h3></div><div class="dln">No data file yet – the register and its update log are kept in a data file on your computer. <a class="lk" data-asgo="pick">Create the data file</a> and after next month's update this card shows what changed.</div></div>`;
  else if (!prev && !full) h = '';
  else if (!prev)
    h += `<div class="dlcard"><div class="dlh"><h3>Against the last update</h3><span class="help">${esc(DBF.name)}</span></div><div class="dln">This is the first update of the register – after next month's update this card shows what changed.</div></div>`;
  else {
    const pc = String(prev.cut).slice(0, 7),
      sum = (id, src, w) =>
        dbOne(
          `SELECT coalesce(sum(amount), 0) AS a, coalesce(sum(n), 0) AS n FROM coverage WHERE build_id = ? AND source = ?${w || ''}`,
          w ? [id, src, pc] : [id, src]
        ) || { a: 0, n: 0 };
    const ln = [];
    const add = (src, a, b, nw, closed, note) =>
      ln.push(
        `<tr><td class="src">${src}</td><td class="n">${a}</td><td class="n">${b}</td><td class="n">${nw}</td><td class="n ${closed && closed !== '0' ? 'bad' : 'ok'}">${closed || '0'}</td><td>${note}</td></tr>`
      );
    const chg = dbRows('SELECT source, kind, month, line_id, amount FROM changes WHERE build_id = ? ORDER BY abs(amount) DESC', [DBF.cur]);
    ['cji3', 'zintc1'].forEach((k) => {
      const a = sum(prev.id, k).a,
        b = sum(DBF.cur, k).a;
      if (!a && !b) return;
      const ca = sum(prev.id, k, ' AND month <= ?').a,
        cb = sum(DBF.cur, k, ' AND month <= ?').a,
        d = r2(cb - ca);
      add(
        DLSRC[k],
        fmt(a),
        fmt(b),
        fmt(b - cb),
        Math.abs(d) >= 1 ? fmt(d) : '0',
        Math.abs(d) >= 1
          ? `<span class="bad">⚠ closed months changed${k === 'cji3' && chg.length ? ` – ${chg.length} lines` : ''}</span>`
          : '<span class="ok">✓ closed months unchanged</span>'
      );
    });
    const cp = dbRows('SELECT po, serial, amount FROM certificates WHERE build_id = ?', [prev.id]),
      cn = dbRows('SELECT po, serial, amount, cert_date FROM certificates WHERE build_id = ?', [DBF.cur]);
    if (cp.length || cn.length) {
      const pm = new Map(cp.map((c) => [c.po + '|' + c.serial, c.amount])),
        rev = cn.filter((c) => pm.has(c.po + '|' + c.serial) && Math.abs(pm.get(c.po + '|' + c.serial) - c.amount) >= 1),
        nw = cn.filter((c) => !pm.has(c.po + '|' + c.serial));
      add(
        'ZSCPRG01',
        fmt(cp.length) + ' invoices',
        fmt(cn.length) + ' invoices',
        '+' + nw.length,
        rev.length ? rev.length + ' revised' : '0',
        rev.length
          ? `<span class="bad">⚠ ${rev
              .slice(0, 3)
              .map((c) => `PO ${esc(c.po)} invoice ${esc(c.serial)}`)
              .join(', ')}${rev.length > 3 ? ' …' : ''} changed</span>`
          : '<span class="ok">✓ no invoice changed</span>'
      );
    }
    h += `<div class="dlcard"><div class="dlh"><h3>Against the last update</h3><span class="help">${esc(prev.built)} · cut ${esc(prev.cut)} – from ${esc(DBF.name)}</span></div>
      <table class="dlt"><tr><th>Source</th><th class="n">Last update</th><th class="n">This update</th><th class="n">New months (after ${ymLbl(pc)})</th><th class="n">Earlier months changed</th><th>Note</th></tr>${ln.join('')}</table>
      <div class="dln">Cumulative sources: the month = this update − last update. A change in a closed month is shown, never hidden.${chg.length ? ` <a class="lk" data-dbgo="more">Show the ${chg.length} lines ›</a>` : ''}</div>
      ${
        chg.length
          ? `<div class="dlmore" hidden><table class="dlt"><tr><th>Source</th><th>What</th><th>Month</th><th>Line</th><th class="n">Amount</th></tr>${chg
              .slice(0, 300)
              .map(
                (c) =>
                  `<tr><td>${esc(c.source)}</td><td>${esc(c.kind)}</td><td>${ymLbl(c.month)}</td><td>${esc(c.line_id)}</td><td class="n">${fmt2(c.amount)}</td></tr>`
              )
              .join('')}</table></div>`
          : ''
      }</div>`;
  }
  return h;
}
// the data flow in three groups – SAP actuals (built into the register) · SAP lookups · budget and your work (read in the
// register, kept in the data file with your codes); only what is in use, as on the start page
const DLGRP = [
  ['SAP – actuals', 'built into the register', ['cji3', 'zscprg01', 'zintc1']],
  ['SAP – lookups', 'names, groups, types of works and deductions', ['mb52', 'me2n', 'zscsrv1', 'zscd04']],
  ['Budget & your work', 'read in the register, kept in the data file with your codes', ['zsdps', 'bud', 'prev']],
];
// ex(o) draws a budget row from { src, file, covers, cut, rows, amt, merge, chk }
function dlFlow(D, row, ex, cols = 9) {
  const extra = [];
  if (ST.res)
    extra.push(
      ex({
        src: 'ZSDPS',
        file: ST.res.file,
        covers: `${[...new Set(ST.res.boq.map((b) => ST.res.s[b[0]]))].map((d) => 'sales doc. ' + d).join(' · ')} · ${fmt(ST.res.boq.length)} BOQ lines`,
        cut: 'Budget · selling BOQ + cost estimates',
        rows: ST.res.r.length,
        amt: ST.res.sell,
        merge: 'Latest read wins · Reports › Resources · read ' + String(ST.res.at).slice(0, 10),
        chk: '<span class="help">OVM apart</span>',
      })
    );
  if (ST.bud)
    extra.push(
      ex({
        src: 'Cost report',
        file: ST.bud.file || '',
        covers: `${fmt((ST.bud.items || []).length)} BOQ items · ${fmt((ST.bud.res || []).length)} resources`,
        cut: 'Budget · cost report',
        rows: (ST.bud.res || []).length,
        amt: (ST.bud.res || []).reduce((x, r) => x + (r.bac || 0), 0),
        merge: 'Latest read wins · Budget · read ' + String(ST.bud.at || '').slice(0, 10),
        chk: '<span class="ok">✓</span>',
      })
    );
  return DLGRP.map(([t, d, ks]) => {
    const r = [
      ...(D.files || []).filter((f) => ks.includes(f.src) && f.src !== 'prev').map(row),
      ...(ks.includes('zsdps') ? extra : []),
      ...(D.files || []).filter((f) => ks.includes(f.src) && f.src === 'prev').map(row),
    ];
    return r.length ? `<tr class="dlsec"><td colspan="${cols}">${esc(t)} <span>${esc(d)}</span></td></tr>${r.join('')}` : '';
  }).join('');
}
function renderDlog() {
  const D = META.dlog || { files: [], cov: {}, ovl: [] },
    el = $('dlog'),
    cutYm = String(ST.cut).slice(0, 7),
    { tag, covers, chk } = dlHelp(D, cutYm);
  const row = (f) =>
    `<tr><td class="src">${DLSRC[f.src] || esc(f.src)}</td><td dir="auto">${esc(f.name)}</td><td>${covers(f)}</td><td>${tag(f.cut)}</td><td class="n">${f.rows == null ? '–' : fmt(f.rows)}</td><td class="n">${f.used == null ? '–' : fmt(f.used)}</td><td class="n">${f.amt == null ? '–' : fmt(f.amt)}</td><td class="mg">${esc(f.merge)}</td><td>${chk(f)}</td></tr>`;
  const rows = dlFlow(
    D,
    row,
    (o) =>
      `<tr><td class="src">${esc(o.src)}</td><td dir="auto">${esc(o.file)}</td><td>${esc(o.covers)}</td><td>${tag(o.cut)}</td><td class="n">${fmt(o.rows)}</td><td class="n">${fmt(o.rows)}</td><td class="n">${fmt(o.amt)}</td><td class="mg">${esc(o.merge)}</td><td>${o.chk}</td></tr>`
  );
  const ok = Math.abs(R.diff) < 0.01;
  let h = `<div class="dlcard"><div class="dlh"><h3>This update – ${esc(META.built)}</h3><span class="help">which file gave what · how each source is cut and merged</span><span class="sp"></span><b class="${ok ? 'ok' : 'bad'}">Difference to CJI3: ${ok ? '0.00' : fmt2(R.diff)}</b></div>
    <table class="dlt"><tr><th>Source</th><th>File</th><th>Covers</th><th>Cut type (found)</th><th class="n">Rows</th><th class="n">Used</th><th class="n">Amount</th><th>How it is merged</th><th>Check</th></tr>${rows}</table></div>`;
  // coverage by month
  const srcs = ['cji3', 'zscprg01', 'zintc1'].filter((k) => D.cov && D.cov[k] && Object.keys(D.cov[k]).length);
  if (srcs.length) {
    const all = srcs.flatMap((k) => Object.keys(D.cov[k])).sort(),
      months = [];
    let [y, m] = all[0].split('-').map(Number);
    const z = all[all.length - 1];
    for (let g = 0; g < 120; g++) {
      const ym = y + '-' + String(m).padStart(2, '0');
      months.push(ym);
      if (ym >= z) break;
      if (++m > 12) {
        m = 1;
        y++;
      }
    }
    const COL = ['#5B8BD9', '#C9A227', '#9A7BD0', '#2A9D8F', '#E07A5F', '#6D7B8D'],
      fl = (k) => D.files.filter((f) => f.src === k);
    const lab = (k, i) => {
      const f = fl(k)[i];
      return f && /^Fiscal year (\d{4})/.test(f.cut) ? f.cut.slice(-4) : String(i + 1);
    };
    const cell = (k, ym) => {
      const c = D.cov[k][ym],
        cut = ym === cutYm ? ' cut' : '';
      if (!c) return `<td><div class="cl x${cut}">–</div></td>`;
      if (k === 'zscprg01')
        return `<td><div class="cl b${cut}" title="${c.n} invoices dated ${ymLbl(ym)} · ${fmt(c.amt)}">${c.n}</div></td>`;
      if (c.f.length > 1)
        return `<td><div class="cl ov${cut}" title="${esc(c.f.map((i) => fl(k)[i].name).join(' + '))}">${c.f.map((i) => lab(k, i)).join('+')}</div></td>`;
      const i = c.f[0];
      return `<td><div class="cl${cut}" style="background:${COL[(k === 'zintc1' ? 1 + i : i) % COL.length]}" title="${esc(fl(k)[i].name)} · ${fmt(c.n)} lines · ${fmt(c.amt)}">${lab(k, i)}</div></td>`;
    };
    const lg = [
      ...srcs
        .filter((k) => k !== 'zscprg01')
        .flatMap((k) =>
          fl(k).map(
            (f, i) =>
              `<span><i style="background:${COL[(k === 'zintc1' ? 1 + i : i) % COL.length]}"></i>${DLSRC[k]} ${lab(k, i)} = ${esc(f.name)}</span>`
          )
        ),
      ...(srcs.includes('zscprg01')
        ? [
            '<span><i style="background:#7FB069"></i>ZSCPRG01: number = invoices dated in that month, all POs (each PO has its own serial 1, 2, 3 …)</span>',
          ]
        : []),
      '<span><i style="background:#B42318"></i>two files for the same month</span>',
      '<span><i style="background:#E5E7EB"></i>no data</span>',
    ];
    h += `<div class="dlcard"><div class="dlh"><h3>Coverage by month</h3><span class="help">each box = the file that gave that month · red = two files for the same month · grey = missing · gold line = cut month</span></div>
      <div class="dlsc"><table class="dlcov"><tr><td></td>${months.map((ym) => `<td class="help${ym === cutYm ? ' cm' : ''}">${ymLbl(ym)}${ym === cutYm ? ' ▼' : ''}</td>`).join('')}</tr>
      ${srcs.map((k) => `<tr><td class="src">${DLSRC[k]}</td>${months.map((ym) => cell(k, ym)).join('')}</tr>`).join('')}</table></div><div class="dlg">${lg.join('')}</div></div>`;
  }
  h += dlAgainst(true);
  // builds in the data file
  if (DBF.db) {
    const bs = dbBuilds();
    h += `<div class="dlcard"><div class="dlh"><h3>Updates</h3><span class="help">${esc(DBF.name)} – the register of ${esc(META.project)}, your codes and this log · open it in DB Browser for SQLite or Power BI (view <b>expenses</b>)</span></div>
      <table class="dlt"><tr><th>Updated</th><th>Cut</th><th class="n">CJI3 cost</th><th class="n">Change</th><th>SAP files</th><th>Tool</th></tr>${bs.map((b, k) => `<tr${b.id === DBF.cur ? ' class="cur"' : ''}><td>${esc(b.built)}${b.id === DBF.cur ? ' · <b>now</b>' : ''}</td><td>${esc(b.cut)}</td><td class="n">${fmt(b.cji3_cost)}</td><td class="n">${bs[k + 1] ? fmt(b.cji3_cost - bs[k + 1].cji3_cost) : '<span class="help">first</span>'}</td><td class="bfs">${bfSum(b.id)}</td><td>${esc(b.app || '')}</td></tr>`).join('')}</table></div>`;
  }
  el.innerHTML = h;
}
globalThis.__DL = { fill: dbFillLines, save: dbSave, render: renderDlog, data: DATA }; // for the checks (test/run.js)

// Checks · Data log on one page (owner 5.41): the checks, the Bridge to CJI3 link, then every file read (the Data log)
const DLEL = $('dlog');
function renderChkLog() {
  const keep = globalThis.__chkLast ? $('chk').scrollTop : 0; // a redraw keeps where you are on the page
  renderChecks();
  const c = $('chk');
  c.insertAdjacentHTML(
    'afterbegin',
    `<div class="chkjump">On this page: <a class="lk" data-chkto="top">Checks</a>${SUBI >= 0 ? ' · <a class="lk" data-chkto="br">Bridge to CJI3</a>' : ''} · <a class="lk" data-chkto="chkdl">Data log</a></div>`
  );
  if (SUBI >= 0)
    c.insertAdjacentHTML(
      'beforeend',
      '<div class="chkbr" id="chkbr"><a class="lk" data-chkgo="sub:bridge" role="button" tabindex="0">Bridge to CJI3 ›</a><span class="help">subcontractor invoices (ZSCPRG01) against CJI3, invoice by invoice</span></div>'
    );
  c.insertAdjacentHTML(
    'beforeend',
    '<h3 class="chkdlh" id="chkdl">Data log <span class="help">every file read, what it covers and how it is merged</span></h3>'
  );
  DLEL.classList.remove('dash');
  c.appendChild(DLEL);
  renderDlog();
  // opened as the Data log (Settings › Data log): the page scrolls to it, once per visit
  if (ST.tab === 'dlog' && globalThis.__chkLast !== 'dlog')
    requestAnimationFrame(() => $('chkdl') && $('chkdl').scrollIntoView({ block: 'start' }));
  else if (keep) c.scrollTop = keep;
  globalThis.__chkLast = ST.tab;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-chkgo]');
  if (a) modGo(a.dataset.chkgo);
  const t = e.target.closest('[data-chkto]');
  if (t) {
    const k = t.dataset.chkto;
    if (k === 'top') $('chk').scrollTop = 0;
    else if ($(k === 'br' ? 'chkbr' : k)) $(k === 'br' ? 'chkbr' : k).scrollIntoView({ block: 'start' });
  }
});
