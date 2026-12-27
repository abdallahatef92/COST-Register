// =====================================================================================  Adjust › Adjustment lines
// Like CJI3, one row per line: every amount in the register that is not a plain CJI3 line – what is added (ZINTC1 orders and
// pending subcontractor invoices not in CJI3 yet, owner material, VAT in) and what is taken out (client deductions, excluded,
// depreciation out), each in its month. CJI3 + added − taken out = To date + Pending: a KPI card per kind on top (a click filters),
// the lines grouped by month (dark rows) and kind, and an Excel file with a summary sheet and a sheet per kind (owner, 5.28).
const ADJORD = [ADJK.ord, ADJK.cert, ADJK.own, ADJK.vat, ADJK.cd, ADJK.exc, ADJK.dep],
  ADJPL = {
    [ADJK.ord]: 'Orders not settled',
    [ADJK.cert]: 'Pending subcontractor invoices',
    [ADJK.own]: 'Owner material',
    [ADJK.vat]: 'VAT in',
    [ADJK.cd]: 'Client deductions',
    [ADJK.exc]: 'Excluded',
    [ADJK.dep]: 'Depreciation out',
  },
  ADJCLS = { [ADJK.vat]: 'vt', [ADJK.own]: 'ow', [ADJK.ord]: 'un', [ADJK.cert]: 'ci', [ADJK.exc]: 'ex', [ADJK.dep]: 'dp', [ADJK.cd]: 'cd' };
const ADJOUT = new Set([ADJK.exc, ADJK.dep, ADJK.cd]);
function adjRows(every) {
  const out = [],
    all = every === undefined ? !!ST.adjAll : every;
  for (let i = 0; i < N; i++) {
    const b = L.b[i],
      it = BK[b].items[L.it[i]],
      push = (g, a, on, why) => {
        if (on || all) out.push({ i, it, g, a, on, why });
      };
    if (UNS[i]) {
      push(
        b === SUBI ? ADJK.cert : ADJK.ord,
        R.amt[i],
        !!R.inc[i],
        (b === SUBI ? 'ZSCPRG01 invoice' : 'ZINTC1 order charge') +
          ' – not in CJI3 yet · ' +
          (R.inc[i]
            ? 'included on Data adjustment › ' + (b === SUBI ? 'Pending subcontractor invoices' : 'Orders not settled')
            : 'not included')
      );
      continue;
    }
    if (!R.inc[i]) {
      const dep = b === DEPI && R.depOffL(L.m[i] >= 0 ? String(L.m[i]) : 'a', BK[b].items[L.it[i]].k);
      push(
        dep ? ADJK.dep : ADJK.exc,
        -R.amt[i],
        true,
        dep
          ? 'month taken out on Data adjustment › Asset depreciation'
          : 'Include = No (' + (OVR[L.id[i]] && OVR[L.id[i]].inc === 'No' ? 'the line' : 'the item') + ')'
      );
      continue;
    }
    if (R.vin[i]) push(ADJK.vat, R.vin[i], true, ST.vat + ' · VAT of the invoice');
    if (adjKind(i) === ADJK.own) push(ADJK.own, R.amt[i], true, `qty ${fq(L.qty[i])} × your rate ${fmt2(ST.own[it.k])}`);
  }
  REV.forEach((x, k) => {
    if (!x[3] && !R.cdOnL(x[1] >= 0 ? String(x[1]) : 'a', S[x[4]] || ''))
      out.push({
        rv: k,
        g: ADJK.cd,
        a: -x[2],
        on: true,
        why: `client deduction · ${S[x[5]]} ${S[x[4]]} – booked with revenue, in the CJI3 total, not cost (count it on Data adjustment › Client deductions)`,
      });
  });
  return out;
}
const adjDate = (r) => {
  const d = r.rv !== undefined ? REV[r.rv][0] : L.d[r.i];
  return d ? String(d).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : '';
};
const adjPer = (r) => {
  if (r.rv !== undefined) {
    const m = REV[r.rv][1],
      d = REV[r.rv][0];
    return m === 0 ? PER[0] : m < 0 || !d || d > R.cutI ? PER[NP - 1] : PER[m];
  }
  return PER[R.per[r.i]];
};
const adjEf = (r, f) => {
  if (r.rv !== undefined) return '';
  const o = lnO(r.i);
  return o && o[f] !== undefined ? o[f] : r.it[f];
};
const adjS = (r, arr, k) => (r.rv !== undefined ? (k !== undefined ? S[REV[r.rv][k]] || '' : '') : S[arr[r.i]] || '');
// the order or the invoice a line not in CJI3 yet belongs to (as on Orders not settled / Pending subcontractor invoices)
const adjOI = (r) =>
  r.rv !== undefined || !UNS[r.i]
    ? ''
    : L.b[r.i] === SUBI
      ? ['Invoice ' + (S[L.cert[r.i]] || '(no number)'), S[L.sup[r.i]]].filter(Boolean).join(' · ')
      : 'Order ' + (S[(L.ord || [])[r.i]] || itemCode(r.it));
