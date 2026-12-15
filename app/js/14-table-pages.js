// =====================================================================================  generic table pages (filters like Excel, groups that fold, selection, inline codes)
// Per Month columns: Opening · months (folding into quarters and years) · Pending
const PF = new Set();
const MI = META.months.map((m, k) => {
  const y = 2000 + +m.slice(4, 6),
    mo = MON.indexOf(m.slice(0, 3)) + 1;
  return { idx: k + 1, label: m, y, q: Math.floor((mo - 1) / 3) + 1 };
});
function slotsOf() {
  const out = [{ label: 'Opening', idx: [0], kind: 'open' }];
  for (const y of [...new Set(MI.map((m) => m.y))]) {
    const ym = MI.filter((m) => m.y === y);
    if (PF.has('Y' + y)) {
      out.push({ label: y + ' total', idx: ym.map((m) => m.idx), kind: 'y', y });
      continue;
    }
    for (const q of [...new Set(ym.map((m) => m.q))]) {
      const qm = ym.filter((m) => m.q === q);
      if (PF.has('Q' + y + '-' + q))
        out.push({ label: 'Q' + q + '-' + String(y).slice(2) + ' total', idx: qm.map((m) => m.idx), kind: 'q', y, q });
      else qm.forEach((m) => out.push({ label: m.label, idx: [m.idx], kind: 'm', y, q }));
    }
  }
  out.push({ label: 'Pending', idx: [NP - 1], kind: 'pend' });
  return out;
}
const VS = {};
const vsKey = () =>
  ST.tab +
  ':' +
  (ST.tab === 'uns'
    ? ST.unsView
    : ST.tab === 'sub'
      ? ST.sub
      : ST.tab === 'exp'
        ? ''
        : ST.tab === 'xpm'
          ? 'x' + xpPage() + (ST.xsm || '') + (xpPage() === 'lines' && ST.xpLF ? ':' + ST.xpLF.b + '.' + ST.xpLF.ii : '')
          : ['gl', 'wbs'].includes(ST.tab)
            ? ST.xbk + (ST.tab === 'gl' ? ST.glMode : '') + [...XB].join('.')
            : ST.bk + (ST.tab === 'lines' ? [...XB].join('.') : '') + (ST.tab === 'cod' && ST.next ? ':next' : ''));
const vs = () => {
  const k = vsKey();
  return VS[k] || (VS[k] = { q: '', st: 'All', f: {}, sort: null, fold: new Set(), exc: true });
};
const sel = new Set();
let lastClick = null;
const keyOf = (c, v) =>
  c.num
    ? Math.abs(v) < 0.005
      ? '-'
      : (Math.abs(v) < 1000 && v % 1 ? Number(v.toFixed(2)) : Math.round(v)).toLocaleString('en-US')
    : String(v ?? '');
const keyNum = (k) => (k === '-' ? 0 : Number(String(k).replace(/,/g, '')));
function passF(c, r, f) {
  if (!f || !f.set) return true;
  const v = c.v(r);
  return Array.isArray(v) ? v.some((x) => f.set.has(keyOf(c, x))) : f.set.has(keyOf(c, v));
}
// ---- suggested codes: from coded items of the same material group (Material) or the same PO / service (Subcontractor); codes kept from last month count too
const CODED0 = new Set();
BK.forEach((b) =>
  b.items.forEach((it) => {
    if (it.pkg) CODED0.add(it.bi + ':' + it.ii);
  })
); // coded when the register opened = last month's codes
let SUBPO = null;
const subPo = (it) => {
  if (!SUBPO) {
    SUBPO = new Map();
    for (let i = 0; i < N; i++)
      if (L.b[i] === SUBI) {
        const k = SUBI + ':' + L.it[i],
          po = S[L.po[i]];
        if (po && po[0] !== '(' && !SUBPO.has(k)) SUBPO.set(k, po);
      }
  }
  return SUBPO.get(it.bi + ':' + it.ii) || '';
};
const sugKeys = (it) =>
  it.bi === MATI
    ? it.vals[2] && it.vals[2] !== '–'
      ? ['G|' + it.vals[2]]
      : []
    : isSub(it.bi) && subPo(it)
      ? ['S|' + subPo(it) + '|' + it.vals[1], 'P|' + subPo(it)]
      : [];
let SUG = null; // key → best code (by amount) among the coded items with that key; rebuilt after every change
function sugIndex() {
  const m = new Map();
  BK.forEach((b) =>
    b.items.forEach((it) => {
      if (it.inc === 'No' || statusOf(it) !== 'Coded') return;
      for (const k of sugKeys(it)) {
        const e = m.get(k) || m.set(k, new Map()).get(k),
          c = it.pkg + '|' + it.ce,
          x = e.get(c) || e.set(c, { pkg: it.pkg, ce: it.ce, a: 0, n: 0, src: it }).get(c);
        x.a += Math.abs(it.td);
        x.n++;
        if (Math.abs(it.td) > Math.abs(x.src.td)) x.src = it;
      }
    })
  );
  const best = new Map();
  m.forEach((e, k) => best.set(k, [...e.values()].sort((x, y) => y.a - x.a)[0]));
  return best;
}
function sugOf(it) {
  if (it.pkg && it.ce) return null;
  if (!SUG) SUG = sugIndex();
  for (const k of sugKeys(it)) {
    const x = SUG.get(k);
    if (!x) continue;
    const s = x.src,
      by = k[0] === 'G' ? 'material group ' + it.vals[2] : k[0] === 'S' ? 'PO ' + subPo(it) + ' · ' + it.vals[1] : 'PO ' + subPo(it);
    return {
      pkg: x.pkg,
      ce: x.ce,
      why:
        `like ${itemCode(s)} ${itemDesc(s)}`.slice(0, 60) +
        ` – same ${by}` +
        (x.n > 1 ? ` · ${x.n} items coded` : '') +
        (CODED0.has(s.bi + ':' + s.ii) ? ' · last month' : ''),
    };
  }
  return null;
}
const lineStatusOf = (i) => {
  const it = BK[L.b[i]].items[L.it[i]],
    o = lnO(i);
  return codeF(L.b[i]).every((f) => (o && o[f] !== undefined ? o[f] : it[f])) ? 'Coded' : 'Not coded';
};
// wv = a code from the line's WBS (Mapping rules › WBS rules) – shown in blue, typing over it hand-codes the line
const codeInput = (it, f, ovrVal, wv) => {
  const v = ovrVal !== undefined ? ovrVal : wv || it[f],
    sg = !v && ovrVal === undefined && (f === 'pkg' || f === 'ce') ? sugOf(it) : null,
    sv = sg ? sg[f] : '';
  return `<td class="c"><input data-f="${f}" aria-label="${esc(FN[f] + ' of ' + itemCode(it))}" value="${esc(v)}" ${f === 'pkg' || f === 'ce' ? 'autocomplete="off"' : `list="dl-${f}"`} class="${v ? '' : 'miss'}${sv ? ' sug' : ''}${ovrVal !== undefined && ovrVal !== it[f] ? ' ovr' : ''}${wv && ovrVal === undefined ? ' wbc' : ''}"${wv && ovrVal === undefined ? ' title="From the WBS rule (Mapping rules › WBS rules) – typing here codes this line by hand"' : ''}${sv ? ` placeholder="${esc(sv)} ↵" data-sug="${esc(sv)}" title="Suggested – Enter accepts"` : ''}></td>`;
};
const stCell = (it) => {
  const s = statusOf(it);
  return `<td><span class="st ${s.split(' ')[0]}">${s}</span></td>`;
};
// the ZSCD04 deduction columns of the PO register: [key, label, index in the per-month array]
const DED_COLS = [
  ['dret', 'Retention', 0],
  ['dwht', 'W/H tax', 1],
  ['dvat', 'VAT', 2],
  ['dadd', 'Additional', 3],
  ['doth', 'Other deductions', 4],
];
const numC = (k, l, w, get, o = {}) => ({
  k,
  l,
  w,
  num: 1,
  v: get,
  h: (r) => `<td class="num${o.cls ? ' ' + o.cls(r) : ''}">${o.f ? o.f(get(r)) : fmt(get(r))}</td>`,
  ...o,
});
// ---- page definitions: rows, columns, groups
let PCT_TOT = 1; // the bucket total behind the % of a group row (2 Code)
// the three pages of Coding, as tabs: each says what it is
const codTabs = (cur) =>
  `<div class="ctabs">${[
    ['cod', 'Items', 'one row per item – code here'],
    [
      'lines',
      'SAP transaction lines',
      ST.bk < 0 ? 'the CJI3 lines of every bucket, with their codes' : 'the CJI3 lines of this bucket, with their codes',
    ],
    ...(ST.bk === SUBI && SUBI >= 0 ? [['subpo', 'POs', 'the items of every PO, with their invoices – code by PO']] : []),
  ]
    .map(([k, l, h]) => `<button data-cv="${k}" class="${cur === k ? 'on' : ''}"><b>${l}</b><small>${h}</small></button>`)
    .join('')}</div>`;
