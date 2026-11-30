// =====================================================================================  Reports › Resources: the resource budget (ZSDPS) against the actuals – quantity and rate
// ZSDPS = the selling BOQ (sales documents) with the cost estimate of every BOQ line: materials (M) and services (N).
// Read on Update (or on this page), kept in the register (ST.res) and the data file. Its ACT.QTY / ACT.PRICE columns are
// not used (one figure repeats on many rows): the actuals are the register's – Material items (by material group) and
// Subcontractor items (by service group, the first 5 of the service code). OVM (overhead + margin) is shown apart.
// An actual group with no budget group of its own is pointed to one in the Mapping tab (ST.resmap); a budget row then
// compares with its own actuals and every actual group pointed to it.
const RESV = { tab: 'm', open: new Set(), q: '' };
const resU = (u) => {
  const x = String(u || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return !x || /^\*+$/.test(x) ? '' : x === 'TON' || x === 'T' ? 'TO' : x;
};
// ---------------------------------------------------------------- read the file
// a ZSDPS by its headers (the first rows of the first sheet)
const resIsZsdps = (wb) => {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }).slice(0, 30),
    has = (t) => rows.some((r) => r && r.some((c) => String(c ?? '').trim() === t));
  return has('Cost Estimate Number') && has('Sales Document');
};
function resParse(wb, name) {
  const ws = wb.Sheets[wb.SheetNames[0]],
    rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }),
    hi = rows.findIndex((r) => r && r.some((c) => String(c ?? '').trim() === 'Cost Estimate Number'));
  if (hi < 0) throw new Error('no "Cost Estimate Number" column – is this the ZSDPS?');
  const H = rows[hi].map((c) => String(c ?? '').trim()),
    ce = H.indexOf('Cost Estimate Number'),
    first = (t) => H.findIndex((h, i) => h === t && i < ce),
    after = (t) => H.findIndex((h, i) => h === t && i > ce),
    need = {
      doc: first('Sales Document'),
      line: first('Line'),
      div: first('Activity number'),
      bq: first('Quantity'),
      amt: first('Gross Price'),
      text: first('Short Text'),
      del: first('Deletion Indicator'),
      cat: after('Item Category'),
      mat: after('Material'),
      act: after('Activity number'),
      desc: after('Description'),
      grp: after('Material Group'),
      q: after('Quantity'),
      u: after('Base Unit of Measure'),
      v: after('Value in Controlling Area Curr.'),
    };
  const miss = Object.entries(need)
    .filter(([k, i]) => i < 0 && k !== 'del' && k !== 'line')
    .map(([k]) => k);
  if (miss.length) throw new Error('columns not found: ' + miss.join(', '));
  const S0 = [],
    SI = new Map(),
    s = (v) => {
      const k = String(v ?? '').trim();
      if (!SI.has(k)) SI.set(k, S0.push(k) - 1);
      return SI.get(k);
    },
    boq = [],
    BI = new Map(),
    r = [];
  let sell = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const x = rows[i];
    if (!x || x[ce] == null || x[ce] === '') continue;
    if (need.del >= 0 && String(x[need.del] ?? '').trim()) continue; // deleted BOQ line
    const k = String(x[ce]);
    let b = BI.get(k);
    if (b === undefined) {
      BI.set(k, (b = boq.length));
      boq.push([
        s(x[need.doc]),
        s(need.line >= 0 ? x[need.line] : ''),
        s(x[need.div]),
        s(x[need.text]),
        +x[need.bq] || 0,
        +x[need.amt] || 0,
      ]);
      sell += +x[need.amt] || 0;
    }
    const isM = String(x[need.cat] ?? '').trim() === 'M',
      code = String((isM ? x[need.mat] : x[need.act]) ?? '').trim();
    r.push([b, isM ? 1 : 0, s(code), s(x[need.desc]), s(isM ? x[need.grp] : ''), s(resU(x[need.u])), +x[need.q] || 0, +x[need.v] || 0]);
  }
  if (!r.length) throw new Error('no cost estimate lines');
  return { file: name, at: new Date().toISOString(), s: S0, boq, r, sell };
}
async function resFile(f) {
  toast('Reading the ZSDPS… (resource budget)');
  await new Promise((ok) => setTimeout(ok, 30));
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }),
      d = resParse(wb, f.name);
    ST.res = d;
    RESC = null;
    persist();
    logIt(`Resource budget read: ${f.name} – ${d.boq.length} BOQ lines, ${d.r.length} cost estimate lines`, 1);
    ST.tab = 'res';
    render();
    toast(`Resource budget: ${d.boq.length.toLocaleString('en-US')} BOQ lines · ${d.r.length.toLocaleString('en-US')} resources`);
  } catch (e) {
    toast('Could not read ' + f.name + ': ' + e.message);
  }
}
// ---------------------------------------------------------------- the comparison
let RESC = null;
// a budget group's key: 'M|M030201' (material group) · 'S|S0302' (service group: the first 5 of the code) · 'S|OVM'
const resSvcGrp = (code) => {
  const c = String(code || '')
    .split('-')[0]
    .trim();
  return /^S\d{4}/.test(c) ? c.slice(0, 5) : c;
};
const resDiv = (g) => (/^[A-Z]\d{2}/.test(g) ? g.slice(0, 3) : g || '(none)');
const resDivName = (d) => {
  const N = META.grpNames || {},
    m = /^[A-Z](\d{2})$/.exec(d);
  return N[d] || (m && N['M' + m[1]]) || '';
};
function resData() {
  const D = ST.res;
  if (!D) return null;
  const S0 = D.s,
    B = new Map(),
    get = (k, cat, grp) =>
      B.get(k) ||
      B.set(k, {
        k,
        cat,
        grp,
        div: resDiv(grp),
        u: new Map(),
        uq: new Map(),
        d: new Map(),
        q: 0,
        v: 0,
        lines: [],
        aq: 0,
        av: 0,
        an: 0,
        ux: 0,
        act: [],
        from: new Set(),
      }).get(k);
  let ovm = 0;
  D.r.forEach((x, i) => {
    const isM = x[1] === 1,
      code = S0[x[2]],
      grp = isM ? S0[x[4]] || code : resSvcGrp(code);
    if (!isM && grp === 'OVM') {
      ovm += x[7];
      return;
    }
    const e = get((isM ? 'M|' : 'S|') + grp, isM ? 'M' : 'S', grp);
    e.q += x[6];
    e.v += x[7];
    e.lines.push(i);
    const u = S0[x[5]];
    e.u.set(u, (e.u.get(u) || 0) + x[7]);
    e.uq.set(u, (e.uq.get(u) || 0) + x[6]);
    const ds = S0[x[3]];
    e.d.set(ds, (e.d.get(ds) || 0) + x[7]);
  });
  // the group's unit: the one that carries 90% or more of its value (quantity and rate in that unit only); else 'mixed' (null)
  B.forEach((e) => {
    const top = [...e.u].sort((a, b) => b[1] - a[1])[0];
    e.unit = e.u.size === 1 || (e.v > 0 && top[1] / e.v >= 0.9) ? top[0] : null; // '' = lump sum
    e.uv = e.unit ? top[1] : e.v; // the value in that unit (the rate is on it)
    e.q = e.unit ? e.uq.get(e.unit) || 0 : 0;
    e.desc = [...e.d].sort((a, b) => b[1] - a[1])[0][0];
  });
  // the actuals: Material items by material group, Subcontractor items by service group
  const A = new Map(),
    addA = (cat, grp, it, code, desc, unit) => {
      const k = cat + '|' + grp,
        a = A.get(k) || A.set(k, { k, cat, grp, v: 0, its: [], d: new Map() }).get(k);
      a.v += it.td || 0;
      a.its.push({ it, code, desc, unit: resU(unit) });
      a.d.set(desc, (a.d.get(desc) || 0) + (it.td || 0));
    };
  if (MATI >= 0) {
    const c = BK[MATI].cols,
      gi = c.indexOf('Group'),
      ui = c.indexOf('Unit'),
      di = c.indexOf('Description');
    BK[MATI].items.forEach((it) => {
      if (it.inc === 'No' || !(Math.abs(it.td || 0) > 0.5)) return;
      addA('M', it.vals[gi] || '(no group)', it, it.k, it.vals[di] || '', it.vals[ui]);
    });
  }
  if (SUBI >= 0) {
    const c = BK[SUBI].cols,
      si = c.indexOf('Service'),
      ui = c.indexOf('Unit'),
      di = c.indexOf('Description');
    BK[SUBI].items.forEach((it) => {
      if (it.inc === 'No' || !(Math.abs(it.td || 0) > 0.5)) return;
      addA('S', resSvcGrp(it.vals[si]) || '(no service)', it, it.vals[si], it.vals[di] || '', it.vals[ui]);
    });
  }
  // each actual group → a budget group: your mapping, else the same group, else the longest budget group it starts with
  const keys = [...B.keys()],
    M = ST.resmap || {},
    U = [];
  let out = 0;
  A.forEach((a) => {
    a.desc = [...a.d].sort((x, y) => y[1] - x[1])[0][0];
    let to = M[a.k];
    if (to === '-') {
      a.to = '-';
      out += a.v;
      return;
    }
    if (!to || !B.has(to)) {
      to = B.has(a.k)
        ? a.k
        : keys.filter((k) => k.startsWith(a.cat + '|') && a.grp.startsWith(k.slice(2))).sort((x, y) => y.length - x.length)[0];
      a.auto = true;
    } else a.auto = false;
    if (!to) {
      U.push(a);
      return;
    }
    a.to = to;
    const e = B.get(to);
    e.av += a.v;
    e.from.add(a.k);
    a.its.forEach((x) => {
      e.act.push(x);
      if (e.unit && x.unit === e.unit) e.aq += x.it.qtd || 0;
      else if (e.unit !== '') e.ux += x.it.td || 0; // a unit that differs: value only
    });
  });
  // the progress of the cost report (earned ÷ budget), when one is read
  let P = null;
  try {
    const C = ST.bud ? budCalc() : null;
    if (C) {
      let ev = 0,
        bac = 0;
      C.pk.forEach((m) =>
        m.forEach((r) => {
          ev += r.ev;
          bac += r.bac;
        })
      );
      if (bac > 0) P = ev / bac;
    }
  } catch (e) {
    P = null;
  }
  const mv = [...B.values()].filter((e) => e.cat === 'M').reduce((x, e) => x + e.v, 0),
    sv = [...B.values()].filter((e) => e.cat === 'S').reduce((x, e) => x + e.v, 0);
  return { B, A, U: U.sort((x, y) => y.v - x.v), out, ovm, mv, sv, P };
}
// ---------------------------------------------------------------- the page
function renderRes() {
  const el = $('res');
  if (!ST.res) {
    el.innerHTML = `<div class="bd-empty"><h2>Resources</h2><p>Read your <b>ZSDPS</b> – the selling BOQ with the cost estimate of every BOQ line (materials and services). The budget of each material group and service group is compared with the register's actuals: quantity and rate.</p><button class="pri" data-res="read">Read the ZSDPS…</button> <span class="bd-sub">or drop it on ⇪ Update SAP files</span></div>`;
    return;
  }
  const C = (RESC = resData()),
    f0 = (v) => (Math.abs(v) < 0.5 ? '–' : fmt(v)),
    fq = (v) => (Math.abs(v) < 0.0005 ? '–' : Math.abs(v) >= 100 ? fmt(v) : v.toLocaleString('en-US', { maximumFractionDigits: 2 })),
    fr = (v) => (!isFinite(v) || !v ? '–' : v >= 100 ? fmt(v) : v.toFixed(1)),
    sg = (v, good) => (v > 0 ? (good ? 'g' : 'r') : v < 0 ? (good ? 'r' : 'g') : ''),
    P = C.P,
    cat = RESV.tab === 's' ? 'S' : 'M';
  const kp = (l, v, c) => `<div><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
  let h = `<div class="reshd"><div class="r1"><span class="help">budget: ${esc(ST.res.file)} · read ${esc(String(ST.res.at).slice(0, 10))} · actuals: this register to ${esc(ST.cut)}</span><span class="sp"></span><input type="search" data-resq="1" value="${esc(RESV.q)}" placeholder="Search…  group, item, service"><button data-res="open">+ Open all</button><button data-res="fold">− Fold all</button><button data-res="read">Read again…</button></div>
  <div class="resk">${kp('Resource budget', fmtM(C.mv + C.sv))}${kp('Material', fmtM(C.mv))}${kp('Subcontractor', fmtM(C.sv))}${kp('Overhead + margin (OVM)', fmtM(C.ovm), 'mu')}${kp('Selling', fmtM(ST.res.sell))}${kp('Progress (cost report)', P === null ? 'not read' : (100 * P).toFixed(0) + '%', P === null ? 'mu' : '')}</div>
  <div class="restabs"><button data-rest="m" class="${RESV.tab === 'm' ? 'on' : ''}">Material<small>by material group</small></button><button data-rest="s" class="${RESV.tab === 's' ? 'on' : ''}">Subcontractor<small>by service group</small></button><button data-rest="x" class="${RESV.tab === 'x' ? 'on' : ''}">Mapping<small>${C.U.length ? `<b>${C.U.length} actual group${C.U.length === 1 ? '' : 's'} without a budget</b>` : 'every actual group has a budget'}</small></button></div></div>`;
  if (RESV.tab === 'x') {
    const opts = [...C.B.values()]
        .sort((a, b) => (a.cat + a.grp < b.cat + b.grp ? -1 : 1))
        .map((e) => [e.k, `${e.grp} · ${e.desc.slice(0, 40)}`]),
      sel = (a) =>
        `<select data-resmap="${esc(a.k)}"><option value="">– choose –</option><option value="-"${a.to === '-' ? ' selected' : ''}>not a resource – leave out</option>${opts.map(([k, l]) => `<option value="${esc(k)}"${!a.auto && a.to === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`,
      rows = (list) =>
        list
          .map(
            (a) =>
              `<tr><td><b>${esc(a.grp)}</b> <span class="help">${a.cat === 'M' ? 'material' : 'service'}</span></td><td dir="auto">${esc(a.desc)}</td><td class="n">${a.its.length}</td><td class="n">${f0(a.v)}</td><td>${a.auto && a.to && a.to !== '-' ? `<span class="help">same group: ${esc(a.to.slice(2))}</span> ` : ''}${sel(a)}</td></tr>`
          )
          .join(''),
      mine = [...C.A.values()].filter((a) => (ST.resmap || {})[a.k]);
    h += `<div class="rescard"><div class="resct"><b>Actual groups without a budget group</b><span class="help">point each to the budget group it uses – a budget row then compares with its own actuals and every group pointed to it · “not a resource” leaves it out</span></div>
      <table class="st resmt"><tr><th>Actual group</th><th>Largest item</th><th class="n">Items</th><th class="n">Actual to date</th><th>→ Budget group</th></tr>${rows(C.U) || '<tr><td colspan="5" class="help">None – every actual group has a budget group.</td></tr>'}</table></div>
      ${mine.length ? `<div class="rescard"><div class="resct"><b>Your mapping</b><span class="help">${mine.length} group${mine.length === 1 ? '' : 's'}</span></div><table class="st resmt"><tr><th>Actual group</th><th>Largest item</th><th class="n">Items</th><th class="n">Actual to date</th><th>→ Budget group</th></tr>${rows(mine)}</table></div>` : ''}`;
    $('res').innerHTML = h;
    return;
  }
  const q = RESV.q.trim().toLowerCase(),
    list = [...C.B.values()].filter(
      (e) =>
        e.cat === cat &&
        (!q || (e.grp + ' ' + e.desc).toLowerCase().includes(q) || e.act.some((x) => (x.code + ' ' + x.desc).toLowerCase().includes(q)))
    ),
    divs = new Map();
  list.forEach((e) => (divs.get(e.div) || divs.set(e.div, []).get(e.div)).push(e));
  const hd = `<tr><th>Group</th><th>Largest budget item</th><th>Unit</th><th class="n b">Budget qty</th><th class="n b">Budget rate</th><th class="n b">Budget value</th><th class="n a">Actual qty</th><th class="n a">Actual rate</th><th class="n a">Actual value</th><th>Qty used</th>${P === null ? '' : `<th class="n">Earned qty (${(100 * P).toFixed(0)}%)</th><th class="n">Qty variance</th>`}<th class="n">Rate var.</th><th class="n">Rate effect</th></tr>`;
  const bar = (pc) =>
    `<span class="rbar"><i class="${pc > (P === null ? 1 : P) ? 'o' : ''}" style="width:${Math.min(100, 100 * pc).toFixed(0)}%"></i>${P === null ? '' : `<u style="left:${(100 * Math.min(1, P)).toFixed(0)}%"></u>`}</span>`;
  const row = (e) => {
    const lump = e.unit === '',
      mix = e.unit === null,
      br = !lump && !mix && e.q ? e.uv / e.q : 0,
      ar = e.aq ? (e.av - e.ux) / e.aq : 0,
      used = !lump && !mix && e.q ? e.aq / e.q : null,
      ear = used !== null && P !== null ? e.q * P : null,
      rv = br && ar ? ar / br - 1 : null,
      eff = br && ar ? e.aq * (ar - br) : null,
      from = [...e.from].filter((k) => k !== e.k);
    const note = lump
      ? '<span class="help">lump sum – value only</span>'
      : mix
        ? '<span class="help">more than one unit – value only</span>'
        : !e.av
          ? '<span class="w">no actual yet</span>'
          : e.ux && !e.aq
            ? '<span class="w">units differ – value only</span>'
            : `${bar(used)}<span class="${used > (P === null ? 1 : P) ? 'r' : ''}">${(100 * used).toFixed(0)}%</span>${e.ux ? ' <span class="w" title="part of the actual has another unit">+ other unit</span>' : ''}`;
    return `<tr class="resr" data-resk="${esc(e.k)}"><td><b>${esc(e.grp)}</b>${from.length ? ` <span class="resfrom" title="actual groups pointed here">+ ${from.map((k) => esc(k.slice(2))).join(', ')}</span>` : ''}</td><td dir="auto">${esc(e.desc)}</td><td>${lump ? 'lump sum' : mix ? 'mixed' : esc(e.unit)}</td><td class="n b">${lump || mix ? '' : fq(e.q)}</td><td class="n b">${fr(br)}</td><td class="n b">${f0(e.v)}</td><td class="n a">${fq(e.aq)}</td><td class="n a">${fr(ar)}</td><td class="n a">${f0(e.av)}</td><td class="ru">${note}</td>${P === null ? '' : `<td class="n">${ear === null ? '' : fq(ear)}</td><td class="n ${ear === null ? '' : sg(e.aq - ear)}">${ear === null || !e.aq ? '' : (e.aq - ear > 0 ? '+' : '') + fq(e.aq - ear)}</td>`}<td class="n ${rv === null ? '' : sg(rv)}">${rv === null ? '' : (rv > 0 ? '+' : '') + (100 * rv).toFixed(1) + '%'}</td><td class="n ${eff === null ? '' : sg(eff)}">${eff === null ? '' : (eff > 0 ? '+' : '') + fmt(eff)}</td></tr>`;
  };
  const cols = P === null ? 13 : 15;
  let tb = 0,
    ta = 0;
  const body = [...divs]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([d, es]) => {
      es.sort((a, b) => b.v - a.v);
      const bv = es.reduce((x, e) => x + e.v, 0),
        av = es.reduce((x, e) => x + e.av, 0),
        op = RESV.open.has(cat + d) || !!q;
      tb += bv;
      ta += av;
      return `<tr class="resd" data-resd="${esc(cat + d)}"><td colspan="5"><span class="fx">${op ? '▾' : '▸'}</span> <b>${esc(d)}</b> ${esc(resDivName(d))} <span class="help">${es.length} group${es.length === 1 ? '' : 's'}</span></td><td class="n b">${f0(bv)}</td><td colspan="2" class="a"></td><td class="n a">${f0(av)}</td><td>${bv ? `<span class="help">value ${((100 * av) / bv).toFixed(0)}% of budget</span>` : ''}</td><td colspan="${cols - 10}"></td></tr>${op ? es.map(row).join('') : ''}`;
    })
    .join('');
  h += `<div class="rescard"><table class="st rest">${hd}${body || `<tr><td colspan="${cols}" class="help">Nothing matches.</td></tr>`}<tr class="rest-t"><td colspan="5">Σ ${list.length} ${cat === 'M' ? 'material' : 'service'} groups</td><td class="n b">${f0(tb)}</td><td colspan="2" class="a"></td><td class="n a">${f0(ta)}</td><td colspan="${cols - 9}"></td></tr></table>
    <div class="resnote">Qty used = actual ÷ budget quantity${P === null ? ' (read the cost report in 4 Forecast for the earned quantity)' : `, the gold tick = progress ${(100 * P).toFixed(0)}% – a red bar uses more than earned; earned qty = budget qty × progress`} · rate effect = actual qty × (actual rate − budget rate) · a unit that differs or a lump sum: value only · click a row for its budget lines and its actual items · ${C.U.length ? `<a class="lk" data-rest="x">${C.U.length} actual group${C.U.length === 1 ? '' : 's'} without a budget – Mapping ›</a>` : 'every actual group has a budget group'}</div></div>`;
  $('res').innerHTML = h;
}
// a row: its budget lines (which BOQ lines use it) and its actual items
function resDrill(k) {
  const e = RESC && RESC.B.get(k);
  if (!e) return;
  const D = ST.res,
    S0 = D.s,
    bl = e.lines.map((i) => D.r[i]).sort((a, b) => b[7] - a[7]),
    ac = e.act.slice().sort((a, b) => (b.it.td || 0) - (a.it.td || 0));
  drill(
    `${e.grp} – ${e.desc}`,
    `budget ${fmt(e.v)} in ${bl.length} cost estimate lines · actual ${fmt(e.av)} in ${ac.length} items`,
    `<h4 style="margin:4px 0">Budget – the BOQ lines that use it</h4><table class="s"><tr><th style="text-align:left">Sales doc.</th><th style="text-align:left">Div.</th><th style="text-align:left">BOQ line</th><th style="text-align:left">Resource</th><th>Qty</th><th style="text-align:left">Unit</th><th>Rate</th><th>Value</th></tr>${bl
      .slice(0, 400)
      .map((x) => {
        const b = D.boq[x[0]];
        return `<tr><td style="text-align:left">${esc(S0[b[0]])}</td><td style="text-align:left">${esc(S0[b[2]])}</td><td style="text-align:left" dir="auto">${esc(S0[b[3]])}</td><td style="text-align:left" dir="auto">${esc(S0[x[2]])} ${esc(S0[x[3]])}</td><td>${fmt2(x[6])}</td><td style="text-align:left">${esc(S0[x[5]] || 'LS')}</td><td>${x[6] ? fmt2(x[7] / x[6]) : ''}</td><td>${fmt(x[7])}</td></tr>`;
      })
      .join('')}</table>
    <h4 style="margin:12px 0 4px">Actual – the register's items${e.from.size > 1 || (e.from.size === 1 && !e.from.has(e.k)) ? ' (groups ' + [...e.from].map((x) => esc(x.slice(2))).join(', ') + ')' : ''}</h4><table class="s"><tr><th style="text-align:left">Item</th><th style="text-align:left">Description</th><th>Qty</th><th style="text-align:left">Unit</th><th>Rate</th><th>To date</th></tr>${
      ac
        .slice(0, 400)
        .map(
          (x) =>
            `<tr><td style="text-align:left">${esc(x.code)}</td><td style="text-align:left" dir="auto">${esc(x.desc)}</td><td>${fmt2(x.it.qtd || 0)}</td><td style="text-align:left">${esc(x.unit)}</td><td>${x.it.qtd ? fmt2(x.it.td / x.it.qtd) : ''}</td><td>${fmt(x.it.td || 0)}</td></tr>`
        )
        .join('') || '<tr><td colspan="6" style="text-align:left" class="help">No actual yet.</td></tr>'
    }</table>`
  );
}
$('res').addEventListener('click', (ev) => {
  const t = ev.target;
  const tb = t.closest('[data-rest]');
  if (tb) {
    RESV.tab = tb.dataset.rest;
    renderRes();
    return;
  }
  const b = t.closest('[data-res]');
  if (b) {
    const a = b.dataset.res;
    if (a === 'read') {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = '.xlsx,.xls,.xlsb';
      i.onchange = () => i.files[0] && resFile(i.files[0]);
      i.click();
    } else if (a === 'open' && RESC) RESC.B.forEach((e) => RESV.open.add(e.cat + e.div));
    else if (a === 'fold') RESV.open.clear();
    if (a !== 'read') renderRes();
    return;
  }
  const d = t.closest('[data-resd]');
  if (d) {
    const k = d.dataset.resd;
    if (RESV.open.has(k)) RESV.open.delete(k);
    else RESV.open.add(k);
    renderRes();
    return;
  }
  const r = t.closest('[data-resk]');
  if (r) resDrill(r.dataset.resk);
});
$('res').addEventListener('change', (ev) => {
  const m = ev.target.closest('[data-resmap]');
  if (!m) return;
  const n = { ...(ST.resmap || {}) };
  if (m.value) n[m.dataset.resmap] = m.value;
  else delete n[m.dataset.resmap];
  change(
    [{ t: 'resmap', v: JSON.stringify(n) }],
    `Resources: ${m.dataset.resmap.slice(2)} → ${m.value === '-' ? 'not a resource' : m.value ? m.value.slice(2) : '(none)'}`
  );
});
$('res').addEventListener('input', (ev) => {
  const s = ev.target.closest('[data-resq]');
  if (!s) return;
  RESV.q = s.value;
  clearTimeout(RESV.tm);
  RESV.tm = setTimeout(() => {
    renderRes();
    const x = $('res').querySelector('[data-resq]');
    if (x) {
      x.focus();
      x.setSelectionRange(x.value.length, x.value.length);
    }
  }, 250);
});
// drop a ZSDPS on the page
$('pg-res').addEventListener('dragover', (e) => e.preventDefault());
$('pg-res').addEventListener('drop', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const f = e.dataTransfer.files[0];
  if (f) resFile(f);
});
globalThis.__RES = { data: () => resData(), parse: resParse, V: RESV }; // for the checks (test/run.js)
