// =====================================================================================  Data: every table behind the register (as Power BI's table view)
// Left: the tables – the SAP files as uploaded (from the data file, every column), the register's own tables with your codes,
// and the budget. Main: the rows, a filter on each column, search, sort, Σ of the number columns (follows the filter).
// ⇪ Update this file = a newer download through the usual Update (checked against CJI3) · ⇩ Export = the table as shown, to Excel.
// The SAP rows are read-only: CJI3 is the single source of truth.
const DXV = { t: 'lines', q: '', f: {}, sort: null, top: 0 };
const DXC = new Map(); // the SAP files read so far: fid → table (they are big – read once, on demand)
const DXH = 28; // row height (px) – the grid draws only the rows in view
const dxDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);
const dxYmd = (d) => (d ? String(d).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : '');
// ---------------------------------------------------------------- the tables
function dxList() {
  const T = [];
  if (DBF.db) {
    const id = latestId(),
      fs = dbBuildFiles(id).filter((f) => f.role !== 'replaced'),
      rows = new Map(((META.dlog || {}).files || []).map((f) => [f.name, f.rows]));
    ['cji3', 'zscprg01', 'zscd04', 'zintc1', 'zscsrv1', 'mb52', 'me2n'].forEach((k) => {
      const of = fs.filter((f) => f.kind === k);
      of.forEach((f) =>
        T.push({
          k: 'f:' + f.fid,
          g: 'SAP files – as uploaded',
          name: DLSRC[k] + (of.length > 1 ? ' · ' + f.name : ''),
          n: rows.get(f.name),
          f,
        })
      );
    });
  }
  T.push({ k: 'lines', g: 'The register – with your codes', name: 'Lines', n: N });
  T.push({ k: 'items', g: 'The register – with your codes', name: 'Items', n: BK.reduce((s, b) => s + b.items.length, 0) });
  T.push({ k: 'rules', g: 'The register – with your codes', name: 'Your mapping rules', n: ST.rules.length });
  if (ST.res) T.push({ k: 'zsdps', g: 'Budget', name: 'ZSDPS', n: ST.res.r.length });
  if (ST.bud) T.push({ k: 'bud', g: 'Budget', name: 'Cost report', n: (ST.bud.res || []).length });
  return T;
}
// a table: { cols: [{ h, reg }], rows: [[…]], note } – reg = a column the register adds (bucket, your codes)
function dxTable(t) {
  if (t.k === 'lines') {
    const cols = [
        'Source',
        'Posting date',
        'Period',
        'Bucket',
        'Item',
        'Description',
        'Name (CJI3)',
        'WBS element',
        'GL',
        'GL name',
        'Document',
        'Doc. type',
        'PO',
        'Quantity',
        'Amount',
        'PKG',
        'MNL',
        'Cost element',
        'Hand-coded',
        'In the cost',
      ],
      rows = [];
    for (let i = 0; i < N; i++) {
      const it = BK[L.b[i]].items[L.it[i]],
        o = lnO(i) || {},
        g = (f) => (o[f] !== undefined ? o[f] : it[f]) || '';
      rows.push([
        srcLab(SRC[i]) || 'CJI3',
        dxYmd(L.d[i]),
        PER[R.per[i]] || '',
        BK[L.b[i]].id,
        itemCode(it),
        S[L.desc[i]] || '',
        S[L.name[i]] || '',
        S[L.wbs[i]] || '',
        S[L.ce[i]] || '',
        S[L.cen[i]] || '',
        S[L.doc[i]] || '',
        S[L.ty[i]] || '',
        S[L.po[i]] || '',
        L.qty[i] || 0,
        L.amt[i],
        g('pkg'),
        g('mnl'),
        g('ce'),
        R.hand[i] ? 'Yes' : R.wbc && R.wbc[i] ? 'WBS rule' : '',
        R.inc[i] ? 'Yes' : 'No',
      ]);
    }
    return {
      cols: cols.map((h, j) => ({ h, reg: j === 3 || j >= 15 })),
      rows,
      note: 'every CJI3 line (and the charges not yet in CJI3) with its bucket and its codes',
    };
  }
  if (t.k === 'items') {
    const cols = [
        'Bucket',
        'Item',
        'Description',
        'Unit',
        'Quantity to date',
        'To date',
        'PKG',
        'MNL',
        'Cost element',
        'Status',
        'Lines',
        'In the cost',
      ],
      rows = [];
    BK.forEach((b) => {
      const ui = (b.cols || []).indexOf('Unit');
      b.items.forEach((it) =>
        rows.push([
          b.id,
          itemCode(it),
          itemDesc(it),
          ui >= 0 ? it.vals[ui] || '' : '',
          it.qtd || 0,
          it.td || 0,
          it.pkg || '',
          it.mnl || '',
          it.ce || '',
          statusOf(it),
          it.n || 0,
          it.inc === 'No' ? 'No' : 'Yes',
        ])
      );
    });
    return {
      cols: cols.map((h, j) => ({ h, reg: j >= 6 && j <= 9 })),
      rows,
      note: 'every item of every bucket with its codes – code them in Coding',
    };
  }
  if (t.k === 'rules') {
    const cols = ['GL', 'GL name', 'Doc. type', 'WBS starts with', 'Bucket', 'Group', 'PKG (WBS)', 'MNL (WBS)', 'Cost el. (WBS)'];
    return {
      cols: cols.map((h) => ({ h, reg: true })),
      rows: ST.rules.map((r) => {
        const c = (ST.wbsc || {})[(r.wbs || '') + '|' + (r.cen || '')] || {};
        return [r.ce || '', r.cen || '', r.type || '', r.wbs || '', r.bucket || '', r.sub || '', c.pkg || '', c.mnl || '', c.ce || ''];
      }),
      note: 'your rules – change them on Mapping rules',
    };
  }
  if (t.k === 'zsdps') {
    const D = ST.res,
      s = D.s,
      cols = [
        'Sales doc.',
        'Line',
        'Division',
        'BOQ line',
        'BOQ qty',
        'BOQ amount',
        'Category',
        'Material / service',
        'Description',
        'Material group',
        'Unit',
        'Quantity',
        'Rate',
        'Value',
      ];
    return {
      cols: cols.map((h) => ({ h })),
      rows: D.r.map((x) => {
        const b = D.boq[x[0]];
        return [
          s[b[0]],
          s[b[1]],
          s[b[2]],
          s[b[3]],
          b[4],
          b[5],
          x[1] ? 'Material' : 'Service',
          s[x[2]],
          s[x[3]],
          s[x[4]],
          s[x[5]] || 'LS',
          x[6],
          x[6] ? x[7] / x[6] : 0,
          x[7],
        ];
      }),
      note: `${D.file} – the resource budget (Reports › Resources)`,
    };
  }
  if (t.k === 'bud') {
    const rs = ST.bud.res || [],
      ks = [...new Set(rs.slice(0, 200).flatMap((r) => Object.keys(r)))].filter((k) =>
        rs.some((r) => r[k] !== null && typeof r[k] !== 'object')
      );
    return {
      cols: ks.map((h) => ({ h })),
      rows: rs.map((r) => ks.map((k) => (r[k] && typeof r[k] === 'object' ? '' : (r[k] ?? '')))),
      note: `${ST.bud.file} – the cost report's resources (Budget)`,
    };
  }
  // an SAP file as uploaded: its first sheet, from the header row on, every column
  if (DXC.has(t.k)) return DXC.get(t.k);
  const data = dbFileData(t.f.fid);
  if (!data) return { cols: [{ h: '' }], rows: [], note: 'not in the data file' };
  const wb = XLSX.read(data, { type: 'array', cellDates: true }),
    a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }),
    hi = Math.max(
      0,
      a.slice(0, 30).findIndex((r) => r.filter((c) => typeof c === 'string' && c.trim()).length >= 4)
    ),
    H = a[hi].map((h, j) => String(h || 'Column ' + (j + 1)).trim()),
    tb = {
      cols: H.map((h) => ({ h })),
      rows: a
        .slice(hi + 1)
        .filter((r) => r.some((c) => c !== '' && c !== null))
        .map((r) => H.map((_, j) => dxDate(r[j] ?? ''))),
      note: `${t.f.name} · ${t.f.first ? ymLbl(t.f.first) + ' – ' + ymLbl(t.f.last) + ' · ' : ''}as uploaded · read-only`,
    };
  DXC.set(t.k, tb);
  return tb;
}
// ---------------------------------------------------------------- the rows shown: search, column filters, sort
let DXT = null; // { k, cols, rows, num: [bool], idx: [row index] }
function dxPrep() {
  const t = dxList().find((x) => x.k === DXV.t) || dxList()[0];
  DXV.t = t.k;
  if (!DXT || DXT.k !== t.k || DXT.stamp !== dxStamp()) {
    const tb = dxTable(t);
    const num = tb.cols.map((_, j) => {
      let n = 0,
        m = 0;
      for (const r of tb.rows) {
        const v = r[j];
        if (v === '' || v === null || v === undefined) continue;
        m++;
        if (typeof v === 'number') n++;
        if (m > 400) break;
      }
      return m > 0 && n / m > 0.8;
    });
    DXT = { k: t.k, t, ...tb, num, stamp: dxStamp() };
  }
  const q = DXV.q.trim().toLowerCase(),
    F = Object.entries(DXV.f)
      .filter(([, v]) => String(v).trim())
      .map(([j, v]) => [+j, String(v).trim().toLowerCase()]);
  let idx = [];
  DXT.rows.forEach((r, i) => {
    if (q && !r.some((c) => String(c).toLowerCase().includes(q))) return;
    for (const [j, v] of F) {
      const c = r[j];
      if (DXT.num[j] && /^[<>]=?\s*-?[\d.]+$/.test(v)) {
        const op = v.match(/^[<>]=?/)[0],
          x = +v.replace(/^[<>]=?\s*/, '');
        if (!(op === '>' ? c > x : op === '>=' ? c >= x : op === '<' ? c < x : c <= x)) return;
      } else if (!String(c).toLowerCase().includes(v)) return;
    }
    idx.push(i);
  });
  if (DXV.sort) {
    const { j, d } = DXV.sort;
    idx = idx.sort((a, b) => {
      const x = DXT.rows[a][j],
        y = DXT.rows[b][j];
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * d;
    });
  }
  DXT.idx = idx;
}
// the register's tables follow your coding: drawn again when the codes change
const dxStamp = () =>
  DXV.t.startsWith('f:')
    ? 'f'
    : (typeof undo !== 'undefined' ? undo.length : 0) +
      ':' +
      (typeof redo !== 'undefined' ? redo.length : 0) +
      ':' +
      ST.rules.length +
      ':' +
      (ST.res ? ST.res.at : '') +
      ':' +
      (ST.bud ? ST.bud.at : '');