// Coding › All buckets › Items: every item of every bucket in one list, grouped by bucket, with the columns all buckets share;
// To code = largest first (as in a bucket); a code typed here codes the item, as on its bucket's page
function codAllDef() {
  const uc = (it) => {
      const j = (BK[it.bi].cols || []).indexOf('Unit');
      return j >= 0 ? it.vals[j] || '' : '';
    },
    all = BK.flatMap((bk) => bk.items),
    inc = all.filter((it) => it.inc !== 'No'),
    cm = {
      todo: inc.filter((it) => statusOf(it) !== 'Coded').length,
      coded: all.filter((it) => statusOf(it) === 'Coded').length,
      all: all.length,
    };
  pinSync();
  // from Budget / Forecast › Outside the cost report (owner, 5.41): the items whose cost is on no PKG of the cost report
  const out = ST.outBud && ST.bud ? inc.filter((it) => Math.abs(it.td) >= 0.5 && !budPkgOf(it.pkg)) : null;
  const list = out || (ST.next ? inc.filter((it) => statusOf(it) !== 'Coded' || pinIt(it)) : all),
    gt = new Map();
  list.forEach((it) => gt.set(it.bi, (gt.get(it.bi) || 0) + Math.abs(it.td)));
  const rows = list
    .slice()
    .sort((x, y) => (ST.next ? gt.get(y.bi) - gt.get(x.bi) || x.bi - y.bi : x.bi - y.bi) || Math.abs(y.td) - Math.abs(x.td))
    .map((it, i) => ({ it, g: BK[it.bi].id, rk: i + 1 }));
  const cols = [
    { k: 'rk', l: '#', w: 52, num: 1, fixW: 1, v: (r) => r.rk, h: (r) => `<td class="num help">${r.rk}</td>` },
    {
      k: 'it',
      l: 'Item',
      w: 124,
      fixW: 1,
      fz: 1,
      v: (r) => itemCode(r.it),
      h: (r) =>
        `<td title="${esc(BK[r.it.bi].id + ' · ' + itemCode(r.it))}"><i class="bkdot" style="background:${bkColor(r.it.bi)}"></i><a class="lk open" title="Open its CJI3 lines">${esc(itemCode(r.it))}</a></td>`,
    },
    {
      k: 'ds',
      l: 'Description',
      w: 300,
      fixW: 1,
      v: (r) => itemDesc(r.it),
      h: (r) => `<td dir="auto" title="${esc(itemDesc(r.it))}">${esc(itemDesc(r.it))}</td>`,
    },
    {
      k: 'un',
      l: 'Unit',
      w: 58,
      fixW: 1,
      v: (r) => uc(r.it),
      h: (r) => `<td>${uc(r.it) ? `<span class="u" style="background:${unitCol(uc(r.it))}">${esc(uc(r.it))}</span>` : ''}</td>`,
    },
    ...['pkg', 'mnl', 'ce'].map((f) => ({
      k: f,
      l: f === 'pkg' ? 'PKG' : f === 'ce' ? 'Cost el.' : 'MNL',
      tip: CTIP[f],
      w: f === 'ce' ? 112 : f === 'mnl' ? 74 : 96,
      fixW: 1,
      noI: f === 'mnl' ? 1 : 0,
      code: 1,
      v: (r) => r.it[f] || '(blank)',
      h: (r) => codeInput(r.it, f),
    })),
    numC('td', 'To date', 110, (r) => r.it.td, { h: (r) => `<td class="num"><b>${fmt(r.it.td)}</b></td>` }),
    numC('pct', '%', 64, (r) => Math.abs(r.it.td) / (gt.get(r.it.bi) || 1), { f: (x) => (100 * x).toFixed(1) + '%' }),
    { k: 'st', l: 'Status', tip: CTIP.st, w: 110, v: (r) => statusOf(r.it), h: (r) => stCell(r.it) },
    {
      k: 'inc',
      l: 'Incl.',
      tip: CTIP.inc,
      w: 66,
      noI: 1,
      v: (r) => r.it.inc,
      h: (r) => `<td><button class="incb ${r.it.inc === 'No' ? 'no' : ''}">${r.it.inc === 'No' ? 'No' : 'Yes'}</button></td>`,
    },
    numC('qty', 'Qty', 88, (r) => r.it.qtd, { f: fq }),
    numC('rate', 'Rate', 82, (r) => (Math.abs(r.it.qtd) > 1e-9 ? r.it.td / r.it.qtd : 0), { f: fmt2 }),
    numC('tm', R.repLab, 100, (r) => r.it.tm),
    numC('n', 'Lines', 62, (r) => r.it.n),
  ];
  cols.forEach((c) => {
    if (['qty', 'rate', 'tm', 'td', 'pct'].includes(c.k)) c.fixW = 1;
  });
  return {
    cols,
    rows,
    sel: true,
    status: true,
    groups: true,
    cm,
    extraTools: out
      ? `<span class="outchip" title="Items coded to a PKG that is not in the cost report, or not coded yet – give them a PKG of the cost report">Outside the cost report · ${out.length.toLocaleString('en-US')} item${out.length === 1 ? '' : 's'} · ${fmtM(out.reduce((s, it) => s + it.td, 0))} <button data-outbud="x" aria-label="Show every item again">✕</button></span>`
      : '',
    gSpanK: 'ce',
    gCells: (g, rs) => ({ td: fmt(rs.reduce((x, r) => x + r.it.td, 0)) }),
    gLabel: (g, rs) =>
      `<b>${esc(g)}</b> <span class="gm">${rs.length.toLocaleString('en-US')} item${rs.length === 1 ? '' : 's'}${ST.next ? ' to code' : ''} · ${fmtM(rs.reduce((x, r) => x + Math.abs(r.it.td), 0))}</span>`,
    rowCls: () => '',
    foot: (rs) => ({ td: fmt(rs.reduce((s, r) => s + r.it.td, 0)), tm: fmt(rs.reduce((s, r) => s + r.it.tm, 0)) }),
  };
}
function pageDef() {
  const D = pageDef0();
  if (SUI && (ST.tab === 'cod' || ST.tab === 'lines') && D && D.cols) stpCbyCol(D); // the steps preview: the Coded by column
  return D;
}
function pageDef0() {
  if (ST.tab !== 'lines' && ST.tab !== 'xpm' && ST.tab !== 'cod' && ST.bk < 0) ST.bk = Math.max(0, MATI);
  const bi = ST.bk,
    b = bi >= 0 ? BK[bi] : null,
    rep = R.rep;
  if (SUI && ST.tab === 'cod' && ST.next) {
    // calm design (owner): Code keeps one view – Hide coded items is only a filter, the view changes from Families / Groups / Items
    ST.next = false;
    vs().st = 'Not coded';
  }
  if (ST.tab === 'cod' && bi < 0) return codAllDef();
  if (ST.tab === 'cod') {
    const GN = META.grpNames || {},
      gName = (g) => (GN[g] ? g + ' · ' + GN[g] : g || ''),
      grpCol2 = {
        k: 'c2',
        l: 'Group',
        w: 190,
        v: (r) => gName(r.it.vals[2]),
        h: (r) =>
          `<td title="${esc(gName(r.it.vals[2]))}">${esc(r.it.vals[2])} <span class="help">${esc(GN[r.it.vals[2]] || '')}</span></td>`,
      };
    const cols = [],
      nameCol = {
        k: 'nm',
        l: 'Name (CJI3)',
        w: 210,
        v: (r) => (r.it.names ? r.it.names[0][0] : ''),
        h: (r) => {
          const n = r.it.names;
          if (!n) return '<td></td>';
          return `<td title="${esc(
            n
              .slice(0, 12)
              .map((x) => x[0] + ' · ' + fmt(x[1]))
              .join('\n') + (n.length > 12 ? '\n… ' + (n.length - 12) + ' more' : '')
          )}"><span dir="auto" style="unicode-bidi:isolate">${esc(n[0][0])}</span>${n.length > 1 ? ` <span class="help">+${n.length - 1}</span>` : ''}</td>`;
        },
      };
    b.cols.forEach((lab, j) => {
      if (bi === MATI && j < 2) return;
      if (bi === MATI && lab === 'Unit') cols.push(nameCol);
      if (bi === MATI && lab === 'Group') {
        cols.push(grpCol2);
        return;
      }
      const w = Math.min(320, Math.max(70, lab === 'Description' || /name/i.test(lab) ? 300 : lab === 'Type of works' ? 170 : 96));
      cols.push({
        k: 'c' + j,
        l: lab,
        w: lab === 'Unit' ? 58 : w,
        v: (r) => r.it.vals[j],
        h: (r) =>
          lab === 'Unit'
            ? `<td>${r.it.vals[j] ? `<span class="u" style="background:${unitCol(r.it.vals[j])}">${esc(r.it.vals[j])}</span>` : ''}</td>`
            : j === (bi === MATI ? 3 : isSub(bi) ? 1 : 0)
              ? `<td title="${esc(r.it.vals[j])}"><a class="lk open" title="Open its CJI3 lines">${esc(r.it.vals[j])}</a></td>`
              : `<td dir="auto" title="${esc(r.it.vals[j])}">${esc(r.it.vals[j])}</td>`,
        fz: j <= (bi === MATI ? 3 : isSub(bi) ? 1 : 0) ? 1 : 0,
      });
    });
    codeF(bi).forEach((f) =>
      cols.push({
        k: f,
        l: f === 'pkg' ? 'PKG – package' : FN[f],
        tip: CTIP[f],
        w: (f === 'ce' ? 112 : f === 'div' ? 88 : f === 'mnl' ? 66 : 104) + 18,
        code: 1,
        v: (r) => r.it[f] || '(blank)',
        h: (r) => codeInput(r.it, f),
      })
    );
    cols.push(
      { k: 'st', l: 'Status', tip: CTIP.st, w: 118, v: (r) => statusOf(r.it), h: (r) => stCell(r.it) },
      {
        k: 'inc',
        l: 'Include',
        tip: CTIP.inc,
        w: 92,
        v: (r) => r.it.inc,
        h: (r) => `<td><button class="incb ${r.it.inc === 'No' ? 'no' : ''}">${r.it.inc === 'No' ? 'No' : 'Yes'}</button></td>`,
      }
    );
    if (b.qty)
      cols.push(
        numC('qty', 'Qty to date', 96, (r) => r.it.qtd, { f: fq }),
        numC('rate', 'Rate', 84, (r) => (Math.abs(r.it.qtd) > 1e-9 ? r.it.td / r.it.qtd : 0), { f: fmt2 })
      );
    cols.push(
      numC('td', 'To date', 112, (r) => r.it.td || (r.it.uns ? r.it.exc : 0), {
        h: (r) =>
          r.it.uns && !r.it.td && r.it.exc
            ? `<td class="num" title="Not yet settled in CJI3 – left out, not counted. Switch its months on in the Unsettled tab.">${fmt(r.it.exc)}</td>`
            : `<td class="num"><b>${fmt(r.it.td)}</b></td>`,
      }),
      numC('tm', R.repLab, 112, (r) => r.it.tm),
      numC('pe', 'Pending', 92, (r) => r.it.pe),
      numC('n', 'Lines', 62, (r) => r.it.n),
      { k: 'nw', l: 'New', w: 56, v: (r) => (r.it.nw ? 'New' : ''), h: (r) => `<td class="help">${r.it.nw ? 'New' : ''}</td>` }
    );
    SUG = null;
    const gs = ST.grpSel[bi] || '',
      inG = (it) => grpOk(it, gs),
      inB = b.items.filter(inG);
    const cm = {
      todo: inB.filter((it) => it.inc !== 'No' && statusOf(it) !== 'Coded').length,
      coded: inB.filter((it) => statusOf(it) === 'Coded').length,
      all: inB.length,
    };
    if (ST.next) {
      // the not-coded items, biggest first; coding one takes it off the list
      const inc = inB.filter((it) => it.inc !== 'No'),
        tot = inc.reduce((s, it) => s + Math.abs(it.td), 0) || 1,
        done = inc.filter((it) => statusOf(it) === 'Coded').reduce((s, it) => s + Math.abs(it.td), 0);
      pinSync();
      const todo = inc.filter((it) => statusOf(it) !== 'Coded' || pinIt(it)).sort((x, y) => Math.abs(y.td) - Math.abs(x.td)); // one you code here stays until the view changes
      let run = done,
        n80 = 0;
      const cum = new Map();
      todo.forEach((it, i) => {
        run += Math.abs(it.td);
        cum.set(it, run / tot);
        if (!n80 && run >= 0.8 * tot) n80 = i + 1;
      });
      const ix = cols.findIndex((c) => c.k === 'st');
      cols.splice(ix, 1, {
        k: 'why',
        l: 'Suggested because',
        w: 300,
        v: (r) => (sugOf(r.it) || {}).why || '',
        h: (r) => {
          const s = sugOf(r.it);
          return `<td class="help" title="${esc(s ? s.why : 'no suggestion – type a code')}">${s ? `<span class="ent">↵</span> <span style="color:#2F5597">${esc(s.why)}</span>` : 'no suggestion – type a code'}</td>`;
        },
      });
      cols.unshift({ k: 'rk', l: '#', w: 64, num: 1, fixW: 1, v: (r) => r.rk, h: (r) => `<td class="num help">${r.rk}</td>` });
      {
        const td = cols.splice(
          cols.findIndex((c) => c.k === 'td'),
          1
        )[0];
        td.l = 'To date';
        // % = the item's share of its group (Subcontractor: its type of works), else of the bucket; the group row: its share of the bucket
        const byT0 = isSub(bi),
          gKey = (it) => (byT0 ? String(it.vals[0] || '(no type of works)') : ''),
          gTot = new Map();
        inc.forEach((it) => gTot.set(gKey(it), (gTot.get(gKey(it)) || 0) + Math.abs(it.td)));
        cols.splice(
          cols.findIndex((c) => c.k === 'ce') + 1,
          0,
          td,
          numC('pct', '%', 64, (r) => Math.abs(r.it.td) / (gTot.get(gKey(r.it)) || 1), { f: (x) => (100 * x).toFixed(1) + '%' })
        );
        PCT_TOT = tot;
      } // the codes first, then what the item costs and its share
      {
        const iw = cols.findIndex((c) => c.k === 'why');
        if (iw >= 0) cols.push(cols.splice(iw, 1)[0]); // the suggestion reason goes last
      }
      // narrow columns, short headers: the coding fits the screen (the explanation stays on hover)
      {
        const W = {
            rk: 52,
            c1: 88,
            c3: 70,
            c5: 70,
            td: 100,
            pct: 64,
            pkg: 96,
            mnl: 74,
            ce: 112,
            why: 150,
            inc: 66,
            qty: 88,
            rate: 82,
            tm: 100,
          },
          L = { pkg: 'PKG', ce: 'Cost el.', inc: 'Incl.', qty: 'Qty', why: 'Suggested' };
        cols.forEach((c) => {
          if (W[c.k]) {
            c.w = W[c.k];
            c.fixW = 1;
          }
          if (L[c.k]) c.l = L[c.k];
          if (['mnl', 'inc', 'pct'].includes(c.k)) c.noI = 1;
          if (/^Description$/.test(c.l)) {
            c.w = 300;
            c.fixW = 1;
          }
        });
      }
      const bar = `<span class="nxp" title="Share of this bucket's to-date cost on coded items"><span class="nxb"><i style="width:${((100 * done) / tot).toFixed(1)}%"></i><u></u></span><small><b>${((100 * done) / tot).toFixed(1)}%</b> coded · ${done / tot >= 0.8 ? 'past <b>80%</b> of the cost' : `the next <b>${n80}</b> item${n80 === 1 ? '' : 's'} bring you to <b>80%</b>`} · ${todo.length.toLocaleString('en-US')} to code</small></span>`;
      const gb = document.getElementById('nxbar');
      if (gb) gb.innerHTML = bar; // the progress sits in the keys strip
      // Subcontractor: grouped by type of works (the group row carries it, so the column goes and the code boxes come on screen)
      const byT = isSub(bi);
      let rows2 = todo.map((it, i) => ({ it, g: byT ? String(it.vals[0] || '(no type of works)') : '', rk: i + 1 }));
      if (byT) {
        const gt = new Map();
        rows2.forEach((r) => gt.set(r.g, (gt.get(r.g) || 0) + Math.abs(r.it.td)));
        rows2 = rows2.sort((x, y) => gt.get(y.g) - gt.get(x.g) || x.rk - y.rk);
        const ix0 = cols.findIndex((c) => c.k === 'c0');
        if (ix0 >= 0) cols.splice(ix0, 1);
      }
      return {
        cols,
        rows: rows2,
        sel: true,
        status: true,
        groups: byT,
        gSpanK: (cols[cols.findIndex((c) => c.k === 'td') - 1] || {}).k,
        gCells: byT
          ? (g, rs) => {
              const t = rs.reduce((x, r) => x + r.it.td, 0);
              return { td: fmt(t), pct: `<b>${((100 * Math.abs(t)) / (PCT_TOT || 1)).toFixed(1)}%</b>` };
            }
          : null,
        gLabel: (g, rs) =>
          `<b dir="auto" style="unicode-bidi:isolate">${esc(g)}</b> <span class="gm">${rs.length} to code · ${fmtM(rs.reduce((x, r) => x + Math.abs(r.it.td), 0))}</span>`,
        cm,
        extraTools: '',
        rowCls: () => '',
        foot: (rs) => ({
          td: fmt(rs.reduce((s, r) => s + r.it.td, 0)),
          tm: fmt(rs.reduce((s, r) => s + r.it.tm, 0)),
          pe: fmt(rs.reduce((s, r) => s + r.it.pe, 0)),
        }),
      };
    }
    const fam = hasFam(b),
      m3 = bi === MATI && b.tree;
    let rows = inB.map((it, i) => ({ it, g: b.tree ? it.grp : '', g2: m3 ? rlL3(it.vals[2]) : '', i0: i }));
    if (m3) {
      // inside a division: its level-3 groups, the largest first; the items keep their order
      const gt = new Map(),
        k = (r) => r.g + '|' + r.g2;
      rows.forEach((r) => gt.set(k(r), (gt.get(k(r)) || 0) + Math.abs(r.it.td)));
      const go = [...new Set(rows.map((r) => r.g))];
      rows = rows.sort(
        (x, y) =>
          go.indexOf(x.g) - go.indexOf(y.g) ||
          !x.g2 - !y.g2 ||
          gt.get(k(y)) - gt.get(k(x)) ||
          (x.g2 < y.g2 ? -1 : x.g2 > y.g2 ? 1 : 0) ||
          x.i0 - y.i0
      );
    }
    const zoom = zoomSeg(b);
    const sumC = (rs) => ({
      td: fmt(rs.reduce((x, r) => x + r.it.td, 0)),
      tm: fmt(rs.reduce((x, r) => x + r.it.tm, 0)),
      pe: fmt(rs.reduce((x, r) => x + r.it.pe, 0)),
      n: rs.reduce((x, r) => x + r.it.n, 0).toLocaleString('en-US'),
    });
    return {
      cols,
      rows,
      sel: true,
      status: true,
      cm,
      groups: b.tree,
      noGroupBtns: !!b.tree,
      extraTools: zoom,
      fam: fam ? famOf : null,
      gCells: b.tree ? (g, rs) => sumC(rs) : null,
      l3: m3
        ? (c, rs) => {
            const its = rs.map((r) => r.it),
              cd = its.filter((x) => statusOf(x) === 'Coded').length;
            return `<span dir="auto" style="unicode-bidi:isolate">${esc(rlL3Name(c))}</span><span class="gm">${its.length} item${its.length === 1 ? '' : 's'} · coded ${cd}/${its.length} · to date ${fmtM(its.reduce((s, x) => s + x.td, 0))}</span>`;
          }
        : null,
      gSpanK: 'auto',
      fLabel: famLabel,
      rowCls: (r) => (r.it.uns && !r.it.td && r.it.exc ? 'uns exc' : ''),
      gLabel: (g, rs) => {
        const its = rs.map((r) => r.it),
          c = its.filter((x) => statusOf(x) === 'Coded'),
          td = its.reduce((s, x) => s + x.td, 0),
          tdc = c.reduce((s, x) => s + x.td, 0),
          un = its.filter((x) => x.uns),
          unx = un.reduce((s, x) => s + x.exc, 0);
        return `<span dir="auto" style="unicode-bidi:isolate">${esc(tcase(fam ? grpTail(g) : g))}</span><span class="gm">${its.length} items · coded ${c.length}/${its.length}${b.tree ? (m3 ? ' · to date ' + fmtM(td) : '') : ' · to date ' + fmt(td)}${un.length ? ` · not settled, left out ${fmt(unx)}` : ''}</span><span class="gb"><i style="width:${td ? ((100 * tdc) / td).toFixed(0) : 0}%"></i></span>`;
      },
      foot: (rs) => {
        const o = {};
        o.td = fmt(rs.reduce((s, r) => s + r.it.td, 0));
        o.tm = fmt(rs.reduce((s, r) => s + r.it.tm, 0));
        o.pe = fmt(rs.reduce((s, r) => s + r.it.pe, 0));
        return o;
      },
    };
  }
  if (ST.tab === 'xpm' && xpPage() !== 'month' && xpPage() !== 'lines') return xpReport();
  if (ST.tab === 'pm' || (ST.tab === 'xpm' && xpPage() === 'month')) {
    const X = ST.tab === 'xpm',
      xb = X ? BK.map((x, k) => k) : null;
    const mode = (X ? xb.some((k) => BK[k].qty) : b.qty) ? (X ? ST.xpMode || 'All' : ST.pmMode) : 'Amount',
      subs = mode === 'All' ? ['Qty', 'Rate', 'Amount'] : [mode],
      slots = X ? slotsOf().filter((sl) => sl.idx.some((k) => k >= (ST.xpFrom ?? 0) && k <= (ST.xpTo ?? NP - 1))) : slotsOf(),
      lead = [],
      XS = X && ST.xpView === 'sum';
    if (X) {
      lead.push({
        k: 'bk',
        l: 'Bucket',
        w: 140,
        fz: 1,
        v: (r) => BK[r.it.bi].id,
        h: (r) =>
          `<td title="${esc(BK[r.it.bi].id)}"><span class="bkc"><i style="background:${bkColor(r.it.bi)}"></i>${esc(BK[r.it.bi].short)}</span></td>`,
      });
      ['pkg', 'mnl', 'ce'].forEach((f) =>
        lead.push({
          k: f,
          l: FN[f],
          tip: CTIP[f],
          w: (f === 'ce' ? 112 : f === 'mnl' ? 66 : 96) + 18,
          code: 1,
          v: (r) => r.e[f] || '(blank)',
          h: (r) =>
            r.e[f]
              ? `<td${r.e.hand ? ' class="xph" title="Coded on its CJI3 lines (not the item code)"' : ''}><b>${esc(r.e[f])}</b>${r.e.hand && f === 'pkg' ? ' <span class="help">✎</span>' : ''}</td>`
              : '<td class="help">–</td>',
        })
      );
      lead.push(srcCol);
      lead.push(
        {
          k: 'code',
          l: 'Item',
          w: 130,
          v: (r) => itemCode(r.it),
          h: (r) => `<td title="${esc(itemCode(r.it))}"><a class="lk open" title="Open its CJI3 lines">${esc(itemCode(r.it))}</a></td>`,
        },
        {
          k: 'desc',
          l: 'Description',
          w: 240,
          v: (r) => itemDesc(r.it),
          h: (r) => `<td dir="auto" title="${esc(itemDesc(r.it))}">${esc(itemDesc(r.it))}</td>`,
        },
        gtyCol,
        { k: 'po', l: 'PO', w: 104, v: (r) => r.e.po || '', h: (r) => `<td class="xpo">${esc(r.e.po || '')}</td>` },
        {
          k: 'sup',
          l: 'Subcontractor',
          w: 200,
          v: (r) => r.e.sup || '',
          h: (r) => `<td dir="auto" class="xpo" title="${esc(r.e.sup || '')}">${esc(r.e.sup || '')}</td>`,
        }
      );
    } else {
      lead.push({
        k: 'code',
        l: b.cols[bi === MATI ? 3 : isSub(bi) ? 1 : 0],
        w: 110,
        fz: 1,
        v: (r) => itemCode(r.it),
        h: (r) => `<td><a class="lk open" title="Open its CJI3 lines">${esc(itemCode(r.it))}</a></td>`,
      });
      if (itemDesc(b.items[0]) !== '' || bi === MATI || isSub(bi))
        lead.push({
          k: 'desc',
          l: 'Description',
          w: 240,
          v: (r) => itemDesc(r.it),
          h: (r) => `<td dir="auto" title="${esc(itemDesc(r.it))}">${esc(itemDesc(r.it))}</td>`,
        });
      ['pkg', 'mnl', 'ce'].forEach((f) =>
        lead.push({
          k: f,
          l: FN[f],
          w: f === 'ce' ? 96 : 66,
          code: 1,
          v: (r) => r.it[f] || '(blank)',
          h: (r) => `<td><b>${esc(r.it[f])}</b></td>`,
        })
      );
    }
    const agg = (it, idx, sub, e) => {
      const s = e || it;
      let a = 0,
        q = 0;
      for (const p of idx) {
        a += s.p[p];
        q += s.q[p];
      }
      return sub === 'Qty' ? q : sub === 'Rate' ? (Math.abs(q) > 1e-9 ? a / q : 0) : a;
    };
    const fmtOf = (sub) => (sub === 'Qty' ? fq : sub === 'Rate' ? fmt2 : fmt),
      tdIdx = PER.slice(0, NP - 1).map((x, k) => k),
      cols = [...lead];
    if (XS) xpSumCols(cols, subs, mode, agg, fmtOf, tdIdx);
    else
      slots.forEach((sl, si) =>
        subs.forEach((sub) =>
          cols.push(
            numC(
              's' + si + sub,
              mode === 'All' ? sub : sl.label,
              mode === 'All' ? (sub === 'Rate' ? 78 : 90) : 98,
              (r) => agg(r.it, sl.idx, sub, r.e),
              {
                f: fmtOf(sub),
                pl: sl.label,
                th: (sl.idx.includes(rep) ? 'cut' : sl.kind === 'pend' ? 'pend' : '') + (sl.kind === 'q' || sl.kind === 'y' ? ' agg' : ''),
                cls: () =>
                  sl.idx.includes(rep)
                    ? 'cutc'
                    : sl.kind !== 'open' && sl.kind !== 'pend' && rep > 0 && Math.min(...sl.idx) > rep
                      ? 'after'
                      : '',
                slot: si,
                sub,
                pidx: sl.idx,
              }
            )
          )
        )
      );
    if (!XS)
      subs.forEach((sub) =>
        cols.push(
          numC('td' + sub, mode === 'All' ? sub : sub === 'Amount' ? 'To date' : sub + ' to date', 104, (r) => agg(r.it, tdIdx, sub, r.e), {
            f: fmtOf(sub),
            pl: 'To date',
            h: (r) => `<td class="num"><b>${fmtOf(sub)(agg(r.it, tdIdx, sub, r.e))}</b></td>`,
            slot: 'td',
            sub,
            pidx: tdIdx,
          })
        )
      );
    // header bands: years › quarters (› month when Qty · Rate · Amount)
    const nL = lead.length,
      bands = [],
      yr = [],
      qr = [],
      mr = [];
    const spanOf = (pred) => slots.filter(pred).length * subs.length;
    yr.push({ l: '', span: nL, cls: 'blank' });
    qr.push({ l: '', span: nL, cls: 'blank' });
    mr.push({ l: '', span: nL, cls: 'blank' });
    slots.forEach((sl, si) => {
      if (sl.kind === 'open' || sl.kind === 'pend') {
        yr.push({ l: '', span: subs.length, cls: 'blank' });
        qr.push({ l: '', span: subs.length, cls: 'blank' });
      } else {
        if (si === 0 || slots[si - 1].y !== sl.y || slots[si - 1].kind === 'open')
          yr.push({
            l: `${PF.has('Y' + sl.y) ? '+' : '−'} ${sl.y}`,
            span: spanOf((x) => x.y === sl.y && x.kind !== 'open' && x.kind !== 'pend'),
            cls: 'tog y',
            tog: 'Y' + sl.y,
          });
        if (sl.kind === 'y') qr.push({ l: 'year total', span: subs.length, cls: 'q' });
        else if (si === 0 || slots[si - 1].q !== sl.q || slots[si - 1].y !== sl.y)
          qr.push({
            l: `${PF.has('Q' + sl.y + '-' + sl.q) ? '+' : '−'} Q${sl.q}-${String(sl.y).slice(2)}`,
            span: spanOf((x) => x.y === sl.y && x.q === sl.q && (x.kind === 'm' || x.kind === 'q')),
            cls: 'tog q',
            tog: 'Q' + sl.y + '-' + sl.q,
          });
      }
      mr.push({ l: sl.label, span: subs.length, cls: sl.idx.includes(rep) ? 'cutb' : '' });
    });
    [yr, qr, mr].forEach((row) => row.push({ l: mode === 'All' ? 'To date' : '', span: subs.length, cls: 'blank' }));
    // Expenses per month: the coding and the item first, then the months – bucket, source and the other details behind To date
    if (X && !XS) {
      // the coding stays in view: PKG, MNL, cost element, item, description and PO are frozen on the left
      // the owner's order (5.186): what it is, its codes, the item, its PO – then the months; Bucket … Item stay on screen
      const front = ['bk', 'src', 'gty', 'pkg', 'mnl', 'ce', 'code', 'desc', 'po', 'sup'],
        FZ = ['bk', 'src', 'gty', 'pkg', 'mnl', 'ce', 'code'],
        W = { bk: 120, src: 92, gty: 170, pkg: 76, mnl: 64, ce: 100, code: 104, desc: 230, po: 100, sup: 170 },
        lead0 = cols.slice(0, nL),
        head = front.map((k) => lead0.find((c) => c.k === k)).filter(Boolean),
        tail = lead0.filter((c) => !front.includes(c.k));
      head.forEach((c) => {
        c.fz = FZ.includes(c.k) ? 1 : 0;
        if (['pkg', 'mnl', 'ce'].includes(c.k)) c.noI = 1; // short headers, the explanation stays on hover
        if (W[c.k]) {
          c.w = W[c.k];
          c.fixW = 1;
        }
      });
      lead0.forEach((c) => {
        if (!front.includes(c.k)) c.fz = 0;
      });
      if (tail.length) {
        const rest = cols.slice(nL);
        cols.length = 0;
        cols.push(...head, ...rest, ...tail);
        mr[0].span = head.length;
        mr.push({ l: 'details', span: tail.length, cls: 'blank' });
      } else {
        const rest = cols.slice(nL);
        cols.length = 0;
        cols.push(...head, ...rest);
        mr[0].span = head.length;
      }
    }
    if (X) {
      bands.length = 0;
      if (mode === 'All') bands.push(XS ? xpSumBand(nL, subs) : mr);
      xpBlocks(cols, subs);
    } else {
      bands.push(yr, qr);
      if (mode === 'All') bands.push(mr);
    }
    const live = (e) => xb.includes(e.b) && e.p.some((v) => Math.abs(v) >= 0.005),
      tdOf = (e) => {
        let t = 0;
        for (let k = 0; k < NP - 1; k++) t += e.p[k];
        return t;
      };
    const xr = X
      ? [...[...R.exps.values()].filter((e) => e.b !== SUBI), ...R.expPoS.values()]
          .filter(live)
          .filter(xpSrcOk)
          .filter((e) => !SUI || teamBk(e.b)) // steps preview: a part sees its own buckets
          .sort(
            (x, y) =>
              x.b - y.b ||
              x.ii - y.ii ||
              String(x.pkg + x.mnl + x.ce).localeCompare(String(y.pkg + y.mnl + y.ce)) ||
              String(x.po || '').localeCompare(String(y.po || '')) ||
              srcRank(x.src) - srcRank(y.src) ||
              Math.abs(tdOf(y)) - Math.abs(tdOf(x))
          )
      : [];
    const rows = X
      ? xr.map((e, n) => ({
          it: BK[e.b].items[e.ii],
          e,
          g: xpGrp(e),
          xk: 'X' + n,
          rep:
            n > 0 &&
            e.po !== undefined &&
            xr[n - 1].b === e.b &&
            xr[n - 1].ii === e.ii &&
            xr[n - 1].pkg === e.pkg &&
            xr[n - 1].mnl === e.mnl &&
            xr[n - 1].ce === e.ce,
          stx: e.pkg && e.mnl && e.ce ? 'Coded' : 'Not coded',
        }))
      : b.items.map((it) => ({ it, g: b.tree ? it.grp : '' }));
    const footF = (rs) => {
      const o = {};
      cols.forEach((c) => {
        if (c.slot === undefined) return;
        const idx = c.pidx || (c.slot === 'td' ? tdIdx : slots[c.slot].idx);
        let a = 0,
          q = 0;
        rs.forEach((r) => {
          const s = r.e || r.it;
          idx.forEach((p) => {
            a += s.p[p];
            q += s.q[p];
          });
        });
        o[c.k] =
          X && c.sub !== 'Amount' ? '' : c.sub === 'Qty' ? fq(q) : c.sub === 'Rate' ? (Math.abs(q) > 1e-9 ? fmt2(a / q) : '') : fmt(a);
      });
      return o;
    };
    const pmSeg = (q) =>
      (q
        ? `<span class="seg">${[
            ['All', 'Qty · Rate · Amount'],
            ['Amount', 'Amount'],
            ['Qty', 'Qty'],
            ['Rate', 'Rate'],
          ]
            .map(([m, l]) => `<button data-pm="${m}" class="${mode === m ? 'on' : ''}">${l}</button>`)
            .join('')}</span>`
        : '') + ` <span class="seg">${['Months', 'Quarters', 'Years'].map((v) => `<button data-pv="${v}">${v}</button>`).join('')}</span>`;
    if (X) return xpMonthDef({ cols, rows, bands, footF, mode, hasQ: xb.some((k) => BK[k].qty) });
    const fam = hasFam(b);
    return {
      cols,
      rows,
      bands,
      groups: b.tree,
      noGroupBtns: !!b.tree,
      fam: fam ? famOf : null,
      fLabel: famLabel,
      gCells: b.tree ? (g, rs) => footF(rs) : null,
      gSpanK: 'auto',
      gLabel: (g, rs) =>
        `<span dir="auto" style="unicode-bidi:isolate">${esc(fam ? grpTail(g) : g)}</span><span class="gm">${rs.length} items</span>`,
      foot: footF,
      extraTools:
        zoomSeg(b) +
        ' ' +
        (b.qty
          ? `<span class="seg">${[
              ['Amount', 'Amount'],
              ['Qty', 'Qty'],
              ['Rate', 'Rate'],
              ['All', 'Qty · Rate · Amount'],
            ]
              .map(([m, l]) => `<button data-pm="${m}" class="${mode === m ? 'on' : ''}">${l}</button>`)
              .join('')}</span>`
          : '') +
        ` <span class="seg">${['Months', 'Quarters', 'Years'].map((v) => `<button data-pv="${v}">${v}</button>`).join('')}</span>`,
    };
  }
  if (ST.tab === 'lines' || ST.tab === 'xpm') {
    // the xpm case is Expenses › SAP CJI3 transactions: every bucket
    // one bucket, or every line of every bucket (bi = -1); grouped by item; tick lines (header ☐ = all lines that pass the filters) and code them
    const XL = ST.tab === 'xpm',
      LF = XL ? ST.xpLF : null,
      all = XL || bi < 0,
      idx = [],
      gs = all ? '' : ST.grpSel[bi] || '',
      gOk = (i) => grpOk(BK[bi].items[L.it[i]], gs); // the side list's group / family, as on Coding
    const lfOk = (i) => {
      if (!LF) return true;
      if (L.b[i] !== LF.b || L.it[i] !== LF.ii) return false;
      if (LF.po && (S[L.po[i]] || '(no PO)') !== LF.po) return false;
      if (!LF.codes) return true;
      if (!R.inc[i]) return false;
      const o = lnO(i),
        t = BK[L.b[i]].items[L.it[i]];
      return ['pkg', 'mnl', 'ce'].every((f) => (o && o[f] !== undefined ? o[f] : t[f]) === LF.codes[f]);
    };
    for (let i = 0; i < N; i++)
      if ((XL ? !UNS[i] && lfOk(i) : (all && (!XB.size || XB.has(L.b[i]))) || (L.b[i] === bi && gOk(i))) && (XL || monLineOk(i)))
        idx.push(i);
    const it = (i) => BK[L.b[i]].items[L.it[i]],
      ef = (i, f) => {
        const o = lnO(i);
        return o && o[f] !== undefined ? o[f] : it(i)[f];
      };
    const anyQ = all ? true : b.qty,
      isMat = !all && bi === MATI,
      isS = !all && isSub(bi);
    const tx = (k, l, w, arr) => ({
      k,
      l,
      w,
      v: (r) => S[arr[r.i]],
      h: (r) => `<td dir="auto" title="${esc(S[arr[r.i]])}">${esc(S[arr[r.i]])}</td>`,
    });
    // flat, like Coding: one row per CJI3 line – the item's Coding columns first, then the line's codes, status, include, and every line detail
    const GN = META.grpNames || {},
      iv = (r, j) => it(r.i).vals[j] || '',
      cols = [];
    if (all)
      cols.push(
        {
          k: 'bk',
          l: 'Bucket',
          w: 130,
          v: (r) => BK[L.b[r.i]].id,
          h: (r) =>
            `<td title="${esc(BK[L.b[r.i]].id)}">${isOB(r.i) ? OBTAG + ' ' : ''}<span class="bkc"><i style="background:${bkColor(L.b[r.i])}"></i>${esc(BK[L.b[r.i]].short)}</span></td>`,
        },
        {
          k: 'item',
          l: 'Item',
          w: 120,
          fz: 1,
          v: (r) => itemCode(it(r.i)),
          h: (r) => `<td><a class="lk open2" data-bi="${L.b[r.i]}" data-ii="${L.it[r.i]}">${esc(itemCode(it(r.i)))}</a></td>`,
        },
        {
          k: 'idesc',
          l: 'Description',
          w: 240,
          v: (r) => itemDesc(it(r.i)),
          h: (r) => `<td dir="auto" title="${esc(itemDesc(it(r.i)))}">${esc(itemDesc(it(r.i)))}</td>`,
        }
      );
    else
      b.cols.forEach((lab, j) => {
        if (isMat && j < 2) return;
        const code = j === (isMat ? 3 : isS ? 1 : 0);
        if (isMat && lab === 'Unit') cols.push(tx('name', 'Name (CJI3)', 210, L.name));
        cols.push({
          k: 'c' + j,
          l: lab,
          w:
            lab === 'Unit'
              ? 58
              : isMat && lab === 'Group'
                ? 190
                : lab === 'Description' || /name/i.test(lab)
                  ? 260
                  : lab === 'Type of works'
                    ? 170
                    : 100,
          ...(code ? { fz: 1 } : {}),
          v: (r) => (isMat && lab === 'Group' ? iv(r, j) + (GN[iv(r, j)] ? ' · ' + GN[iv(r, j)] : '') : iv(r, j)),
          h: (r) =>
            lab === 'Unit'
              ? `<td>${iv(r, j) ? `<span class="u" style="background:${unitCol(iv(r, j))}">${esc(iv(r, j))}</span>` : ''}</td>`
              : isMat && lab === 'Group'
                ? `<td title="${esc(iv(r, j))} ${esc(GN[iv(r, j)] || '')}">${isOB(r.i) ? OBTAG + ' ' : ''}${esc(iv(r, j))} <span class="help">${esc(GN[iv(r, j)] || '')}</span></td>`
                : code
                  ? `<td>${!isMat && j === 0 && isOB(r.i) ? OBTAG + ' ' : ''}<a class="lk open2" data-bi="${L.b[r.i]}" data-ii="${L.it[r.i]}">${esc(iv(r, j))}</a></td>`
                  : `<td dir="auto" title="${esc(iv(r, j))}">${!isMat && j === 0 && isOB(r.i) ? OBTAG + ' ' : ''}${esc(iv(r, j))}</td>`,
        });
      });
    if (all || !isMat) cols.push(tx('name', 'Name (CJI3)', 210, L.name));
    ['pkg', 'mnl', 'ce'].forEach((f) =>
      cols.push({
        k: f,
        l: FN[f],
        tip: CTIP[f],
        w: (f === 'ce' ? 104 : 80) + 18,
        code: 1,
        v: (r) => ef(r.i, f) || '(blank)',
        h: (r) => {
          const o = OVR[L.id[r.i]],
            w = WBC[r.i];
          return codeInput(it(r.i), f, o && o[f] !== undefined ? o[f] : undefined, w && w[f]);
        },
      })
    );
    cols.push(
      {
        k: 'st',
        l: 'Status',
        tip: "Coded = the line has every code (its own or its item's)",
        w: 118,
        v: (r) => lineStatusOf(r.i),
        h: (r) => `<td><span class="st ${lineStatusOf(r.i).split(' ')[0]}">${lineStatusOf(r.i)}</span></td>`,
      },
      {
        k: 'inc',
        l: 'Include',
        w: 92,
        v: (r) => ef(r.i, 'inc'),
        h: (r) =>
          // a line left out by a page, not by its Include (a pending invoice / order not added, a depreciation month out): say why
          ef(r.i, 'inc') !== 'No' && !R.inc[r.i] && (UNS[r.i] || L.b[r.i] === DEPI)
            ? `<td><span class="incw" title="${UNS[r.i] ? 'Not in CJI3 yet and not added – tick it on Data adjustment › ' + (L.b[r.i] === SUBI ? 'Pending subcontractor invoices' : 'Orders not settled') : 'This depreciation month is taken out on Data adjustment › Asset depreciation'}">${UNS[r.i] ? 'Not added' : 'Taken out'}</span></td>`
            : `<td><button class="incb ${ef(r.i, 'inc') === 'No' ? 'no' : ''}">${ef(r.i, 'inc') === 'No' ? 'No' : 'Yes'}</button>${OVR[L.id[r.i]] ? '<button class="rst" title="Back to the item\'s codes">↺</button>' : ''}</td>`,
      }
    );
    if (anyQ) cols.push(numC('qty', 'Qty', 84, (r) => L.qty[r.i], { f: fq }));
    cols.push(numC('amt', XL ? 'Amount (CJI3)' : 'Amount', 110, (r) => (XL ? L.amt[r.i] : R.amt[r.i]), { f: fmt2 }));
    cols.unshift(
      {
        k: 'date',
        l: 'Posting date',
        w: 92,
        v: (r) => (L.d[r.i] ? String(L.d[r.i]).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : ''),
        h: (r) => `<td>${L.d[r.i] ? String(L.d[r.i]).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : ''}</td>`,
      },
      { k: 'per', l: 'Period', w: 72, v: (r) => PER[R.per[r.i]], h: (r) => `<td><b>${PER[R.per[r.i]]}</b></td>` }
    ); // the posting date and period first
    // the line text, next to what the line is (owner, 5.27: on every bucket, material too)
    {
      const lt = tx('desc', 'Line text', 220, L.desc),
        at = cols.findIndex((c) => c.k === 'idesc');
      const at2 = at >= 0 ? at + 1 : cols.findIndex((c) => c.k === 'pkg');
      at2 >= 0 ? cols.splice(at2, 0, lt) : cols.push(lt);
    }
    if (isS || all)
      cols.push(
        { k: 'po', l: 'PO', w: 96, v: (r) => S[L.po[r.i]], h: (r) => `<td>${esc(S[L.po[r.i]])}</td>` },
        { k: 'sup', l: 'Subcontractor', w: 160, v: (r) => S[L.sup[r.i]], h: (r) => `<td dir="auto">${esc(S[L.sup[r.i]])}</td>` }
      );
    if (isS || (!all && BK[bi].zint))
      cols.push({ k: 'src', l: 'Source', w: 120, v: (r) => srcLab(SRC[r.i]), h: (r) => `<td>${esc(srcLab(SRC[r.i]))}</td>` });
    cols.push(
      { k: 'wbs', l: 'WBS element', w: 150, v: (r) => S[L.wbs[r.i]], h: (r) => `<td>${esc(S[L.wbs[r.i]])}</td>` },
      // the CJI3 text columns – the allocation information (as on the Excel Data sheets)
      tx('hdr', 'Header text', 200, L.hdr),
      tx('off', 'Offsetting account', 180, L.off),
      { k: 'doc', l: 'Document', w: 96, v: (r) => S[L.doc[r.i]], h: (r) => `<td>${esc(S[L.doc[r.i]])}</td>` },
      {
        k: 'ty',
        l: 'Type',
        w: 64,
        v: (r) => S[L.ty[r.i]] + (isOB(r.i) ? ' · OB' : ''),
        h: (r) => `<td>${esc(S[L.ty[r.i]])}${isOB(r.i) ? ' ' + OBTAG : ''}</td>`,
      },
      { k: 'ce2', l: 'Cost element', w: 90, v: (r) => S[L.ce[r.i]], h: (r) => `<td>${esc(S[L.ce[r.i]])}</td>` },
      { k: 'cen', l: 'Cost element name', w: 170, v: (r) => S[L.cen[r.i]], h: (r) => `<td>${esc(S[L.cen[r.i]])}</td>` }
    );
    {
      const mv = ['wbs', 'hdr'].map(
        (k) =>
          cols.splice(
            cols.findIndex((c) => c.k === k),
            1
          )[0]
      );
      cols.splice(cols.findIndex((c) => c.k === 'name') + 1, 0, ...mv);
    } // WBS and document header text right after the name
    // the lines of one item (a drill-down): its bucket, code and description are the same on every line and stand in the "Lines of …" chip –
    // without them the codes (PKG · MNL · Cost element) are on the screen, so you code without scrolling sideways
    if (XL && ST.xpLF && ST.xpLF.ii !== undefined && ST.xpLF.ii !== null)
      for (const k of ['bk', 'item', 'idesc']) {
        const j = cols.findIndex((c) => c.k === k);
        if (j >= 0) cols.splice(j, 1);
      }
    // Coding › All buckets › SAP lines: a head row per bucket (click it to fold or open), the lines in bucket order, then by posting date
    const byB = bi < 0 && !XL;
    if (byB) idx.sort((x, y) => L.b[x] - L.b[y] || L.d[x] - L.d[y]);
    if (byB) {
      // the head row names the bucket: its column narrows to the colour dot (and the OB tag)
      const c = cols.find((x) => x.k === 'bk');
      if (c)
        Object.assign(c, {
          l: '',
          w: 34,
          fixW: 1,
          noI: 1,
          h: (r) =>
            `<td title="${esc(BK[L.b[r.i]].id)}">${isOB(r.i) ? OBTAG + ' ' : ''}<i class="bkdot" style="background:${bkColor(L.b[r.i])}"></i></td>`,
        });
    }
    return {
      cols,
      rows: idx.map((i) => ({ i, it: it(i), g: byB ? BK[L.b[i]].id : '' })),
      lines: true,
      sel: true,
      status: true,
      groups: byB,
      ...(byB
        ? {
            gLabel: (g, rs) =>
              `<b>${esc(g)}</b> <span class="gm">${rs.length.toLocaleString('en-US')} line${rs.length === 1 ? '' : 's'} · ${fmt(rs.reduce((x, r) => x + (R.inc[r.i] ? R.amt[r.i] : 0), 0))}</span>`,
            gCells: (g, rs) => ({ amt: fmt2(rs.reduce((x, r) => x + (R.inc[r.i] ? R.amt[r.i] : 0), 0)) }),
            gSpanK: 'auto',
          }
        : {}),
      extraTools: '',
      rpt: XL
        ? {
            title: xpTitle(),
            lead: LF
              ? `<span class="xlf">Lines of <b dir="auto">${LF.ii !== undefined && LF.ii !== null ? `<a class="lk open2" data-bi="${LF.b}" data-ii="${LF.ii}" title="Open the item">${esc(LF.label)}</a>` : esc(LF.label)}</b> <a data-xlf="1" title="Show every CJI3 line again">✕</a></span>`
              : '',
            hint: LF
              ? 'the CJI3 lines behind the row you clicked – the same amount'
              : 'every CJI3 line of every bucket with its codes, at its CJI3 amount (pure cost – adjustments are on Data adjustment › Adjustment lines; client deductions are booked with revenue) · click an item in Expenses to see only its lines',
          }
        : null,
      rowCls: (r) => (isOB(r.i) ? 'obr' : ''),
      foot: (rs) => ({
        amt: fmt2(rs.reduce((s0, r) => s0 + (XL ? L.amt[r.i] : R.inc[r.i] ? R.amt[r.i] : 0), 0)),
        ...(anyQ ? { qty: fq(rs.reduce((s0, r) => s0 + (R.inc[r.i] ? L.qty[r.i] : 0), 0)) } : {}),
      }),
    };
  }
  if (ST.tab === 'gl' || ST.tab === 'wbs') {
    // month columns (Opening · months folding into quarters / years · Pending) + To date, amounts only
    const slots = slotsOf(),
      tdIdx = PER.slice(0, NP - 1).map((x, k) => k),
      cols = [],
      nL = ST.tab === 'gl' ? (ST.glMode === 'bucket' ? 4 : 4) : 3;
    const sumIdx = (p, idx) => {
      let a = 0;
      for (const k of idx) a += p[k];
      return a;
    };
    const slotCols = (getP) => {
      slots.forEach((sl, si) =>
        cols.push(
          numC('s' + si, sl.label, 98, (r) => sumIdx(getP(r), sl.idx), {
            th: sl.idx.includes(rep) ? 'cut' : sl.kind === 'pend' ? 'pend' : '',
            cls: () =>
              sl.idx.includes(rep)
                ? 'cutc'
                : sl.kind !== 'open' && sl.kind !== 'pend' && rep > 0 && Math.min(...sl.idx) > rep
                  ? 'after'
                  : '',
          })
        )
      );
      cols.push(
        numC('td', 'To date', 112, (r) => sumIdx(getP(r), tdIdx), {
          h: (r) => `<td class="num"><b>${fmt(sumIdx(getP(r), tdIdx))}</b></td>`,
        })
      );
    };
    const bandsOf = (lead) => {
      const yr = [{ l: '', span: lead, cls: 'blank' }],
        qr = [{ l: '', span: lead, cls: 'blank' }];
      slots.forEach((sl, si) => {
        if (sl.kind === 'open' || sl.kind === 'pend') {
          yr.push({ l: '', span: 1, cls: 'blank' });
          qr.push({ l: '', span: 1, cls: 'blank' });
          return;
        }
        if (si === 0 || slots[si - 1].y !== sl.y || slots[si - 1].kind === 'open')
          yr.push({
            l: `${PF.has('Y' + sl.y) ? '+' : '−'} ${sl.y}`,
            span: slots.filter((x) => x.y === sl.y && x.kind !== 'open' && x.kind !== 'pend').length,
            cls: 'tog y',
            tog: 'Y' + sl.y,
          });
        if (sl.kind === 'y') qr.push({ l: 'year total', span: 1, cls: 'q' });
        else if (si === 0 || slots[si - 1].q !== sl.q || slots[si - 1].y !== sl.y)
          qr.push({
            l: `${PF.has('Q' + sl.y + '-' + sl.q) ? '+' : '−'} Q${sl.q}-${String(sl.y).slice(2)}`,
            span: slots.filter((x) => x.y === sl.y && x.q === sl.q && (x.kind === 'm' || x.kind === 'q')).length,
            cls: 'tog q',
            tog: 'Q' + sl.y + '-' + sl.q,
          });
      });
      yr.push({ l: '', span: 1, cls: 'blank' });
      qr.push({ l: '', span: 1, cls: 'blank' });
      return [yr, qr];
    };
    const pv = ` <span class="seg">${['Months', 'Quarters', 'Years'].map((v) => `<button data-pv="${v}">${v}</button>`).join('')}</span>`,
      xb = ST.xbk;
    const agg = (keyFn) => {
      const m = new Map();
      for (let i = 0; i < N; i++) {
        if (!R.inc[i] || (xb >= 0 && L.b[i] !== xb) || (XB.size && !XB.has(L.b[i])) || xb === -2) continue;
        const k = keyFn(i);
        let x = m.get(k);
        if (!x) m.set(k, (x = { p: new Float64Array(NP), n: 0, bk: new Map(), name: '' }));
        x.p[R.per[i]] += R.amt[i];
        x.n++;
        x.bk.set(L.b[i], (x.bk.get(L.b[i]) || 0) + R.amt[i]);
        x.name = x.name || S[L.cen[i]] || (S[L.ce[i]] ? '' : 'adjustment rows (subcontractor invoices report vs CJI3)');
      }
      return m;
    };
    const revAgg = (keyFn) => {
      const m = new Map();
      if (xb >= 0 || XB.size) return m;
      for (const e of REV) {
        const [d, mo, a] = e,
          p = mo === 0 ? 0 : mo < 0 || !d || d > R.cutI ? NP - 1 : mo,
          k = keyFn(e);
        let x = m.get(k);
        if (!x) m.set(k, (x = { p: new Float64Array(NP), n: 0, bk: new Map([[-1, 0]]), name: S[e[5]], rev: 1 }));
        x.p[p] += a;
        x.n++;
        x.bk.set(-1, x.bk.get(-1) + a);
      }
      return m;
    };
    if (ST.tab === 'gl') {
      const m = agg((i) => (ST.glMode === 'bucket' ? L.b[i] + '|' : '') + (S[L.ce[i]] || '(no cost element)')),
        rv = revAgg((e) => (ST.glMode === 'bucket' ? 'R|' : '') + S[e[4]]);
      const rows = [...m]
        .map(([k, x]) => ({ k, ce: k.split('|').pop(), x, g: ST.glMode === 'bucket' ? BK[+k.split('|')[0]].id : '' }))
        .concat([...rv].map(([k, x]) => ({ k, ce: k.split('|').pop(), x, g: ST.glMode === 'bucket' ? 'Revenue' : '' })))
        .sort((a, b) => (a.g < b.g ? -1 : a.g > b.g ? 1 : 0) || (a.x.rev || 0) - (b.x.rev || 0) || (a.ce < b.ce ? -1 : 1));
      cols.push(
        {
          k: 'ce',
          l: 'Cost element',
          w: 104,
          fz: 1,
          v: (r) => r.ce,
          h: (r) => `<td><a class="lk" data-kind="ce" data-brk="${esc(r.ce)}">${esc(r.ce)}</a></td>`,
        },
        { k: 'name', l: 'Cost element name', w: 220, v: (r) => r.x.name, h: (r) => `<td title="${esc(r.x.name)}">${esc(r.x.name)}</td>` },
        {
          k: 'bk',
          l: 'Bucket(s)',
          w: 200,
          v: (r) => (r.x.rev ? ['Revenue'] : [...r.x.bk.keys()].map((b) => BK[b].id)),
          h: (r) =>
            `<td class="help" title="${esc(r.x.rev ? 'Revenue' : [...r.x.bk.keys()].map((b) => BK[b].id).join(', '))}">${esc(r.x.rev ? 'Revenue' : [...r.x.bk.keys()].map((b) => BK[b].short).join(', '))}</td>`,
        },
        numC('n', 'Lines', 70, (r) => r.x.n)
      );
      slotCols((r) => r.x.p);
      const ft = (rs) => {
        const o = {};
        slots.forEach((sl, si) => {
          o['s' + si] = fmt(rs.filter((r) => !r.x.rev).reduce((s0, r) => s0 + sumIdx(r.x.p, sl.idx), 0));
        });
        o.td = fmt(rs.filter((r) => !r.x.rev).reduce((s0, r) => s0 + sumIdx(r.x.p, tdIdx), 0));
        o.n = fmt(rs.reduce((s0, r) => s0 + r.x.n, 0));
        return o;
      };
      return {
        cols,
        rows,
        bands: bandsOf(4),
        groups: ST.glMode === 'bucket',
        gColor: (g) => (g === 'Revenue' ? '#DCEBDF' : grpCol(g)),
        gLabel: (g, rs) =>
          `<b>${esc(g)}</b><span class="gm">${rs.length} cost elements · to date ${fmt(rs.reduce((s0, r) => s0 + sumIdx(r.x.p, tdIdx), 0))}</span>`,
        foot: ft,
        extraTools:
          `<span class="seg"><button data-glw="gl" class="${ST.tab === 'gl' ? 'on' : ''}">GL</button><button data-glw="wbs" class="${ST.tab === 'wbs' ? 'on' : ''}">WBS</button></span> ` +
          `<span class="seg">${[
            ['ce', 'By cost element'],
            ['bucket', 'By bucket'],
          ]
            .map(([k, l]) => `<button data-gm="${k}" class="${ST.glMode === k ? 'on' : ''}">${l}</button>`)
            .join('')}</span>` +
          pv +
          ' <span class="help">TOTAL = cost (revenue rows are listed but not added)</span>',
      };
    }
    // ---- WBS tree: every WBS level of the codes (I-SUTH › .01 › -01 › -1 › -06 › -GRS); a node's amounts include everything below it
    const own = agg((i) => S[L.wbs[i]] || '(no WBS)'),
      nodes = new Map(),
      S0 = vs();
    const anc = (code) => {
      const i = code.indexOf('.');
      if (i < 0) return [code];
      const out = [code.slice(0, i)],
        re = /[.\-]/g;
      re.lastIndex = i + 1;
      let mm;
      while ((mm = re.exec(code))) out.push(code.slice(0, mm.index));
      out.push(code);
      return [...new Set(out)];
    };
    const node = (code, depth) =>
      nodes.get(code) ||
      nodes.set(code, { code, depth, p: new Float64Array(NP), n: 0, kids: new Set(), own: null, bk: new Map() }).get(code);
    for (const [code, x] of own) {
      const a = anc(code);
      a.forEach((c, d) => {
        const nd = node(c, d + 1);
        x.p.forEach((v, k) => {
          nd.p[k] += v;
        });
        nd.n += x.n;
        for (const [b, v] of x.bk) nd.bk.set(b, (nd.bk.get(b) || 0) + v);
        if (d) node(a[d - 1], d).kids.add(c);
      });
      node(code, a.length).own = x;
    }
    const all = [...nodes.values()];
    R.treeNodes = all;
    if (!S0.lv) {
      S0.fold = new Set(all.filter((n) => n.depth >= 3 && n.kids.size).map((n) => n.code));
      S0.lv = 1;
    }
    const q = S0.q.trim().toLowerCase(),
      nameOf = (c) => META.wbsNames[c] || '',
      hit = q ? new Set() : null;
    if (q) for (const n of all) if ((n.code + ' ' + nameOf(n.code)).toLowerCase().includes(q)) anc(n.code).forEach((c) => hit.add(c));
    const kidsOf = (n) => [...n.kids].sort().map((c) => nodes.get(c)),
      roots = all.filter((n) => n.depth === 1).sort((a, b) => (a.code < b.code ? -1 : 1)),
      rows = [];
    const walk = (n) => {
      if (hit && !hit.has(n.code)) return;
      rows.push({ n });
      if (!hit && S0.fold.has(n.code)) return;
      kidsOf(n).forEach(walk);
    };
    roots.forEach(walk);
    cols.push(
      {
        k: 'code',
        l: 'WBS element',
        w: 300,
        fz: 1,
        v: (r) => r.n.code,
        h: (r) =>
          `<td title="${esc(r.n.code)}" style="padding-left:${6 + (r.n.depth - 1) * 16}px">${r.n.kids.size ? `<span class="tgl" data-node="${esc(r.n.code)}">${S0.fold.has(r.n.code) && !hit ? '+' : '−'}</span>` : '<span class="tgl0"></span>'}<a class="lk" data-kind="wbs" data-brk="${esc(r.n.code)}" style="${r.n.depth <= 2 ? 'font-weight:700' : ''}">${esc(r.n.code)}</a></td>`,
      },
      {
        k: 'name',
        l: 'Name',
        w: 260,
        v: (r) => nameOf(r.n.code),
        h: (r) =>
          `<td dir="auto" title="${esc(nameOf(r.n.code))}" style="${r.n.depth <= 2 ? 'font-weight:600' : ''}">${esc(nameOf(r.n.code))}</td>`,
      },
      numC('n', 'Lines', 70, (r) => r.n.n)
    );
    slotCols((r) => r.n.p);
    const lv = ` <span class="seg">${[1, 2, 3, 4, 5, 6, 7].map((k) => `<button data-lvl="${k}">L${k}</button>`).join('')}<button data-lvl="99">All</button></span>`;
    return {
      cols,
      rows,
      bands: bandsOf(3),
      noFilter: true,
      search: true,
      tree: true,
      rowCls: (r) => 'lv' + Math.min(r.n.depth, 4),
      extraTools:
        `<span class="seg"><button data-glw="gl" class="${ST.tab === 'gl' ? 'on' : ''}">GL</button><button data-glw="wbs" class="${ST.tab === 'wbs' ? 'on' : ''}">WBS</button></span> ` +
        '<span class="help">Levels</span>' +
        lv +
        pv,
      foot: () => {
        const o = {};
        const rs = roots;
        slots.forEach((sl, si) => {
          o['s' + si] = fmt(rs.reduce((s0, n) => s0 + sumIdx(n.p, sl.idx), 0));
        });
        o.td = fmt(rs.reduce((s0, n) => s0 + sumIdx(n.p, tdIdx), 0));
        o.n = fmt(rs.reduce((s0, n) => s0 + n.n, 0));
        return o;
      },
    };
  }
  if (ST.tab === 'exp') {
    const pkgs = [...new Set([...R.exp.values()].map((e) => e.pkg))].sort((a, b2) => (a === '') - (b2 === '') || a.localeCompare(b2)),
      pIx = new Map(pkgs.map((p, k) => [p, k]));
    const rows = [...R.exp.values()]
      .filter((e) => e.p.some((v) => Math.abs(v) > 0.005))
      .map((e) => ({ e, it: BK[e.b].items[e.ii], g: e.pkg || '(no PKG yet)', g2: BK[e.b].id }))
      .sort((x, y) => pIx.get(x.e.pkg) - pIx.get(y.e.pkg) || x.e.b - y.e.b || x.e.ii - y.e.ii);
    const cols = [
      {
        k: 'b',
        l: 'Bucket',
        w: 150,
        fz: 1,
        v: (r) => r.g2,
        h: (r) =>
          `<td title="${esc(r.g2)}"><span class="bkc"><i style="background:${bkColor(r.e.b)}"></i>${esc(BK[r.e.b].short)}</span></td>`,
      },
      {
        k: 'code',
        l: 'Item',
        w: 120,
        fz: 1,
        v: (r) => itemCode(r.it),
        h: (r) => `<td title="${esc(itemCode(r.it))}">${esc(itemCode(r.it))}</td>`,
      },
      {
        k: 'desc',
        l: 'Description',
        w: 260,
        v: (r) => itemDesc(r.it),
        h: (r) =>
          `<td dir="auto" title="${esc(itemDesc(r.it))}">${esc(itemDesc(r.it))}${r.e.hand ? ' <span class="st Partly">hand-coded</span>' : ''}</td>`,
      },
      { k: 'mnl', l: 'MNL', w: 64, code: 1, v: (r) => r.e.mnl || '(blank)', h: (r) => `<td><b>${esc(r.e.mnl)}</b></td>` },
      { k: 'ce', l: 'Cost element', w: 100, code: 1, v: (r) => r.e.ce || '(blank)', h: (r) => `<td><b>${esc(r.e.ce)}</b></td>` },
    ];
    PER.forEach((pl, p) =>
      cols.push(
        numC('p' + p, pl, 96, (r) => r.e.p[p], {
          th: p === rep ? 'cut' : p === NP - 1 ? 'pend' : '',
          cls: () => (p === rep ? 'cutc' : p > 0 && p < NP - 1 && rep > 0 && p > rep ? 'after' : ''),
        })
      )
    );
    cols.push(
      numC('td', 'To date', 112, (r) => r.e.p.slice(0, NP - 1).reduce((s, v) => s + v, 0), {
        h: (r) => `<td class="num"><b>${fmt(r.e.p.slice(0, NP - 1).reduce((s, v) => s + v, 0))}</b></td>`,
      })
    );
    return {
      cols,
      rows,
      groups: true,
      sub2: true,
      pkgColor: (g) => (g === '(no PKG yet)' ? '#F6EBC8' : SOFT[pIx.get(g) % SOFT.length]),
      gLabel: (g, rs) =>
        `<b>${esc(g)}</b><span class="gm">${new Set(rs.map((r) => r.g2)).size} buckets · ${rs.length} items · to date ${fmt(rs.reduce((s, r) => s + r.e.p.slice(0, NP - 1).reduce((a, v) => a + v, 0), 0))}</span>`,
      foot: (rs) => {
        const o = {};
        PER.forEach((pl, p) => {
          o['p' + p] = fmt(rs.reduce((s, r) => s + r.e.p[p], 0));
        });
        o.td = fmt(rs.reduce((s, r) => s + r.e.p.slice(0, NP - 1).reduce((a, v) => a + v, 0), 0));
        return o;
      },
    };
  }
  if (ST.tab === 'sub') return subDef();
  if (ST.tab === 'uns') return unsDef();
  if (ST.tab === 'dep') return depDef();
  if (ST.tab === 'cdx') return cdDef();
  if (ST.tab === 'own') return ownDef();
  if (ST.tab === 'adjl') return adjDef();
}
// ---- Subcontractor views
function subDef() {
  const sb = BK[SUBI],
    tools = subSeg(ST.sub);
  // PO × service from the lines (counted, to the cut date)
  const map = new Map();
  for (let i = 0; i < N; i++) {
    if (L.b[i] !== SUBI || !R.inc[i]) continue;
    const po = S[L.po[i]],
      k = po + '|' + L.it[i];
    let x = map.get(k);
    if (!x) map.set(k, (x = { po, ii: L.it[i], td: 0, tm: 0, pe: 0, qty: 0, op: 0, certs: new Set(), d0: 0, d1: 0 }));
    const p = R.per[i];
    if (p === NP - 1) x.pe += R.amt[i];
    else {
      x.td += R.amt[i];
      x.qty += L.qty[i];
      if (p === 0) x.op += R.amt[i];
    }
    if (p === R.rep) x.tm += R.amt[i];
    if (S[L.cert[i]]) x.certs.add(S[L.cert[i]]);
  }
  const poTot = new Map();
  for (const x of map.values()) {
    const t = poTot.get(x.po) || { td: 0, tm: 0, pe: 0, op: 0, n: 0 };
    t.td += x.td;
    t.tm += x.tm;
    t.pe += x.pe;
    t.op += x.op;
    t.n++;
    poTot.set(x.po, t);
  }
  if (ST.sub === 'po') {
    const rows = [...map.values()]
      .map((x) => ({ x, it: sb.items[x.ii], g: x.po }))
      .sort((a, b) => poTot.get(b.x.po).td - poTot.get(a.x.po).td || b.x.td - a.x.td);
    const cols = [
      { k: 'po', l: 'PO', w: 96, fz: 1, v: (r) => r.x.po, h: (r) => `<td class="help">${esc(r.x.po)}</td>` },
      {
        k: 'sup',
        l: 'Subcontractor',
        w: 160,
        v: (r) => subOf('supn', r.x.po),
        h: (r) => `<td dir="auto" class="help">${esc(subOf('supn', r.x.po))}</td>`,
      },
      {
        k: 'svc',
        l: 'Service',
        w: 96,
        v: (r) => r.it.vals[1],
        h: (r) => `<td><a class="lk open" title="Open its CJI3 lines">${esc(r.it.vals[1])}</a></td>`,
      },
      {
        k: 'desc',
        l: 'Description',
        w: 260,
        v: (r) => r.it.vals[2],
        h: (r) => `<td dir="auto" title="${esc(r.it.vals[2])}">${esc(r.it.vals[2])}</td>`,
      },
      ...['pkg', 'mnl', 'ce'].map((f) => ({
        k: f,
        l: FN[f],
        w: f === 'ce' ? 100 : f === 'div' ? 88 : f === 'mnl' ? 66 : 80,
        code: 1,
        v: (r) => r.it[f] || '(blank)',
        h: (r) => codeInput(r.it, f),
      })),
      { k: 'st', l: 'Status', w: 104, v: (r) => statusOf(r.it), h: (r) => stCell(r.it) },
      numC('qty', 'Qty (PO)', 92, (r) => r.x.qty, { f: fq }),
      numC('td', 'To date (PO)', 112, (r) => r.x.td, { h: (r) => `<td class="num"><b>${fmt(r.x.td)}</b></td>` }),
      numC('tm', 'This month (PO)', 112, (r) => r.x.tm),
    ];
    return {
      cols,
      rows,
      sel: true,
      groups: true,
      poGroup: true,
      extraTools: tools,
      gLabel: (g) =>
        `<b>${esc(g)}</b> &nbsp;<span dir="auto" style="unicode-bidi:isolate">${esc(subOf('title', g))}</span><span class="gm" dir="auto" style="unicode-bidi:isolate">${esc(subOf('supn', g))}</span>`,
      gCells: (g, rs) => ({
        td: fmt(rs.reduce((s, r) => s + r.x.td, 0)),
        tm: fmt(rs.reduce((s, r) => s + r.x.tm, 0)),
        st: (() => {
          const t = rs.reduce((s, r) => s + r.x.td, 0),
            c = rs.filter((r) => statusOf(r.it) === 'Coded').reduce((s, r) => s + r.x.td, 0);
          return `<span class="gb" style="margin:0"><i style="width:${t ? ((100 * c) / t).toFixed(0) : 0}%"></i></span> ${t ? ((100 * c) / t).toFixed(0) : 0}%`;
        })(),
      }),
      gColor: (g) => grpCol(subOf('type', g)),
    };
  }
  if (ST.sub === 'reg') {
    // ZSCD04 deductions per PO up to the cut (information – the cost does not change)
    const DD = SUB.ded,
      cutYm = String(ST.cut).slice(0, 7),
      dedOf = (po) => {
        const d = [0, 0, 0, 0, 0];
        for (const [ym, v] of Object.entries((DD && DD[po]) || {})) if (!ym || ym <= cutYm) v.forEach((x, i) => (d[i] += x));
        return d;
      };
    const pos = new Set([...poTot.keys(), ...Object.keys(SUB.unpostedByPo), ...Object.keys(DD || {})]);
    const rows = [...pos]
      .map((po) => ({ po, t: poTot.get(po) || { td: 0, tm: 0, pe: 0, op: 0, n: 0 }, c: SUB.po[po] || {}, d: dedOf(po) }))
      .filter((r) => !DD || poTot.has(r.po) || SUB.unpostedByPo[r.po] || r.d.some((x) => Math.abs(x) >= 0.005))
      .sort((a, b) => b.t.td - a.t.td);
    const cols = [
      { k: 'po', l: 'PO', w: 100, fz: 1, v: (r) => r.po, h: (r) => `<td><a class="lk gopo" data-po="${esc(r.po)}">${esc(r.po)}</a></td>` },
      {
        k: 'title',
        l: 'PO title',
        w: 260,
        v: (r) => subOf('title', r.po),
        h: (r) => `<td dir="auto" title="${esc(subOf('title', r.po))}">${esc(subOf('title', r.po))}</td>`,
      },
      {
        k: 'sup',
        l: 'Subcontractor',
        w: DD ? 170 : 200,
        v: (r) => subOf('supn', r.po),
        h: (r) => `<td dir="auto">${esc(subOf('supn', r.po))}</td>`,
      },
      {
        k: 'tow',
        l: 'Type of works',
        w: 170,
        v: (r) => subOf('type', r.po),
        h: (r) =>
          `<td dir="auto"><span class="u" style="background:${grpCol(subOf('type', r.po))}">${esc(subOf('type', r.po))}</span></td>`,
      },
      {
        k: 'con',
        l: 'Contract',
        w: 110,
        v: (r) => (r.c.contract === 'A2' ? 'Incl. VAT (A2)' : r.c.contract === 'A1' ? 'Excl. VAT (A1)' : r.c.contract || ''),
        h: (r) =>
          `<td>${r.c.contract === 'A2' ? 'Incl. VAT (A2)' : r.c.contract === 'A1' ? 'Excl. VAT (A1)' : esc(r.c.contract || '')}</td>`,
      },
      numC('n', 'Invoices', 90, (r) => r.c.n || 0),
      {
        k: 'first',
        l: 'First invoice',
        w: 90,
        v: (r) => r.c.first || '',
        h: (r) => `<td>${esc(dLong(r.c.first) || r.c.first || '')}</td>`,
      },
      { k: 'last', l: 'Last invoice', w: 90, v: (r) => r.c.last || '', h: (r) => `<td>${esc(dLong(r.c.last) || r.c.last || '')}</td>` },
      numC('op', 'Opening', 104, (r) => r.t.op),
      numC('pv', 'Previous', 110, (r) => r.t.td - r.t.tm),
      numC('tm', 'This month', 108, (r) => r.t.tm, { cls: () => 'cutc' }),
      numC('td', 'To date', 112, (r) => r.t.td, { h: (r) => `<td class="num"><b>${fmt(r.t.td)}</b></td>` }),
      numC('pe', 'Pending', 96, (r) => r.t.pe),
      numC('un', 'Approved, not in CJI3', 120, (r) => SUB.unpostedByPo[r.po] || 0),
      ...(DD
        ? [
            ...DED_COLS.filter(([, , i]) => i < 4 || SUB.dedTot.oth).map(([k, l, i]) =>
              numC(k, l, { dvat: 72, dret: 90, dadd: 96 }[k] || 116, (r) => r.d[i], {
                cls: () => 'ded',
                tip: { dwht: 'Withholding tax (ZSCD04)', doth: 'Down / advance payment, backcharges, insurances, hold amount …' }[k],
                noI: 1,
              })
            ),
            numC('dtot', 'Deductions', 108, (r) => r.d.reduce((s, x) => s + x, 0), {
              cls: () => 'ded',
              tip: 'Total deductions: retention + withholding tax + VAT + additional',
              noI: 1,
              h: (r) => `<td class="num ded"><b>${fmt(r.d.reduce((s, x) => s + x, 0))}</b></td>`,
            }),
            numC('net', 'Net', 100, (r) => r.t.td - r.d[0] - r.d[1] - r.d[2], {
              tip: 'Net, without the additional deductions: To date − retention − withholding tax − VAT · the additional deductions are already in To date (CJI3 credits)',
            }),
          ]
        : []),
    ];
    return {
      cols,
      rows,
      rpt: {
        title: '<b class="xpt">PO register</b>',
        hint: DD
          ? 'every PO and its status · deductions from ZSCD04 up to the cut – they do not change cost (the additional deductions are already in CJI3) · Net = To date − retention − withholding tax − VAT'
          : 'every PO and its status',
        tools,
        lead: DD
          ? '<span class="dednote" title="Retention, withholding tax and VAT are not project cost; the additional deductions are already in CJI3 as credits">Deductions (ZSCD04) to ' +
            esc(dLong(String(ST.cut))) +
            ' · not in cost</span>'
          : '',
      },
      foot: (rs) => ({
        ...(DD
          ? Object.fromEntries([
              ...DED_COLS.map(([k, , i]) => [k, fmt(rs.reduce((s, r) => s + r.d[i], 0))]),
              ['dtot', fmt(rs.reduce((s, r) => s + r.d.reduce((a, x) => a + x, 0), 0))],
              ['net', fmt(rs.reduce((s, r) => s + r.t.td - r.d[0] - r.d[1] - r.d[2], 0))],
            ])
          : {}),
        op: fmt(rs.reduce((s, r) => s + r.t.op, 0)),
        pv: fmt(rs.reduce((s, r) => s + r.t.td - r.t.tm, 0)),
        tm: fmt(rs.reduce((s, r) => s + r.t.tm, 0)),
        td: fmt(rs.reduce((s, r) => s + r.t.td, 0)),
        pe: fmt(rs.reduce((s, r) => s + r.t.pe, 0)),
        un: fmt(rs.reduce((s, r) => s + (SUB.unpostedByPo[r.po] || 0), 0)),
      }),
    };
  }
  // Bridge
  const bySrc = new Map();
  for (let i = 0; i < N; i++)
    if (L.b[i] === SUBI) {
      const k = SRC[i];
      const x = bySrc.get(k) || { n: 0, a: 0 };
      x.n++;
      x.a += R.amt[i];
      bySrc.set(k, x);
    }
  const order = [
    ['Certificate', 'Invoice lines posted in CJI3'],
    ['Opening certificate', 'Opening invoices (flag X)'],
    ['Opening difference', '+ Opening difference to CJI3'],
    ['Document difference', '+ Documents that differ (1 EGP or more)'],
    ['Rounding', '+ Rounding (under 1 EGP per document)'],
    ['CJI3 only', '+ CJI3 lines no invoice explains'],
  ];
  const rows = order.map(([k, l]) => ({ l, n: (bySrc.get(k) || {}).n || 0, a: (bySrc.get(k) || {}).a || 0 }));
  const reg = rows.reduce((s, r) => s + r.a, 0),
    vatC = R.vatIn;
  rows.push(
    { l: '= Subcontractor bucket (register)', a: reg, n: rows.reduce((s, r) => s + r.n, 0), b: 1 },
    { l: '– VAT included in the amounts', a: vatC },
    { l: '= Register without VAT', a: reg - vatC, b: 1 },
    { l: 'Subcontractor bucket in CJI3 (the file)', a: SUB.cjiTotal },
    { l: 'Difference (must be 0)', a: r2(reg - vatC - SUB.cjiTotal), b: 1 },
    { l: 'Pending subcontractor invoices, approved – not yet in CJI3 (information)', a: SUB.unposted, n: SUB.unpostedN },
    { l: 'Pending subcontractor invoices, not approved (information)', a: SUB.notApproved, n: SUB.notApprovedN },
    { l: 'VAT on the invoices posted in CJI3', a: SUB.vatOnPosted },
    { l: 'VAT on the opening invoices', a: SUB.vatOnOpening },
    { l: 'WBS repeats removed', a: SUB.dupAmt, n: SUB.dupRows }
  );
  const cols = [
    { k: 'l', l: 'Step', w: 380, v: (r) => r.l, h: (r) => `<td style="${r.b ? 'font-weight:700' : ''}">${esc(r.l)}</td>` },
    numC('n', 'Lines', 90, (r) => r.n || 0),
    numC('a', 'EGP', 150, (r) => r.a, { f: fmt2 }),
  ];
  return { cols, rows, extraTools: tools, noFilter: true };
}
// ---- Not in CJI3 yet (v5.25): a pivot you tick at any level – orders: month › bucket › order › line;
// pending subcontractor invoices: month › type of works › subcontractor › invoice › service.
// The tick sits in its own column (away from the fold), a month row shows how late it is against the cut month.
const unsLab = (k) => (k === 'a' ? 'After the CJI3 data' : PER[+k]);
const unsTitle = (v) => (v === 'c' ? 'Pending subcontractor invoices (not yet in CJI3)' : 'Orders not settled');
// months between a month and the cut month (0 = the cut month; null = after the CJI3 data)
const unsLate = (k) => (k === 'a' ? null : R.rep - +k); // < 0: after the cut month
const unsLateL = (n) =>
  n === null ? 'after the data' : n < 0 ? 'after the cut month' : n === 0 ? 'cut month' : n === 1 ? '1 month late' : n + ' months late';