// the KPIs: per kind the lines counted and their amount, and the lines not added yet (orders / invoices you did not tick)
function adjSum() {
  const all = adjRows(true),
    K = new Map(ADJORD.map((k) => [k, { k, n: 0, a: 0, nx: 0, ax: 0 }]));
  all.forEach((r) => {
    const s = K.get(r.g);
    if (r.on) {
      s.n++;
      s.a += r.a;
    } else {
      s.nx++;
      s.ax += r.a;
    }
  });
  const ks = [...K.values()].filter((s) => s.n || s.nx);
  ks.forEach((s) => {
    s.a = r2(s.a);
    s.ax = r2(s.ax);
  });
  const net = r2(ks.reduce((t, s) => t + s.a, 0)),
    to = r2(R.toDate + R.pend),
    diff = r2(META.cost + net - to);
  return { all, ks, net, to, diff, ok: Math.abs(diff) < 0.05 };
}
globalThis.__ADJ = { sum: () => adjSum(), pl: ADJPL }; // for the checks (test/run.js)
const adjSg = (v) => (Math.abs(v) < 0.5 ? '0' : (v < 0 ? '−' : '+') + fmt(Math.abs(v)));
const plural = (n, w) => n.toLocaleString('en-US') + ' ' + w + (n === 1 ? '' : 's');
// CJI3 · one card per kind (+ / −, a click shows only its lines) · = To date, with ✓ ties
function adjCards(s) {
  const cur = ST.adjK0 || '';
  const kc = s.ks
    .map((x) => {
      const out = ADJOUT.has(x.k),
        on = cur === x.k;
      return `<button class="akc ${out ? 'out' : 'add'}${on ? ' on' : ''}${x.n ? '' : ' zero'}" data-adjk="${on ? '' : esc(x.k)}"${x.n || on ? '' : ' data-adjnx="1"'} aria-pressed="${on}" title="${on ? 'Show every kind again' : 'Show only the ' + esc(ADJPL[x.k].toLowerCase()) + ' lines'}"><small>${out ? '−' : '+'} ${esc(ADJPL[x.k])}</small><b>${adjSg(x.a)}</b><i>${plural(x.n, 'line')}${x.nx ? ` · ${x.nx.toLocaleString('en-US')} not added (${fmtM(Math.abs(x.ax))})` : ''}</i></button>`;
    })
    .join('');
  return `<div class="akr"><div class="akc cj"><small>CJI3</small><b>${fmt(META.cost)}</b><i>the SAP actual cost</i></div>${kc}<div class="akc td"><small>= To date${Math.abs(R.pend) >= 0.5 ? ' + Pending' : ''}</small><b>${fmt(s.to)}</b><i class="${s.ok ? 'pos' : 'neg'}">${s.ok ? '✓ ties to CJI3' : '✗ off by ' + fmt2(s.diff)}</i></div></div>`;
}
function adjDef() {
  // owner, 5.43: the month on top (as Orders not settled / Pending subcontractor invoices), each kind under it in its own
  // colour – the kind is named once, on its row, not on every line
  const pIx = (r) => (r.rv !== undefined ? PER.indexOf(adjPer(r)) : R.per[r.i]),
    kLab = (k, rs) => {
      const nx = rs.filter((r) => !r.on).length,
        n = rs.length - nx;
      return `<span class="srct ${ADJCLS[k]}">${esc(ADJPL[k] || k)}</span><span class="gm">${n ? plural(n, 'line') + (ADJOUT.has(k) ? ' · taken out of the cost' : ' · added to the cost') : ''}${nx ? (n ? ' · ' : '') + plural(nx, 'line') + ' not added yet' : ''}</span>`;
    };
  const rows = adjRows();
  rows.forEach((r) => {
    r.k = r.g;
    r.p = pIx(r);
    r.g = PER[r.p] + '|' + r.k;
  });
  rows.sort(
    (x, y) => x.p - y.p || ADJORD.indexOf(x.k) - ADJORD.indexOf(y.k) || (adjDate(x) < adjDate(y) ? -1 : adjDate(x) > adjDate(y) ? 1 : 0)
  );
  // the page opens with the months open and each kind folded under + (as Orders / invoices, 5.421); a row you open stays open
  const S0 = vs(),
    seen = S0.gSeen || (S0.gSeen = new Set());
  rows.forEach((r) => {
    if (!seen.has(r.g)) seen.add(r.g), S0.fold.add(r.g);
  });
  const cols = [
    { k: 'per', l: 'Period', w: 72, v: adjPer, h: (r) => `<td><b>${adjPer(r)}</b></td>` },
    { k: 'date', l: 'Posting date', w: 96, v: adjDate, h: (r) => `<td>${adjDate(r)}</td>` },
    {
      k: 'bk',
      l: REG ? 'File' : 'Bucket',
      w: 130,
      v: (r) => (r.rv !== undefined ? 'Revenue' : crFile(BK[L.b[r.i]].id)),
      h: (r) =>
        `<td>${r.rv !== undefined ? '<span class="help">Revenue</span>' : `<span class="bkc"><i style="background:${bkColor(L.b[r.i])}"></i>${esc(REG ? crFile(BK[L.b[r.i]].id) : BK[L.b[r.i]].short)}</span>`}</td>`,
    },
    {
      k: 'item',
      l: 'Item',
      w: 120,
      v: (r) => (r.it ? itemCode(r.it) : ''),
      h: (r) => `<td>${r.it ? `<a class="lk open2" data-bi="${r.it.bi}" data-ii="${r.it.ii}">${esc(itemCode(r.it))}</a>` : ''}</td>`,
    },
    {
      k: 'idesc',
      l: 'Description',
      w: 230,
      v: (r) => (r.it ? itemDesc(r.it) : adjS(r, null, 5)),
      h: (r) => {
        const t = r.it ? itemDesc(r.it) : adjS(r, null, 5);
        return `<td dir="auto" title="${esc(t)}">${esc(t)}</td>`;
      },
    },
    {
      k: 'oi',
      l: 'Order / invoice',
      w: 150,
      v: adjOI,
      h: (r) => `<td class="uwrap" dir="auto" title="${esc(adjOI(r))}">${esc(adjOI(r))}</td>`,
    },
    ...['pkg', 'mnl', 'ce'].map((f) => ({
      k: f,
      l: FN[f],
      w: f === 'ce' ? 104 : 80,
      code: 1,
      v: (r) => adjEf(r, f) || '',
      h: (r) => `<td>${adjEf(r, f) ? `<b>${esc(adjEf(r, f))}</b>` : '<span class="help">–</span>'}</td>`,
    })),
    numC('qty', 'Qty', 84, (r) => (r.rv !== undefined ? 0 : L.qty[r.i]), { f: fq }),
    numC('amt', 'Amount', 120, (r) => r.a, { f: fmt2, h: (r) => `<td class="num${r.a < 0 ? ' neg' : ''}"><b>${fmt2(r.a)}</b></td>` }),
    { k: 'why', l: 'Why', w: 260, v: (r) => r.why, h: (r) => `<td class="help" title="${esc(r.why)}">${esc(r.why)}</td>` },
    {
      k: 'on',
      l: 'Counted',
      w: 104,
      v: (r) => (r.on ? 'In the register' : 'Not counted'),
      h: (r) => `<td><span class="st ${r.on ? 'Coded' : 'off'}">${r.on ? 'In the register' : 'Not counted'}</span></td>`,
    },
    { k: 'po', l: 'PO', w: 96, v: (r) => adjS(r, L.po), h: (r) => `<td>${esc(adjS(r, L.po))}</td>` },
    { k: 'doc', l: 'Document', w: 96, v: (r) => adjS(r, L.doc), h: (r) => `<td>${esc(adjS(r, L.doc))}</td>` },
    { k: 'ty', l: 'Type', w: 60, v: (r) => adjS(r, L.ty), h: (r) => `<td>${esc(adjS(r, L.ty))}</td>` },
    { k: 'gl', l: 'SAP cost element', w: 100, v: (r) => adjS(r, L.ce, 4), h: (r) => `<td>${esc(adjS(r, L.ce, 4))}</td>` },
    { k: 'gln', l: 'Cost element name', w: 170, v: (r) => adjS(r, L.cen, 5), h: (r) => `<td>${esc(adjS(r, L.cen, 5))}</td>` },
    { k: 'wbs', l: 'WBS element', w: 150, v: (r) => adjS(r, L.wbs, 6), h: (r) => `<td>${esc(adjS(r, L.wbs, 6))}</td>` },
    {
      k: 'desc',
      l: 'Line text',
      w: 220,
      v: (r) => adjS(r, L.desc),
      h: (r) => `<td dir="auto" title="${esc(adjS(r, L.desc))}">${esc(adjS(r, L.desc))}</td>`,
    },
  ];
  // the total counts the lines in the register; lines not added yet show their amount in brackets
  const foot = (rs) => {
    const on = rs.reduce((t, r) => t + (r.on ? r.a : 0), 0),
      off = rs.reduce((t, r) => t + (r.on ? 0 : r.a), 0);
    return {
      amt:
        (Math.abs(on) >= 0.005 || Math.abs(off) < 0.005 ? fmt2(on) : '') +
        (Math.abs(off) >= 0.005 ? ` <i class="nadd" title="not added yet – not in the total">(${fmt2(off)})</i>` : ''),
      qty: fq(rs.reduce((t, r) => t + (r.on && r.rv === undefined ? L.qty[r.i] : 0), 0)),
    };
  };
  // the KPI cards: CJI3 + each kind = To date + Pending (every counted line, so it ties to the footer)
  const sm = adjSum();
  const chips = `<span class="seg"><button data-adjall="0" class="${ST.adjAll ? '' : 'on'}">Counted</button><button data-adjall="1" class="${ST.adjAll ? 'on' : ''}">+ not added</button></span>
    <button data-adjx class="hp" title="A summary sheet, then one sheet per kind with every line (counted or not)">⇩ Export this page</button>`;
  return {
    cols,
    rows: rows.filter((r) => !ST.adjK0 || r.k === ST.adjK0),
    groups: true,
    fam: (g) => g.split('|')[0],
    darkFam: true,
    fLabel: (f, rs) => `<b>${esc(f)}</b><span class="gm">${plural(rs.length, 'line')}</span>`,
    chips: () => adjCards(sm),
    sel: false,
    status: false,
    foot,
    gCells: (g, rs) => foot(rs),
    gSpanK: 'auto',
    rowCls: (r) => (r.on ? '' : 'exc uns'), // not added yet: grey italics, as on Data adjustment
    gLabel: (g, rs) => kLab(g.split('|')[1], rs),
    rpt: {
      title: '<b class="xpt">Adjustment lines</b>',
      tools: chips,
      hint: 'every line that is not plain CJI3 – in its month · a card shows only its kind · ▾ on a column filters · click an item to open it',
    },
  };
}
document.addEventListener('click', (e) => {
  const k = e.target.closest('[data-adjk]');
  if (k) {
    ST.adjK0 = k.dataset.adjk;
    if (k.dataset.adjnx)
      ST.adjAll = ST.adjNx = true; // nothing added yet: show the lines not added
    else if (ST.adjNx) ST.adjAll = ST.adjNx = false; // …and back
    render();
    return;
  }
  const a = e.target.closest('[data-adjall]');
  if (a) {
    ST.adjAll = a.dataset.adjall === '1';
    ST.adjNx = false;
    render();
    return;
  }
  if (e.target.closest('[data-adjx]')) adjExport();
});
// Export to Excel (owner, 5.28): to review the adjustments. The first sheet is the summary (the KPI cards: CJI3 + each kind
// = To date, with a check that must be 0), then one sheet per kind with every line, counted or not, in every column –
// filters on the header, the header frozen, and the total of the counted lines.
async function adjExport() {
  toast('Building the Excel file…');
  await new Promise((r) => setTimeout(r, 30));
  const sm = adjSum(),
    cols = adjDef().cols.filter((c) => c.k !== 'kind'), // the kind is the sheet
    F = 'Calibri',
    NAV = 'FF14254A',
    LINE = 'FFD9DEE7',
    fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }),
    thin = { style: 'thin', color: { argb: LINE } },
    box = { top: thin, bottom: thin, left: thin, right: thin },
    txt = (v) =>
      String(v ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    cut = dLong(ST.cut),
    sub = `${META.project}  ·  cut date ${cut}  ·  CJI3 is the source`;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cost Register · by A. Atef';
  const sheet = (name, w) =>
    wb.addWorksheet(name.slice(0, 31), {
      views: [{ state: 'frozen', ySplit: 4, xSplit: w || 0, showGridLines: false, zoomScale: 90 }],
      properties: { tabColor: { argb: NAV } },
      pageSetup: { paperSize: 8, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' },
      headerFooter: { oddFooter: `&L&8${name} – ${META.project}&C&8Page &P of &N&R&8Cost Register · CJI3 is the source` },
    });
  const title = (ws, t, s2, n) => {
    ws.mergeCells(1, 1, 1, Math.min(n, 8));
    Object.assign(ws.getCell(1, 1), { value: t, font: { name: F, size: 16, bold: true, color: { argb: NAV } } });
    ws.mergeCells(2, 1, 2, Math.min(n, 8));
    Object.assign(ws.getCell(2, 1), { value: s2, font: { name: F, size: 10, color: { argb: 'FF5B6576' } } });
    ws.getRow(1).height = 24;
  };
  const head = (ws, names, num) => {
    const hr = ws.getRow(4);
    hr.height = 28;
    names.forEach((l, j) => {
      const x = hr.getCell(j + 1);
      x.value = l;
      x.font = { name: F, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      x.fill = fill(NAV);
      x.alignment = { horizontal: num(j) ? 'right' : 'left', vertical: 'middle', wrapText: true, indent: num(j) ? 0 : 1 };
      x.border = { bottom: { style: 'medium', color: { argb: 'FF0B1730' } } };
    });
  };
  const NF = '#,##0.00;[Red]-#,##0.00;"–"',
    QF = '#,##0.###;[Red]-#,##0.###;"–"';
  // 1. the summary
  const ws = sheet('Summary'),
    SC = ['', 'Adjustment', 'Lines counted', 'Amount counted', 'Not added yet (lines)', 'Not added yet (amount)', 'Sheet'];
  title(ws, 'Adjustment lines', sub + '  ·  CJI3 + added − taken out = To date + Pending', SC.length);
  head(ws, SC, (j) => j >= 2 && j <= 5);
  let rn = 5;
  const line = (vals, o = {}) => {
    const rr = ws.getRow(rn++);
    rr.height = 19;
    vals.forEach((v, j) => {
      const x = rr.getCell(j + 1);
      x.value = v === '' ? null : v;
      if (j >= 2 && j <= 5) {
        x.numFmt = j === 2 || j === 4 ? '#,##0;-#,##0;"–"' : NF;
        x.alignment = { horizontal: 'right', vertical: 'middle' };
      } else x.alignment = { horizontal: j === 0 ? 'center' : 'left', vertical: 'middle', indent: j === 1 ? 1 : 0 };
      x.font = { name: F, size: 10.5, bold: !!o.b, color: { argb: o.fc || (j === 0 ? 'FF6B7280' : 'FF1B2A41') } };
      x.fill = fill(o.f || 'FFFFFFFF');
      x.border = box;
    });
    return rr;
  };
  line(['', 'CJI3 – the SAP actual cost', '', META.cost, '', '', ''], { b: 1, f: 'FFF2F5FA' });
  const first = rn;
  sm.ks.forEach((x) => {
    const out = ADJOUT.has(x.k),
      rr = line([out ? '−' : '+', ADJPL[x.k], x.n, x.a, x.nx || '', x.nx ? x.ax : '', ''], { fc: out ? 'FF9B2C2C' : 'FF1E5B2E' });
    const c = rr.getCell(7);
    c.value = { text: 'see the sheet ›', hyperlink: `#'${ADJPL[x.k].slice(0, 31)}'!A1` };
    c.font = { name: F, size: 10, color: { argb: 'FF2563EB' }, underline: true };
  });
  const last = rn - 1;
  line(['=', 'To date' + (Math.abs(R.pend) >= 0.5 ? ' + Pending' : '') + ' (the register)', '', sm.to, '', '', ''], {
    b: 1,
    f: 'FFE8EEF7',
    fc: NAV,
  });
  const chk = line(['✓', 'Check: CJI3 + adjustments − To date (must be 0)', '', '', '', '', ''], {
    fc: sm.ok ? 'FF1E7B34' : 'FFB42318',
    b: 1,
  });
  chk.getCell(1).value = { formula: `IF(ABS(D${rn - 1})<0.01,"✓","✗")`, result: sm.ok ? '✓' : '✗' };
  chk.getCell(4).value = {
    formula: last >= first ? `ROUND(D${first - 1}+SUM(D${first}:D${last})-D${last + 1},2)` : `ROUND(D${first - 1}-D${last + 1},2)`,
    result: sm.diff,
  };
  [4, 46, 14, 18, 18, 20, 16].forEach((w, j) => (ws.getColumn(j + 1).width = w));
  // 2. a sheet per kind: every line, counted or not
  const isN = (c) => !!c.num,
    oj = cols.findIndex((c) => c.k === 'on');
  sm.ks.forEach((x) => {
    const rs = sm.all.filter((r) => r.g === x.k).sort((a, b) => (adjDate(a) < adjDate(b) ? -1 : adjDate(a) > adjDate(b) ? 1 : 0)),
      w2 = sheet(ADJPL[x.k], 1);
    title(
      w2,
      ADJPL[x.k],
      `${sub}  ·  ${plural(x.n, 'line')} counted ${fmt2(x.a)}${x.nx ? `  ·  ${plural(x.nx, 'line')} not added yet ${fmt2(x.ax)} (grey)` : ''}`,
      cols.length
    );
    head(
      w2,
      cols.map((c) => c.l),
      (j) => isN(cols[j])
    );
    const wid = cols.map((c) => Math.max(isN(c) ? 12 : 9, String(c.l).length + 2));
    let n = 5;
    rs.forEach((r) => {
      const rr = w2.getRow(n++);
      cols.forEach((c, j) => {
        const v = c.v(r),
          x2 = rr.getCell(j + 1);
        if (isN(c)) {
          x2.value = Math.abs(+v || 0) < 0.0005 ? null : c.k === 'qty' ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100;
          x2.numFmt = c.k === 'qty' ? QF : NF;
          x2.alignment = { horizontal: 'right', vertical: 'middle' };
        } else {
          const t = txt(v);
          x2.value = t;
          x2.alignment = { horizontal: 'left', vertical: 'middle', readingOrder: /[؀-ۿ]/.test(t) ? 'rtl' : 'ltr' };
          wid[j] = Math.max(wid[j], Math.min(48, t.length * 1.05 + 2));
        }
        x2.font = { name: F, size: 10, italic: !r.on, bold: c.k === 'amt' && r.on, color: { argb: r.on ? 'FF1B2A41' : 'FF8A94A6' } };
        x2.border = box;
      });
    });
    // the total of the counted lines (filters do not change it: SUMIFS on the Counted column)
    const tr = w2.getRow(n);
    tr.height = 20;
    cols.forEach((c, j) => {
      const x2 = tr.getCell(j + 1),
        L1 = w2.getColumn(j + 1).letter,
        LO = w2.getColumn(oj + 1).letter;
      if (j === 0) x2.value = 'TOTAL counted';
      else if (c.k === 'amt') {
        const t = rs.reduce((s2, r) => s2 + (r.on ? +c.v(r) || 0 : 0), 0);
        x2.value = n > 5 ? { formula: `SUMIFS(${L1}5:${L1}${n - 1},${LO}5:${LO}${n - 1},"In the register")`, result: t } : 0;
        x2.numFmt = c.k === 'qty' ? QF : NF;
        x2.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      x2.font = { name: F, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      x2.fill = fill(NAV);
    });
    wid.forEach((w, j) => (w2.getColumn(j + 1).width = Math.round(w * 10) / 10));
    w2.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, n - 1), column: cols.length } };
  });
  const buf = await wb.xlsx.writeBuffer();
  dl(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Adjustment_lines_${META.project}_${ST.cut}.xlsx`
  );
  toast(`Adjustment lines exported – a summary and ${plural(sm.ks.length, 'sheet')} (${plural(sm.all.length, 'line')})`);
}