const dxFmt = (v, num) =>
  num && typeof v === 'number'
    ? Number.isInteger(v)
      ? v.toLocaleString('en-US')
      : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : v;
// ---------------------------------------------------------------- the page
function renderData() {
  const el = $('data'),
    T = dxList();
  let busy = false;
  if (DXV.t.startsWith('f:') && !DXC.has(DXV.t) && T.some((x) => x.k === DXV.t)) busy = true;
  const grp = [...new Set(T.map((x) => x.g))];
  const left = `<div class="dxl"><input type="search" data-dxts="1" placeholder="Search tables" value="${esc(DXV.ts || '')}">${grp
    .map(
      (g) =>
        `<div class="dxg">${esc(g)}</div>${T.filter((x) => x.g === g && (!DXV.ts || x.name.toLowerCase().includes(DXV.ts.toLowerCase())))
          .map(
            (x) =>
              `<a class="dxt${x.k === DXV.t ? ' on' : ''}" data-dxt="${esc(x.k)}"><span>${x.k.startsWith('f:') || x.k === 'zsdps' || x.k === 'bud' ? '▦' : '▤'}</span><b>${esc(x.name)}</b><small>${x.n == null ? '' : x.n.toLocaleString('en-US')}</small></a>`
          )
          .join('')}`
    )
    .join(
      ''
    )}${DBF.db || REG ? '' : '<div class="dxn">The SAP files as uploaded show here once the register is kept in a data file (⚙ Settings › Data file).</div>'}</div>`;
  el.innerHTML = `<div class="dxp">${left}<div class="dxm" id="dxm"><div class="dxb"><b>…</b></div><div class="dxw" id="dxw"><div class="dxbusy">Reading the file…</div></div></div></div>`;
  if (busy) setTimeout(() => dxDraw(), 30);
  else dxDraw();
}
function dxDraw() {
  dxPrep();
  const t = DXT.t,
    sap = t.k.startsWith('f:'),
    srt = (j) => (DXV.sort && DXV.sort.j === j ? (DXV.sort.d > 0 ? ' ▲' : ' ▼') : '');
  const fl = Object.values(DXV.f).filter((v) => String(v).trim()).length + (DXV.q.trim() ? 1 : 0);
  $('dxm').innerHTML =
    `<div class="dxb"><b>${esc(t.name)}</b><span class="help">${esc(DXT.note || '')} · ${fmt(DXT.cols.length)} columns</span><span class="sp"></span><input type="search" data-dxq="1" value="${esc(DXV.q)}" placeholder="Search…">${fl ? '<button data-dx="clr">Clear filters</button>' : ''}${sap ? '<button data-dx="upd" title="Drop a newer download of this SAP file – the usual Update, checked against CJI3">⇪ Update this file…</button>' : ''}<button class="pri" data-dx="xl" title="This table as shown (filter and sort) to Excel">⇩ Export this table</button></div>
  <div class="dxw" id="dxw"><table class="dxtb"><thead><tr>${DXT.cols.map((c, j) => `<th class="${c.reg ? 'reg' : ''}${DXT.num[j] ? ' n' : ''}" data-dxs="${j}">${esc(c.h)}${srt(j)}</th>`).join('')}</tr><tr class="dxfr">${DXT.cols.map((c, j) => `<th><input data-dxf="${j}" value="${esc(DXV.f[j] || '')}" placeholder="${DXT.num[j] ? '> 1000' : 'filter'}"></th>`).join('')}</tr></thead><tbody id="dxbody"></tbody><tfoot><tr>${DXT.cols
    .map((c, j) => {
      if (!DXT.num[j]) return j === 0 ? `<td>Σ ${fmt(DXT.idx.length)} rows</td>` : '<td></td>';
      let s = 0;
      for (const i of DXT.idx) s += +DXT.rows[i][j] || 0;
      return `<td class="n">${dxFmt(Math.round(s * 100) / 100, true)}</td>`;
    })
    .join('')}</tr></tfoot></table></div>`;
  const w = $('dxw');
  w.scrollTop = DXV.top || 0;
  w.onscroll = () => {
    DXV.top = w.scrollTop;
    if (!dxDraw.raf) dxDraw.raf = requestAnimationFrame(dxRows);
  };
  dxRows();
}
// only the rows in view (and a few more), with spacers above and below
function dxRows() {
  dxDraw.raf = 0;
  const w = $('dxw'),
    b = $('dxbody');
  if (!w || !b || !DXT) return;
  const n = DXT.idx.length,
    a = Math.max(0, Math.floor(w.scrollTop / DXH) - 10),
    z = Math.min(n, a + Math.ceil(w.clientHeight / DXH) + 30),
    cs = DXT.cols.length;
  let h = a ? `<tr style="height:${a * DXH}px"><td colspan="${cs}"></td></tr>` : '';
  for (let k = a; k < z; k++) {
    const r = DXT.rows[DXT.idx[k]];
    h += `<tr>${r.map((v, j) => `<td class="${DXT.num[j] ? 'n' : ''}${DXT.cols[j].reg ? ' reg' : ''}" dir="auto">${esc(dxFmt(v, DXT.num[j]))}</td>`).join('')}</tr>`;
  }
  if (z < n) h += `<tr style="height:${(n - z) * DXH}px"><td colspan="${cs}"></td></tr>`;
  if (!n) h = `<tr><td colspan="${cs}" class="help">No rows${Object.keys(DXV.f).length || DXV.q ? ' match the filter' : ''}.</td></tr>`;
  b.innerHTML = h;
}
// ---------------------------------------------------------------- export: the table as shown, to Excel
async function dxExport() {
  if (!DXT) return;
  toast('Exporting ' + DXT.t.name + '…');
  const wb = new ExcelJS.Workbook(),
    ws = wb.addWorksheet(
      String(DXT.t.name)
        .replace(/[\\/?*[\]:]/g, ' ')
        .slice(0, 31) || 'Data'
    );
  ws.addRow(DXT.cols.map((c) => c.h)).font = { bold: true };
  DXT.idx.forEach((i) => ws.addRow(DXT.rows[i]));
  DXT.cols.forEach((c, j) => {
    const col = ws.getColumn(j + 1);
    col.width = Math.min(45, Math.max(10, String(c.h).length + 2));
    if (DXT.num[j]) col.numFmt = '#,##0.00;[Red]-#,##0.00';
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: DXT.cols.length } };
  const buf = await wb.xlsx.writeBuffer();
  dl(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Data_${META.project}_${String(DXT.t.name).replace(/[^\w.-]+/g, '_')}_${stamp()}.xlsx`
  );
}
// ---------------------------------------------------------------- events
$('data').addEventListener('click', (e) => {
  const t = e.target.closest('[data-dxt]');
  if (t) {
    if (t.dataset.dxt !== DXV.t) Object.assign(DXV, { t: t.dataset.dxt, q: '', f: {}, sort: null, top: 0 });
    renderData();
    return;
  }
  const s = e.target.closest('th[data-dxs]');
  if (s) {
    const j = +s.dataset.dxs;
    DXV.sort = DXV.sort && DXV.sort.j === j ? (DXV.sort.d > 0 ? { j, d: -1 } : null) : { j, d: DXT && DXT.num[j] ? -1 : 1 };
    dxDraw();
    return;
  }
  const b = e.target.closest('[data-dx]');
  if (!b) return;
  const a = b.dataset.dx;
  if (a === 'xl') dxExport();
  else if (a === 'upd') $('bAdd').click();
  else if (a === 'clr') {
    DXV.q = '';
    DXV.f = {};
    dxDraw();
  }
});
$('data').addEventListener('input', (e) => {
  const x = e.target;
  if (x.matches('[data-dxts]')) {
    DXV.ts = x.value;
    clearTimeout(DXV.tm);
    DXV.tm = setTimeout(() => {
      renderData();
      const i = $('data').querySelector('[data-dxts]');
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }, 200);
    return;
  }
  if (!x.matches('[data-dxq],[data-dxf]')) return;
  if (x.matches('[data-dxq]')) DXV.q = x.value;
  else DXV.f[x.dataset.dxf] = x.value;
  clearTimeout(DXV.tm);
  const sel = x.matches('[data-dxq]') ? '[data-dxq]' : `[data-dxf="${x.dataset.dxf}"]`;
  DXV.tm = setTimeout(() => {
    DXV.top = 0;
    dxDraw();
    const i = $('dxm').querySelector(sel);
    if (i) {
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }
  }, 250);
});
globalThis.__DX = { V: DXV, T: () => DXT, list: dxList, prep: dxPrep }; // for the checks (test/run.js)