const unsLateC = (n) => (n === null || n <= 0 ? 'u0' : n <= 2 ? 'u1' : 'u3');
function unsSet(mode, pick, label, extra) {
  change(
    [{ t: ST.unsView === 'c' ? 'unsc' : 'uns', v: JSON.stringify({ mode, pick: [...(pick || [])].map(String) }) }, ...(extra || [])],
    label
  );
}
// the status of a pending invoice line, as the Status column says it
const unsSt = (s) => (s === 'Approved, not in CJI3' ? 'Approved' : s || '');
// a pastel → the same colour, deeper, for the dot of a type of works
const ucDeep = (hex) => {
  const h = String(hex || '#999999').replace('#', ''),
    [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255),
    mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  let H = 0;
  if (d) H = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return `hsl(${Math.round(H < 0 ? H + 360 : H)} ${d ? 55 : 0}% 50%)`;
};
// the tree of what is not in CJI3 yet, for the view open now (owner, 5.31): invoices month › type of works › invoice › service,
// orders month › bucket › order › line. An invoice with services in two types of works sits under each, with that type's services.
// The subcontractor, the PO and the status are columns you filter, not levels.
// Every node keeps the values of its lines in each filter column (a month: every type of works in it …), so a filter keeps a
// month or a subcontractor that holds what you picked.
function unsTree(V) {
  const it = (i) => BK[L.b[i]].items[L.it[i]],
    nodes = new Map(),
    roots = [];
  const node = (key, lv, par, x) => {
    let n = nodes.get(key);
    if (!n) {
      nodes.set(key, (n = { key, lv, kids: [], idx: [], tot: 0, cat: {}, ...x }));
      (par ? par.kids : roots).push(n);
    }
    return n;
  };
  const tag = (ns, c) => ns.forEach((n) => Object.entries(c).forEach(([k, v]) => (n.cat[k] = n.cat[k] || new Set()).add(v)));
  for (let i = 0; i < N; i++) {
    if (!UNS[i] || (L.b[i] === SUBI) !== (V === 'c')) continue;
    const k = L.m[i] > 0 ? String(L.m[i]) : 'a',
      P = R.unsPath(V, i, k),
      x = it(i);
    const n0 = node(P[0], 0, null, { k, mk: k, label: unsLab(k), late: unsLate(k) });
    let ns;
    if (V === 'o') {
      const nB = node(P[1], 1, n0, { label: BK[L.b[i]].id, b: L.b[i], mk: k }),
        n1 = node(P[2], 2, nB, { label: P[2].split('|')[2], desc: S[L.hdr[i]] || itemDesc(x), b: L.b[i], mk: k, tk: P[1] });
      // the ZINTC1 detail of the line (owner, 5.29): the charge (its cost element), the equipment unit or the partner, the place
      const nm = String(S[L.name[i]] || '').split(' · '),
        chg = nm[0] || S[L.cen[i]] || '',
        place = S[L.off[i]] || '';
      let eq = String(S[L.desc[i]] || '').split(' · ')[0];
      if (eq === chg || eq === place) eq = '';
      if (!eq && !nm[1]) eq = (String(S[L.hdr[i]] || '').match(/\b[A-Z]{1,6}\d[A-Z0-9-]{2,}\b/) || [''])[0]; // a fuel order names its unit
      const who = [eq.replace(/^(\S+) \1(?= |$)/, '$1'), nm[1]].filter(Boolean).join(' · ');
      const n2 = node(P[3], 3, n1, {
        leaf: 1,
        mk: k,
        b: L.b[i],
        label: L.d[i] ? String(L.d[i]).replace(/(\d{4})(\d\d)(\d\d)/, '$3.$2.$1') : unsLab(k),
        desc: [chg, who, place].filter(Boolean).join(' · ') || S[L.desc[i]],
        chg,
        who,
        place,
        qty: L.qty[i],
        unit: L.qty[i] ? itemUnit(x) || '' : '',
      });
      ns = [n0, nB, n1, n2];
      tag(ns, { m: n0.label, g: BK[L.b[i]].id, o: n1.label });
    } else {
      const g = P[1].split('|')[1],
        o = P[2].split('|')[2],
        c = P[3].split('|')[3];
      // the type of works of the month, then the invoice (its services of that type) – the keys the cost reads (R.unsPath)
      const n1 = node(P[1], 1, n0, { label: g, g, mk: k });
      const n2 = node(P[3], 2, n1, {
        label: 'Invoice ' + (c === '(no certificate)' ? '(no number)' : c),
        po: S[L.po[i]],
        src: new Set(),
        g,
        sup: o,
        ik: k + '|' + o + '|' + c, // the invoice, whatever type of works
        mk: k,
        tk: P[1],
      });
      n2.src.add(SRC[i]);
      const n3 = node(P[4], 3, n2, { leaf: 1, label: itemCode(x), desc: itemDesc(x), qty: 0, unit: itemUnit(x) || '', g, mk: k });
      n3.qty += L.qty[i];
      ns = [n0, n1, n2, n3];
      tag(ns, { m: n0.label, g, s: o, inv: n2.label, po: S[L.po[i]] || '', st: unsSt(SRC[i]) });
    }
    ns.forEach((n) => {
      n.idx.push(i);
      n.tot += R.amt[i];
    });
  }
  const ord = (a, b) => Math.abs(b.tot) - Math.abs(a.tot);
  roots.sort((a, b) => (a.k === 'a' ? 1 : b.k === 'a' ? -1 : +a.k - +b.k));
  const fin = (n) => {
    n.kids.sort(n.lv === 2 && V === 'o' ? (a, b) => L.d[a.idx[0]] - L.d[b.idx[0]] || ord(a, b) : ord);
    n.kids.forEach(fin);
    n.on = n.idx.reduce((s, i) => s + (R.inc[i] ? R.amt[i] : 0), 0);
    const y = n.idx.filter((i) => R.inc[i]).length;
    n.st = y === 0 ? 'n' : y === n.idx.length ? 'y' : 'p';
    // one invoice (order) under two types of works is still one: count distinct numbers, not the rows under each group
    n.docs = n.lv === 2 ? new Set([n.ik || n.key]) : new Set(n.kids.flatMap((c) => [...(c.docs || [])]));
    n.nOrd = V === 'o' ? n.docs.size : 0;
    n.nCert = V === 'c' ? n.docs.size : 0;
    n.sq = [n.label, n.desc || '', n.po || '', n.lv ? [...(n.cat.g || [])].join(' ') : ''].join(' ').toLowerCase();
  };
  roots.forEach(fin);
  return { nodes, roots };
}
// tick one node: all its lines in, or (when all are in) all out; the picks are then written as few keys as possible
function unsTick(key) {
  const V = ST.unsView,
    T = R.unsT,
    n = T && T.nodes.get(key);
  if (!n) return;
  const vis = R.unsVis && R.unsVis.get(key), // a filter is on: only the lines that pass it
    turnOn = vis ? vis.some((i) => !R.inc[i]) : n.st !== 'y',
    mine = new Set(vis || n.idx),
    inD = (i) => (mine.has(i) ? turnOn : !!R.inc[i]),
    pick = [];
  const walk = (x) => {
    const y = x.idx.filter(inD).length;
    if (y === 0) return;
    if (y === x.idx.length || x.leaf) return pick.push(x.key);
    x.kids.forEach(walk);
  };
  T.roots.forEach(walk);
  // a line you had set to "never count" comes back when you tick it
  const back = turnOn
    ? n.idx.filter((i) => (OVR[L.id[i]] || {}).inc === 'No' || BK[L.b[i]].items[L.it[i]].inc === 'No').map((i) => lineCh(i, 'inc', 'Yes'))
    : [];
  const what =
    n.lv === 0
      ? n.label
      : n.leaf && V === 'o'
        ? ([n.chg, n.who].filter(Boolean).join(' · ') || n.label) + ' (order ' + R.unsPath(V, n.idx[0], '')[2].split('|')[2] + ')'
        : n.label + ' · ' + unsLab(n.mk);
  unsSet(
    pick.length ? 'pick' : 'none',
    pick,
    (turnOn ? 'Added ' : 'Left out ') + what + (vis ? ' – only the ' + plural(vis.length, 'line') + ' shown' : ''),
    back
  );
}
// for the checks (test/run.js): a tick on a folded row; a column filter (null clears it)
globalThis.__UNS = {
  tick: (k) => unsTick(k),
  filter: (k, v) => {
    const f = vs().f;
    if (v == null) delete f[k];
    else f[k] = { set: new Set(v) };
    render();
  },
};
// the header month switch (Data adjustment grids elsewhere still call it)
const unsToggle = (k) => unsTick(String(k));
function unsDef() {
  if (!R.unsMk[ST.unsView].size) ST.unsView = ST.unsView === 'o' ? 'c' : 'o';
  const V = ST.unsView,
    C = V === 'c',
    T = (R.unsT = unsTree(V)),
    S0 = vs(),
    q = S0.q.trim().toLowerCase();
  // a flat list like Coding (owner, 5.29): one row per service of an invoice (orders: per order line), every column filled and
  // filtered with ▾; the invoice (order) is the group row above its lines, the type of works (bucket) above it (5.31), the month
  // the dark row on top
  const rows = [];
  T.roots.forEach((m) =>
    m.kids.forEach((t) =>
      t.kids.forEach((a) =>
        C
          ? a.kids.forEach((n) => {
              const st = unsSt(SRC[n.idx[0]]);
              rows.push({
                n,
                m,
                t,
                inv: a,
                st,
                g: a.key,
                sq: [m.label, a.label, a.sup, n.g, a.po, n.label, n.desc, st].join(' ').toLowerCase(),
              });
            })
          : a.kids.forEach((n) =>
              rows.push({ n, m, t, o: a, g: a.key, sq: [m.label, a.label, a.desc, BK[n.b].id, n.desc].join(' ').toLowerCase() })
            )
      )
    )
  );
  // the page opens as the owner's picture (5.421): every month open, each type of works / bucket in it folded under +
  const seen = S0.mSeen || (S0.mSeen = new Set());
  rows.forEach((r) => {
    const m = T.nodes.get(r.g).tk;
    if (!seen.has(m)) seen.add(m), S0.fold.add('M:' + m);
  });
  const ckL = {
    y: 'Added – click to leave it out',
    p: 'Partly added – click to add all of it',
    n: 'Left out – click to add it to the cost',
  };
  const fig = (n, k) => (n.vis ? n.vis[k] : n[k]), // with a filter or a search on, a month / an invoice counts only the lines you see
    lvName = C ? ['month', 'type of works', 'invoice', 'service'] : ['month', 'bucket', 'order', 'line'],
    tick = (n) => {
      const s = fig(n, 'st');
      return `<button class="utk ${s}" data-utk="${esc(n.key)}" role="checkbox" aria-checked="${s === 'y' ? 'true' : s === 'p' ? 'mixed' : 'false'}" aria-label="${esc(lvName[n.lv] + ' ' + n.label)}" title="${ckL[s]}"></button>`;
    },
    dot = (col) => `<i class="udot" style="background:${col}"></i>`,
    tow = (g) => `${dot(ucDeep(grpCol(g)))}<span dir="auto">${esc(g)}</span>`,
    bkt = (b) => `${dot(bkColor(b))}${esc(BK[b].id)}`,
    late = (m) => `<span class="ulate ${unsLateC(m.late)}">${unsLateL(m.late)}</span>`,
    sum = (rs, k) => rs.reduce((s, r) => s + r.n[k], 0),
    stL = { y: 'Yes', p: 'Part', n: 'No' };
  const cols = [
    {
      k: 'ck',
      l: 'Add',
      w: 64,
      fixW: 1,
      fz: 1,
      noI: 1,
      tip:
        'Tick to add to the cost – one line, ' +
        (C ? 'an invoice (its row) or a month (the dark row)' : 'an order (its row) or a month (the dark row)') +
        '. With a filter or a search on, a tick adds only the lines you see',
      v: (r) => stL[r.n.st],
      h: (r) => `<td class="uckc">${tick(r.n)}</td>`,
    },
    {
      k: 'm',
      l: 'Month',
      w: 78,
      fixW: 1,
      fz: 1,
      noI: 1,
      tip: 'The month of the ' + (C ? 'invoice' : 'order line') + ' – red: 3 months or more before the cut month',
      v: (r) => r.m.label,
      ord: (x) => (PER.indexOf(x) < 0 ? 1e6 : PER.indexOf(x)), // the months by date, not A → Z
      h: (r) => `<td class="help um ${unsLateC(r.m.late)}" title="${esc(unsLateL(r.m.late))}">${esc(r.m.label)}</td>`,
    },
    C
      ? { k: 'inv', l: 'Invoice', w: 96, fixW: 1, fz: 1, v: (r) => r.inv.label, h: (r) => `<td class="help">${esc(r.inv.label)}</td>` }
      : { k: 'o', l: 'Order', w: 90, fixW: 1, fz: 1, v: (r) => r.o.label, h: (r) => `<td class="help">${esc(r.o.label)}</td>` },
  ];
  if (C)
    cols.push(
      {
        k: 'st',
        l: 'Status',
        w: 104,
        fixW: 1,
        v: (r) => r.st,
        h: (r) => `<td class="ust ${r.st === 'Not approved' ? 'na' : 'ap'}">${esc(r.st)}</td>`,
      },
      {
        k: 's',
        l: 'Subcontractor',
        w: 130,
        fixW: 1,
        v: (r) => r.inv.sup,
        h: (r) => `<td class="help" dir="auto" title="${esc(r.inv.sup)}">${esc(r.inv.sup)}</td>`,
      },
      {
        k: 'g',
        l: 'Type of works',
        w: 140,
        fixW: 1,
        v: (r) => r.n.g,
        h: (r) => `<td class="help" title="${esc(r.n.g)}">${tow(r.n.g)}</td>`,
      },
      { k: 'po', l: 'PO', w: 94, fixW: 1, v: (r) => r.inv.po || '', h: (r) => `<td class="help">${esc(r.inv.po || '')}</td>` },
      { k: 'svc', l: 'Service', w: 84, fixW: 1, v: (r) => r.n.label, h: (r) => `<td><b>${esc(r.n.label)}</b></td>` },
      {
        k: 'desc',
        l: 'Description',
        w: 142,
        fixW: 1,
        v: (r) => r.n.desc || '',
        h: (r) => `<td dir="auto" title="${esc(r.n.desc || '')}">${esc(r.n.desc || '')}</td>`,
      }
    );
  else
    cols.push(
      {
        k: 'g',
        l: 'Bucket',
        w: 150,
        fixW: 1,
        v: (r) => BK[r.n.b].id,
        h: (r) => `<td class="help" title="${esc(BK[r.n.b].id)}">${bkt(r.n.b)}</td>`,
      },
      {
        k: 'otx',
        l: 'Order text',
        w: 120,
        fixW: 1,
        v: (r) => r.o.desc || '',
        h: (r) => `<td class="help" dir="auto" title="${esc(r.o.desc || '')}">${esc(r.o.desc || '')}</td>`,
      },
      {
        k: 'chg',
        l: 'Charge',
        w: 140,
        fixW: 1,
        tip: 'What was charged (the ZINTC1 cost element): diesel, a loader day, the rent of a flat …',
        v: (r) => r.n.chg || '',
        h: (r) => `<td dir="auto" title="${esc(r.n.chg || '')}"><b>${esc(r.n.chg || '')}</b></td>`,
      },
      {
        k: 'who',
        l: 'Equipment / partner',
        w: 196,
        fixW: 1,
        tip: 'The equipment unit or vehicle charged (ZINTC1 activity type), or the business partner (house rent)',
        v: (r) => r.n.who || '',
        h: (r) => `<td dir="auto" title="${esc(r.n.who || '')}">${esc(r.n.who || '')}</td>`,
      },
      {
        k: 'place',
        l: 'Place',
        w: 104,
        fixW: 1,
        tip: 'Where (the ZINTC1 functional location): the workshop, the fuel station …',
        v: (r) => r.n.place || '',
        h: (r) => `<td class="help" dir="auto" title="${esc(r.n.place || '')}">${esc(r.n.place || '')}</td>`,
      }
    );
  cols.push(
    numC('qty', 'Qty', 88, (r) => r.n.qty || 0, { noI: 1, fixW: 1, h: (r) => `<td class="num">${r.n.qty ? fq(r.n.qty) : ''}</td>` }),
    {
      k: 'unit',
      l: 'Unit',
      w: 64,
      fixW: 1,
      noI: 1,
      v: (r) => (r.n.qty ? r.n.unit || '' : ''),
      h: (r) => `<td>${r.n.qty ? esc(r.n.unit || '') : ''}</td>`,
    },
    numC('rate', 'Rate', 84, (r) => (r.n.qty ? r.n.tot / r.n.qty : 0), {
      fixW: 1,
      noI: 1,
      h: (r) => `<td class="num">${r.n.qty ? fmt2(r.n.tot / r.n.qty) : ''}</td>`,
    }),
    numC('tot', 'Amount', 110, (r) => r.n.tot, { noI: 1, h: (r) => `<td class="num"><b>${fmt(r.n.tot)}</b></td>` }),
    numC('in', 'Added', 80, (r) => r.n.on, {
      noI: 1,
      zero: 1, // Excel: 0 (shown –), not an empty cell
      fixW: 1,
      h: (r) => `<td class="num uadd">${r.n.on ? `<b>${fmt(r.n.on)}</b>` : '0'}</td>`,
    })
  );
  // with a filter or a search on: a month's / an invoice's figures and tick take only the lines that pass (a tick adds what you see)
  R.unsVis = null;
  T.nodes.forEach((n) => delete n.vis);
  if (Object.values(S0.f || {}).some((f) => f && (f.set || f.q)) || q) {
    R.unsVis = new Map();
    rows.forEach((r) => {
      if (!cols.every((c) => passF(c, r, S0.f[c.k])) || (q && !r.sq.includes(q))) return;
      [r.m, r.t, r.inv, r.o, r.n].forEach((a) => {
        if (!a) return;
        const v = a.vis || (a.vis = { idx: [], tot: 0, on: 0, inv: new Set() });
        if (C) v.inv.add(r.inv.key);
        r.n.idx.forEach((i) => {
          v.idx.push(i);
          v.tot += R.amt[i];
          if (R.inc[i]) v.on += R.amt[i];
        });
      });
    });
    T.nodes.forEach((n) => {
      const v = n.vis || (n.vis = { idx: [], tot: 0, on: 0, inv: new Set() });
      const y = v.idx.filter((i) => R.inc[i]).length;
      v.st = y === 0 ? 'n' : y === v.idx.length ? 'y' : 'p';
      R.unsVis.set(n.key, v.idx);
    });
  }
  // how late: the amount by age against the cut month, and the oldest month still left out
  const age = [0, 0, 0];
  T.roots.forEach((n) => {
    const c = unsLateC(n.late);
    age[c === 'u0' ? 0 : c === 'u1' ? 1 : 2] += n.tot;
  });
  const oldOut = T.roots.find((n) => n.late > 0 && n.st !== 'y');
  const allT = T.roots.reduce((s, n) => s + n.tot, 0),
    md = (C ? ST.unsc : ST.uns).mode;
  const tools =
    `<span class="seg"><button class="${md === 'none' ? 'on' : ''}" id="uNone" title="Add nothing – the cost stays as CJI3">Add none</button><button class="${md === 'cut' ? 'on' : ''}" id="uCut" title="${C ? 'Add every approved invoice up to the cut date – the not-approved ones you tick yourself' : 'Add every month before the cut month – ZINTC1 settles the cut month at month end'} – follows the cut date">${C ? 'Add approved to ' + esc(R.repLab) : 'Add all before ' + esc(R.repLab)}</button>${md === 'pick' ? '<button class="on" disabled title="what you ticked">Your ticks</button>' : ''}</span>` +
    ` <span class="help">Added <b style="color:#375623">${R.unsInK[V] ? fmt(R.unsInK[V]) : '0'}</b> / ${fmt(allT)}</span>` +
    xpExport('The rows as filtered and searched on screen, every column and the Added amount, as an Excel file – every group open'); // owner, 5.30
  const chips = () =>
    `<span class="xpt">${esc(unsTitle(V))}</span>` +
    (oldOut
      ? `<b class="ulate ${unsLateC(oldOut.late)}">oldest left out: ${esc(oldOut.label)} · ${unsLateL(oldOut.late)}</b>`
      : `<span class="help">nothing late is left out</span>`) +
    (allT
      ? `<span class="uage" title="By how late, against the cut month ${esc(R.repLab)}">${[
          ['u0', 'not late', age[0]],
          ['u1', '1–2 months late', age[1]],
          ['u3', '3+ months late', age[2]],
        ]
          .filter((x) => Math.abs(x[2]) >= 0.5)
          .map((x) => `<span class="${x[0]}" style="flex:${Math.max(Math.abs(x[2]), allT * 0.18)}">${x[1]} · ${fmtM(x[2])}</span>`)
          .join('')}</span>`
      : '');
  const nodeOf = (g) => T.nodes.get(String(g).replace(/^[FM]:/, '')),
    // an invoice with services in two types of works: all its parts, so its row says it is a part (5.31)
    ikAll = new Map(),
    nInv = (rs) => (C ? new Set(rs.map((r) => r.inv.ik)).size : new Set(rs.map((r) => r.o.label)).size), // an invoice in two types counts once
    tCol = (t) => (C ? ucDeep(grpCol(t.g)) : bkColor(t.b));
  T.nodes.forEach((n) => {
    if (n.lv !== 2 || !n.ik) return;
    const a = ikAll.get(n.ik) || ikAll.set(n.ik, { s: 0, tot: 0, g: [] }).get(n.ik);
    a.s += n.kids.length;
    a.tot += n.tot;
    a.g.push(n.g);
  });
  return {
    cols,
    rows,
    search: true,
    groups: true,
    darkFam: true,
    wrapTools: true,
    gSpanK: C ? 'inv' : 'o',
    tickK: 'ck', // every tick in the Add column, one under the other (owner, 5.31)
    fam: (g) => nodeOf(g).mk, // the month of an invoice / order row
    mid: (g) => nodeOf(g).tk, // its type of works / bucket in that month (owner, 5.31)
    mSpanK: C ? 'st' : 'g', // that row's name runs over the Status / Bucket column, so long Arabic names fit
    mLabel: (m) => {
      const t = nodeOf(m);
      return `${dot(tCol(t))}<b dir="auto" class="help" title="${esc(t.label)}">${esc(t.label)}</b>`;
    },
    gTick: (g) => tick(nodeOf(g)),
    fLabel: (f) => {
      const m = nodeOf(f);
      return `<b>${esc(m.label)}</b>${late(m)}`;
    },
    gLabel: (g) => `<b>${esc(nodeOf(g).label)}</b>`,
    // Excel: the month and the invoice / order rows fill their own columns, as on screen (5.30)
    xfCells: (f, rs) => {
      const m = nodeOf(f);
      return {
        ck: stL[fig(m, 'st')],
        m: m.label,
        [C ? 'inv' : 'o']: unsLateL(m.late),
        [C ? 's' : 'otx']: plural(nInv(rs), C ? 'invoice' : 'order'),
      };
    },
    xmCells: (m, rs) => {
      const t = nodeOf(m);
      return {
        ck: stL[fig(t, 'st')],
        m: rs[0].m.label,
        g: t.label,
        [C ? 's' : 'otx']: plural(nInv(rs), C ? 'invoice' : 'order'),
      };
    },
    xgCells: (g, rs) => {
      const n = nodeOf(g),
        x = { ck: stL[fig(n, 'st')], m: rs[0].m.label, [C ? 'inv' : 'o']: n.label };
      if (C) {
        const st = new Set(rs.map((r) => r.st));
        Object.assign(x, {
          st: st.size === 1 ? [...st][0] : 'Mixed',
          s: n.sup,
          g: n.g,
          po: n.po || '',
          desc: plural(rs.length, 'service'),
        });
      } else Object.assign(x, { g: BK[n.b].id, otx: n.desc || '', chg: plural(rs.length, 'line') });
      return x;
    },
    // the subtitle of the Excel file: what Add means, the figures of the rows in it, and which filter / search chose them
    xHint: (rs) => {
      const on = rs.reduce((s, r) => s + r.n.on, 0),
        fl = cols
          .filter((c) => S0.f[c.k] && S0.f[c.k].set)
          .map((c) => {
            const v = [...S0.f[c.k].set];
            return c.l + ' = ' + v.slice(0, 3).join(', ') + (v.length > 3 ? ' +' + (v.length - 3) : '');
          });
      if (q) fl.push('search "' + S0.q.trim() + '"');
      return `Add: Yes = in the cost, Part = some of it · added ${on ? fmt(on) : 0} of ${fmt(rs.reduce((s, r) => s + r.n.tot, 0))} · ${fl.length ? 'filter: ' + fl.join(' · ') : 'no filter – every line'}`;
    },
    gColor: (g) => {
      const n = nodeOf(g);
      if (n.lv === 1) return `color-mix(in srgb, ${tCol(n)} 24%, white)`; // the type of works / bucket row: its colour, a shade deeper
      return C ? grpCol(n.g) : tint(bkColor(n.b), 0.85);
    },
    gCells: (g, rs) => {
      const n = nodeOf(g),
        on = sum(rs, 'on'),
        x = { tot: `<b>${fmt(sum(rs, 'tot'))}</b>`, in: on ? `<b>${fmt(on)}</b>` : '0' };
      if (n.lv < 2) {
        // the month and the type of works / bucket: how many invoices / orders, in the first column after the name
        x[C ? 's' : 'otx'] = `<span class="gm">${plural(nInv(rs), C ? 'invoice' : 'order')}</span>`;
        return x;
      }
      if (C) {
        const st = new Set(rs.map((r) => r.st)),
          a = st.size === 1 ? [...st][0] : 'Mixed';
        x.st = `<span class="ust ${a === 'Not approved' ? 'na' : a === 'Mixed' ? 'mx' : 'ap'}">${esc(a)}</span>`;
        x.s = `<b dir="auto">${esc(n.sup)}</b>`;
        x.g = `<span dir="auto">${esc(n.g)}</span>`;
        x.po = esc(n.po || '');
        const ia = ikAll.get(n.ik);
        x.desc =
          ia && ia.g.length > 1
            ? `<span class="gm help" title="${esc(`One invoice in ${ia.g.length} types of works – ${ia.s} services, invoice total ${fmt(ia.tot)}. Also under: ${ia.g.filter((y) => y !== n.g).join(', ')}`)}">${rs.length} of ${ia.s} services · also under ${esc(ia.g.filter((y) => y !== n.g).join(', '))}</span>`
            : `<span class="gm">${plural(rs.length, 'service')}</span>`;
      } else {
        x.g = esc(BK[n.b].id);
        x.otx = `<span dir="auto">${esc(n.desc || '')}</span>`;
        x.chg = `<span class="gm">${plural(rs.length, 'line')}</span>`;
      }
      return x;
    },
    extraTools: tools,
    chips,
    rowCls: (r) => (r.n.st === 'n' ? 'uoff' : ''),
    foot: (rs) => ({
      [C ? 's' : 'otx']: plural(nInv(rs), C ? 'invoice' : 'order'),
      [C ? 'desc' : 'chg']: plural(rs.length, C ? 'service' : 'line'),
      tot: fmt(sum(rs, 'tot')),
      in: fmt(sum(rs, 'on')),
    }),
  };
}
document.addEventListener(
  'click',
  (e) => {
    if (ST.tab !== 'uns') return;
    const t = e.target.closest('[data-utk]');
    if (!t) return;
    e.stopPropagation(); // a tick on a group row does not fold it
    unsTick(t.dataset.utk);
  },
  true
);
document.addEventListener('click', (e) => {
  const u = e.target.closest('#tools [data-uv]');
  if (u) {
    ST.unsView = u.dataset.uv;
    render();
    return;
  }
  const t = e.target.closest('#uNone,#uCut');
  if (!t || ST.tab !== 'uns') return;
  if (t.id === 'uNone') unsSet('none', [], unsTitle(ST.unsView) + ': all left out');
  else
    unsSet(
      'cut',
      [],
      unsTitle(ST.unsView) + ': ' + (ST.unsView === 'o' ? 'added before the cut month' : 'approved added up to the cut date')
    );
});
// ---- Depreciation: the CJI3 depreciation per cost element × month; one click (or month by month) takes it out of the counted cost
const depLab = (k) => (k === 'a' ? 'No month' : PER[+k]);
function depSet(mode, pick, label) {
  change([{ t: 'depx', v: JSON.stringify({ mode, pick: [...(pick || [])].map(String) }) }], label);
}
function depToggle(k) {
  const keys = [...R.depM.keys()],
    off = new Set(keys.filter((x) => R.depOff(x)));
  off.has(k) ? off.delete(k) : off.add(k);
  // a cost element taken out of one month stays out, unless its whole month is switched now
  (ST.depx.pick || []).filter((x) => x.includes('|') && x.split('|')[0] !== k && !off.has(x.split('|')[0])).forEach((x) => off.add(x));
  depSet(off.size ? 'pick' : 'none', off, (off.has(k) ? 'Excluded depreciation ' : 'Counted depreciation ') + depLab(k));
}
function depDef() {
  const keys = [...R.depM.keys()].sort((a, b) => (a === 'a' ? 1 : b === 'a' ? -1 : +a - +b)),
    off = (k) => R.depOff(k),
    b = BK[DEPI];
  const rows = b.items.filter((it) => it.da).map((it) => ({ it, g: '' })),
    tot = (it) => [...it.da.values()].reduce((s, v) => s + v, 0),
    cnt = (it) => (it.inc === 'No' ? 0 : keys.reduce((s, k) => s + (R.depOffL(k, it.k) ? 0 : it.da.get(k) || 0), 0));
  const cols = [
    {
      k: 'code',
      l: 'Cost element name',
      w: 190,
      fz: 1,
      v: (r) => itemCode(r.it),
      h: (r) => `<td><a class="lk open" title="Open its CJI3 lines">${esc(itemCode(r.it))}</a></td>`,
    },
    {
      k: 'inc',
      l: 'Item',
      w: 62,
      v: (r) => r.it.inc,
      h: (r) =>
        `<td title="No = never count this cost element"><button class="incb ${r.it.inc === 'No' ? 'no' : ''}">${r.it.inc === 'No' ? 'No' : 'Yes'}</button></td>`,
    },
  ];
  keys.forEach((k) =>
    cols.push(
      numC('m' + k, depLab(k), 104, (r) => r.it.da.get(k) || 0, {
        th: off(k) ? 'doff' : '',
        cls: (r) => (R.depOffL(k, r.it.k) || r.it.inc === 'No' ? 'dout' : ''),
      })
    )
  );
  cols.push(
    numC('tot', 'In CJI3', 112, (r) => tot(r.it), { h: (r) => `<td class="num"><b>${fmt(tot(r.it))}</b></td>` }),
    numC('cn', 'Counted', 112, (r) => cnt(r.it), { h: (r) => `<td class="num" style="color:#1F3864"><b>${fmt(cnt(r.it))}</b></td>` })
  );
  const sw = keys.map((k) => ({ l: off(k) ? '✕ excluded' : '✓ counted', span: 1, cls: 'tog ' + (off(k) ? 'dmoff' : 'dmon'), dm: k }));
  const bands = [[{ l: 'click a month to exclude / count it →', span: 2, cls: 'blank' }, ...sw, { l: '', span: 2, cls: 'blank' }]];
  const foot = (rs) => {
    const o = { code: '' };
    keys.forEach((k) => {
      o['m' + k] = fmt(rs.reduce((s, r) => s + (r.it.da.get(k) || 0), 0));
    });
    o.tot = fmt(rs.reduce((s, r) => s + tot(r.it), 0));
    o.cn = fmt(rs.reduce((s, r) => s + cnt(r.it), 0));
    return o;
  };
  const m = ST.depx.mode,
    all = [...R.depM.values()].reduce((s, e) => s + e.all, 0),
    tools = `<span class="seg"><button class="${m === 'none' ? 'on' : ''}" id="dNone">Count all depreciation</button><button class="${m === 'all' ? 'on' : ''}" id="dAll">Exclude all depreciation</button><button class="${m === 'pick' ? 'on' : ''}" disabled>Month by month</button></span>
    <span class="help">Excluded <b style="color:#C00000">${fmt2(R.depExc)}</b> of ${fmt2(all)} in CJI3 · shown on the Summary as "Depreciation excluded by you"</span>`;
  return { cols, rows, bands, groups: false, sel: false, extraTools: tools, foot };
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('#dNone,#dAll');
  if (!t) return;
  if (t.id === 'dNone') depSet('none', [], 'Depreciation: all counted');
  else depSet('all', [], 'Depreciation: all excluded');
});
// ---- Client deductions: the CJI3 client deductions (GLs booked with revenue, not 4xxxxxxx) per GL × month. Kept with revenue
// (not cost) unless you count them – then they are their own bucket 'Client deductions' in To date, month by month (owner, 5.36)
function cdSet(mode, pick, label) {
  change([{ t: 'cdx', v: JSON.stringify({ mode, pick: [...(pick || [])].map(String), codes: ST.cdx.codes || {} }) }], label);
}
function cdToggle(k) {
  const keys = [...R.cdM.keys()],
    on = new Set(keys.filter((x) => R.cdOn(x)));
  on.has(k) ? on.delete(k) : on.add(k);
  const full = on.size === keys.length;
  // a GL counted in one month stays counted, unless its whole month is switched now
  (ST.cdx.pick || []).filter((x) => x.includes('|') && x.split('|')[0] !== k && !on.has(x.split('|')[0])).forEach((x) => on.add(x));
  cdSet(
    on.size ? (full ? 'all' : 'pick') : 'none',
    on,
    (on.has(k) ? 'Counted client deductions ' : 'Excluded client deductions ') + depLab(k)
  );
}
function cdDef() {
  const keys = [...R.cdM.keys()].sort((a, b) => (a === 'a' ? 1 : b === 'a' ? -1 : +a - +b)),
    on = (k) => R.cdOn(k);
  const rows = [...R.cdG.values()].map((x) => ({ x, g: '' })),
    tot = (x) => [...x.m.values()].reduce((s, v) => s + v, 0),
    cnt = (x) => keys.reduce((s, k) => s + (R.cdOnL(k, x.gl) ? x.m.get(k) || 0 : 0), 0);
  const cols = [
    {
      k: 'name',
      l: 'Cost element name',
      w: 190,
      fz: 1,
      v: (r) => r.x.name,
      h: (r) => `<td title="${esc(r.x.name)}">${esc(r.x.name)}</td>`,
    },
    { k: 'gl', l: 'GL', w: 92, v: (r) => r.x.gl, h: (r) => `<td style="white-space:nowrap">${esc(r.x.gl)}</td>` },
  ];
  keys.forEach((k) =>
    cols.push(
      numC('m' + k, depLab(k), 104, (r) => r.x.m.get(k) || 0, {
        th: on(k) ? '' : 'doff',
        cls: (r) => (R.cdOnL(k, r.x.gl) ? '' : 'dout'),
      })
    )
  );
  cols.push(
    numC('tot', 'In CJI3', 112, (r) => tot(r.x), { h: (r) => `<td class="num" title="as posted in CJI3"><b>${fmt(tot(r.x))}</b></td>` }),
    numC('cn', 'Counted', 112, (r) => cnt(r.x), { h: (r) => `<td class="num" style="color:#1F3864"><b>${fmt(cnt(r.x))}</b></td>` })
  );
  const sw = keys.map((k) => ({ l: on(k) ? '✓ counted' : '✕ excluded', span: 1, cls: 'tog ' + (on(k) ? 'dmon' : 'dmoff'), cm: k }));
  const bands = [
    [
      { l: 'click a month ›', span: 2, cls: 'blank', attr: 'title="click a month to count or exclude it"' },
      ...sw,
      { l: '', span: 2, cls: 'blank' },
    ],
  ];
  const foot = (rs) => {
    const o = { name: '' };
    keys.forEach((k) => {
      o['m' + k] = fmt(rs.reduce((s, r) => s + (r.x.m.get(k) || 0), 0));
    });
    o.tot = fmt(rs.reduce((s, r) => s + tot(r.x), 0));
    o.cn = fmt(rs.reduce((s, r) => s + cnt(r.x), 0));
    return o;
  };
  const m = ST.cdx.mode,
    tools = `<span class="seg"><button class="${m === 'all' ? 'on' : ''}" id="cAll">Count all client deductions</button><button class="${m === 'none' ? 'on' : ''}" id="cNone">Exclude all client deductions</button><button class="${m === 'pick' ? 'on' : ''}" title="click a month in the table to count or exclude it">Month by month</button></span>
    <span class="help" style="white-space:normal">Counted <b style="color:#1F3864">${fmt(R.cdIn)}</b> of ${fmt(R.cdAll)} · ${R.cdIn ? 'own bucket – code it on Coding' : 'kept with revenue'}</span>`;
  return { cols, rows, bands, groups: false, sel: false, noFilter: true, extraTools: tools, foot };
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('#cAll,#cNone');
  if (!t) return;
  if (t.id === 'cAll') cdSet('all', [], 'Client deductions: all counted');
  else cdSet('none', [], 'Client deductions: all excluded');
});
// a code box: clicking it selects the whole code, so typing replaces it (as in Excel and SAP) instead of mixing with it
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (t.matches && t.matches('td.c input')) setTimeout(() => t === document.activeElement && t.select(), 0);
});
