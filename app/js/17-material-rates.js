// =====================================================================================  Material › Rate analysis: per material, its rate in every month (moving price), range, average, latest, change vs the month before
// level up: one row per material group (SAP material group, one unit), a dot per material in it – like a work item and its POs
const spark = (pts, cur) => {
  if (!pts || pts.length < 2) return '<span class="help">–</span>';
  const W = 84,
    Hh = 22,
    v = pts.map((x) => x.r),
    lo = Math.min(...v),
    hi = Math.max(...v),
    X = (i) => (2 + (i * (W - 4)) / (pts.length - 1)).toFixed(1),
    Y = (x) => (hi > lo ? 2 + (Hh - 4) * (1 - (x - lo) / (hi - lo)) : Hh / 2).toFixed(1),
    up = v[v.length - 1] >= v[0];
  return `<svg class="spk" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}"><title>${pts.map((x) => PER[x.p] + ' ' + frt(x.r)).join(' · ')}</title><polyline fill="none" stroke="${up ? '#9B2C2C' : '#2F6B3A'}" stroke-width="1.5" points="${pts.map((x, i) => X(i) + ',' + Y(x.r)).join(' ')}"/><circle cx="${X(pts.length - 1)}" cy="${Y(v[v.length - 1])}" r="2.3" fill="#1F3864"/></svg>`;
};
const spT = (r) =>
  r.mixed
    ? '<span class="mixt">mixed items</span>'
    : r.sp >= 1000
      ? 'max = ×' + Math.round(r.mx / r.mn).toLocaleString('en-US') + ' min'
      : 'spread ' + r.sp.toFixed(0) + '%';
function renderMRateG() {
  const b = BK[MATI],
    gs = ST.grpSel[MATI] || '',
    q = (ST.mrQ || '').toLowerCase(),
    f = ST.mrF || 'all',
    last = R.rep > 0 ? R.rep : NM,
    op = ST.mgOpen,
    GN = META.grpNames || {};
  const its = b.items.filter((it) => it.inc !== 'No' && grpOk(it, gs));
  const G = new Map();
  for (const it of its) {
    let qq = 0,
      aa = 0;
    for (let p = 1; p <= last; p++)
      if (it.q[p] > 1e-9 && it.p[p] > 0) {
        qq += it.q[p];
        aa += it.p[p];
      }
    if (!qq) continue;
    const k = (it.vals[2] || '(none)') + '|' + (it.vals[5] || '');
    let g = G.get(k);
    if (!g)
      G.set(
        k,
        (g = {
          k,
          code: it.vals[2] || '(none)',
          u: it.vals[5] || '',
          grp: it.grp,
          its: [],
          all: [],
          q: 0,
          a: 0,
          mq: new Float64Array(NP),
          ma: new Float64Array(NP),
        })
      );
    g.its.push({ it, q: qq, a: aa, r: aa / qq });
    g.q += qq;
    g.a += aa;
    for (let p = 1; p <= last; p++)
      if (it.q[p] > 1e-9 && it.p[p] > 0) {
        g.mq[p] += it.q[p];
        g.ma[p] += it.p[p];
      }
  }
  for (const it of b.items) {
    const k = (it.vals[2] || '(none)') + '|' + (it.vals[5] || '');
    const g = G.get(k);
    if (g) g.all.push(it);
  }
  let rows = [...G.values()].map((g) => {
    const rs = g.its.map((x) => x.r),
      mn = Math.min(...rs),
      mx = Math.max(...rs),
      ms = [];
    for (let p = 1; p <= last; p++) if (g.mq[p] > 1e-9) ms.push({ p, r: g.ma[p] / g.mq[p] });
    const lm = ms[ms.length - 1],
      pm = ms.length > 1 ? ms[ms.length - 2] : null;
    const cv = (f2) => {
        const v = new Set(g.all.map((it) => it[f2] || ''));
        return v.size === 1 ? [...v][0] : null;
      },
      nc = g.all.filter((it) => statusOf(it) === 'Coded').length;
    const mixed = g.its.length > 1 && mn > 0 && mx / mn > 5; // rates more than 5× apart: different items under one group – a spread means nothing
    return {
      ...g,
      mn,
      mx,
      avg: g.a / g.q,
      sp: g.its.length > 1 && mn > 0 ? (mx / mn - 1) * 100 : 0,
      mixed,
      ms,
      lm,
      pm,
      d: pm && lm && !mixed ? (lm.r / pm.r - 1) * 100 : 0,
      cv,
      nc,
    };
  });
  const nAll = rows.length;
  if (f === 'sp') rows = rows.filter((r) => r.sp >= 10 && !r.mixed);
  if (f === 'up') rows = rows.filter((r) => r.pm && !r.mixed && r.d > 1);
  if (f === 'dn') rows = rows.filter((r) => r.pm && !r.mixed && r.d < -1);
  if (f === 'not') rows = rows.filter((r) => r.nc < r.all.length);
  if (f === 'mix') rows = rows.filter((r) => r.mixed);
  if (q)
    rows = rows.filter((r) =>
      (r.code + ' ' + (GN[r.code] || '') + ' ' + r.its.map((x) => x.it.vals[3] + ' ' + x.it.vals[4]).join(' ')).toLowerCase().includes(q)
    );
  rows.sort((x, y) => y.a - x.a);
  R.mgRows = new Map(rows.map((r) => [r.k, r]));
  const ttl = gs ? grpTitle(gs) : 'All materials';
  const rng = (r) => {
    const lo = r.mn,
      hi = r.mx > r.mn ? r.mx : r.mn * 1.01 + 1,
      X = (v) => ((100 * (v - lo)) / (hi - lo)).toFixed(1);
    return `<div class="rng"><div class="ln"></div>${r.its.map((x) => `<span class="dot${r.its.length > 1 && x.r === r.mn ? ' lo' : r.its.length > 1 && x.r === r.mx ? ' hi' : ''}" style="left:${X(x.r)}%" title="${esc(x.it.vals[3] + ' · ' + x.it.vals[4])} · ${fmt2(x.r)} · qty ${fq(x.q)}"></span>`).join('')}<span class="avg" style="left:${X(r.avg)}%" title="average ${fmt2(r.avg)}"></span></div><div class="rlab"><span>${frt(r.mn)}</span>${r.its.length > 1 ? `<span${r.sp >= 10 ? ' style="color:#8A6D1F;font-weight:600"' : ''}>${spT(r)}</span><span>${frt(r.mx)}</span>` : ''}</div>`;
  };
  const ci = (r, fld) => {
    const v = r.cv(fld);
    return `<td class="c"><input data-mg="${esc(r.k)}" data-mf="${fld}" value="${esc(v || '')}" placeholder="${v === null ? 'mixed' : ''}" list="dl-${fld}" class="${v ? '' : 'miss'}" title="Typed here = all ${r.all.length} materials of this group"></td>`;
  };
  $('mr').innerHTML =
    `<div class="pkw1"><div class="pkt"><span class="seg" title="Level"><button class="on">Material group</button><button data-mlv="item">Material</button></span><button data-fxfit="mrg" title="Fit every column to its content">↔ Fit</button><b class="pkttl">${esc(ttl)}</b><span class="help">${nAll} groups</span><input id="mrQ" placeholder="Search group, material…" value="${esc(ST.mrQ || '')}">${[
      ['all', 'All'],
      ['sp', 'Spread ≥ 10%'],
      ['up', '▲ Up'],
      ['dn', '▼ Down'],
      ['not', 'Not coded'],
      ['mix', 'Mixed items'],
    ]
      .map(
        ([k, l]) =>
          `<button class="chip ${f === k ? 'on' : ''}" data-mrf="${k}"${k === 'mix' ? ' title="Groups whose materials are more than 5× apart in rate – different items under one group"' : ''}>${l}</button>`
      )
      .join('')}</div>${mrStrip(rows.length, nAll, 'groups')}
    <div class="pkg"><table class="t pkgt pkrt fxt" data-fx="mrg"><colgroup><col style="width:30px"><col><col style="width:62px"><col style="width:100px"><col style="width:112px"><col style="width:250px"><col style="width:96px"><col style="width:100px"><col style="width:96px"><col style="width:90px"><col style="width:120px"><col style="width:90px"><col style="width:84px"><col style="width:128px"><col style="width:100px"></colgroup>
    <thead><tr><th></th><th>Material group</th><th>Unit</th><th class="num">Materials</th><th class="num">Qty to date</th><th title="Each dot is one material's rate to date; the line is the group average">Rate range · ● material | average</th><th class="num">Average</th><th class="num">Latest</th><th title="Group rate per month">Trend</th><th class="num" title="Latest month's group rate vs the month before">vs prev.</th><th class="num">To date</th><th class="code">PKG</th><th class="code">MNL</th><th class="code">Cost element</th><th>Coded</th></tr></thead>
    <tbody>${
      rows
        .map((r) => {
          const o = op === r.k;
          return `<tr class="pkw2${o ? ' op' : ''}" data-mgo="${esc(r.k)}"><td class="tgc">${o ? '−' : '+'}</td><td><span class="wi"><b style="color:#2F5597">${esc(r.code)}</b> ${esc(GN[r.code] || '')}</span><span class="help wsv">${esc(grpTail(r.grp))}</span></td><td>${r.u ? `<span class="u" style="background:${unitCol(r.u)}">${esc(r.u)}</span>` : ''}</td><td class="num">${r.its.length}</td><td class="num">${fq(r.q)}</td><td>${rng(r)}</td><td class="num"><b>${frt(r.avg)}</b></td><td class="num">${r.lm ? `<span style="color:var(--navy);font-weight:700">${frt(r.lm.r)}</span><span class="help wsv">${PER[r.lm.p]}</span>` : '-'}</td><td>${r.mixed ? '<span class="help">mixed</span>' : spark(r.ms)}</td><td class="num" style="color:${r.pm ? (r.d > 1 ? '#9B2C2C' : r.d < -1 ? '#2F6B3A' : '#6b7280') : '#9ca3af'}">${r.pm ? (r.d > 0 ? '▲ ' : r.d < 0 ? '▼ ' : '') + Math.abs(r.d).toFixed(1) + '%' : '-'}</td><td class="num">${fmt(r.a)}</td>${ci(r, 'pkg')}${ci(r, 'mnl')}${ci(r, 'ce')}<td><span class="st ${r.nc === r.all.length ? 'Coded' : 'Not'}">${r.nc}/${r.all.length}</span></td></tr>${
            o
              ? `<tr class="pkex"><td></td><td colspan="14"><div class="pol">${r.its
                  .slice()
                  .sort((x, y) => x.r - y.r)
                  .map((x) => {
                    const d = (x.r / r.avg - 1) * 100;
                    return `<div class="pcard ${d < -1 ? 'lo' : d > 1 ? 'hi' : ''}"><span class="nm" dir="auto">${esc(x.it.vals[4])}</span><span class="r">${frt(x.r)}</span><small>${esc(x.it.vals[3])} · ${fq(x.q)} ${esc(r.u)} · ${fmtM(x.a)}</small><small>${d > 0 ? '+' : ''}${d.toFixed(1)}%</small></div>`;
                  })
                  .join('')}</div></td></tr>`
              : ''
          }`;
        })
        .join('') || '<tr><td colspan="15" class="help" style="padding:20px">Nothing matches.</td></tr>'
    }</tbody></table></div></div>`;
  fxScan($('mr'));
  const qi = $('mrQ');
  qi.oninput = () => {
    ST.mrQ = qi.value;
    const ps = qi.selectionStart;
    renderMRate();
    const n = $('mrQ');
    n.focus();
    n.setSelectionRange(ps, ps);
  };
}
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!$('mr').contains(t)) return;
  const lv = t.closest('[data-mlv]');
  if (lv) {
    ST.mrLv = lv.dataset.mlv;
    renderMRate();
    return;
  }
  const mo = t.closest('tr[data-mgo]');
  if (mo && !t.closest('input')) {
    ST.mgOpen = ST.mgOpen === mo.dataset.mgo ? null : mo.dataset.mgo;
    renderMRate();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!$('mr').contains(t) || t.dataset.mg === undefined) return;
  const r = R.mgRows && R.mgRows.get(t.dataset.mg);
  if (!r) return;
  const v = t.value.trim();
  setCRule('m:' + r.code, t.dataset.mf, v);
  change(
    r.all.map((it) => ({ t: 'item', bi: MATI, ii: it.ii, f: t.dataset.mf, v })),
    FN[t.dataset.mf] + ' ' + (v || '(empty)') + ' · group ' + r.code + ' (rule kept for new items)'
  );
  persist();
});
function renderMRate() {
  if ((ST.mrLv || 'grp') !== 'item') {
    renderMRateG();
    return;
  }
  const b = BK[MATI],
    gs = ST.grpSel[MATI] || '',
    q = (ST.mrQ || '').toLowerCase(),
    f = ST.mrF || 'all',
    last = R.rep > 0 ? R.rep : NM,
    op = ST.mrOpen;
  const its = b.items.filter((it) => it.inc !== 'No' && grpOk(it, gs));
  let rows = [];
  for (const it of its) {
    const ms = [];
    for (let p = 1; p <= last; p++) {
      const qq = it.q[p],
        a = it.p[p];
      if (qq > 1e-9 && a > 0) ms.push({ p, q: qq, a, r: a / qq });
    }
    if (!ms.length) continue;
    const rs = ms.map((m) => m.r),
      mn = Math.min(...rs),
      mx = Math.max(...rs),
      qs = ms.reduce((x, m) => x + m.q, 0),
      as = ms.reduce((x, m) => x + m.a, 0),
      lm = ms[ms.length - 1],
      pm = ms.length > 1 ? ms[ms.length - 2] : null;
    rows.push({
      it,
      ms,
      mn,
      mx,
      avg: as / qs,
      qs,
      lm,
      pm,
      d: pm ? (lm.r / pm.r - 1) * 100 : 0,
      sp: ms.length > 1 && mn > 0 ? (mx / mn - 1) * 100 : 0,
    });
  }
  const nAll = rows.length;
  if (f === 'sp') rows = rows.filter((r) => r.sp >= 10);
  if (f === 'up') rows = rows.filter((r) => r.pm && r.d > 1);
  if (f === 'dn') rows = rows.filter((r) => r.pm && r.d < -1);
  if (f === 'not') rows = rows.filter((r) => statusOf(r.it) !== 'Coded');
  if (q)
    rows = rows.filter((r) =>
      (r.it.vals.join(' ') + ' ' + (r.it.nameS || '') + ' ' + [r.it.pkg, r.it.mnl, r.it.ce].join(' ')).toLowerCase().includes(q)
    );
  rows.sort((x, y) => y.it.td - x.it.td);
  R.mrRows = rows;
  const shown = rows.slice(0, ST.mrAll ? rows.length : 300);
  const ttl = gs ? grpTitle(gs) : 'All materials';
  const rng = (r) => {
    const lo = r.mn,
      hi = r.mx > r.mn ? r.mx : r.mn * 1.01 + 1,
      X = (v) => ((100 * (v - lo)) / (hi - lo)).toFixed(1);
    return `<div class="rng"><div class="ln"></div>${r.ms.map((m) => `<span class="dot${r.ms.length > 1 && m.r === r.mn ? ' lo' : r.ms.length > 1 && m.r === r.mx ? ' hi' : ''}${m === r.lm ? ' cur' : ''}" style="left:${X(m.r)}%" title="${PER[m.p]} · ${fmt2(m.r)} · qty ${fq(m.q)}"></span>`).join('')}<span class="avg" style="left:${X(r.avg)}%" title="average ${fmt2(r.avg)}"></span></div><div class="rlab"><span>${frt(r.mn)}</span>${r.ms.length > 1 ? `<span${r.sp >= 10 ? ' style="color:#8A6D1F;font-weight:600"' : ''}>${spT(r)}</span><span>${frt(r.mx)}</span>` : ''}</div>`;
  };
  const ci = (it, fld) => {
    const v = it[fld] || '';
    return `<td class="c"><input data-mi="${it.ii}" data-mf="${fld}" value="${esc(v)}" list="dl-${fld}" class="${v ? '' : 'miss'}"></td>`;
  };
  $('mr').innerHTML =
    `<div class="pkw1"><div class="pkt"><span class="seg" title="Level"><button data-mlv="grp">Material group</button><button class="on">Material</button></span><button data-fxfit="mri" title="Fit every column to its content">↔ Fit</button><b class="pkttl">${esc(ttl)}</b><span class="help" title="Rate = amount ÷ quantity of the month (moving price), months up to ${esc(R.repLab)}">${nAll} materials</span><input id="mrQ" placeholder="Search material, description, name…" value="${esc(ST.mrQ || '')}">${[
      ['all', 'All'],
      ['sp', 'Spread ≥ 10%'],
      ['up', '▲ Up'],
      ['dn', '▼ Down'],
      ['not', 'Not coded'],
    ]
      .map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-mrf="${k}">${l}</button>`)
      .join(
        ''
      )}<span style="flex:1"></span><span class="pkfill">PKG <input id="mfPKG" list="dl-pkg"> MNL <input id="mfMNL" list="dl-mnl"> CE <input id="mfCE" list="dl-ce"> <button id="mfGo" title="Fill these codes on every material shown that has them empty">Fill empty</button></span></div>${mrStrip(rows.length, nAll, 'materials')}
    <div class="pkg"><table class="t pkgt pkrt fxt" data-fx="mri"><colgroup><col style="width:30px"><col style="width:110px"><col><col style="width:62px"><col style="width:112px"><col style="width:86px"><col style="width:250px"><col style="width:96px"><col style="width:100px"><col style="width:96px"><col style="width:96px"><col style="width:116px"><col style="width:90px"><col style="width:84px"><col style="width:128px"><col style="width:100px"></colgroup>
    <thead><tr><th></th><th>Material</th><th>Description</th><th>Unit</th><th class="num">Qty to date</th><th class="num">Months</th><th title="Each dot is one month's rate (moving price); ringed = latest month; the line is the average">Rate range · ● month | average</th><th class="num">Average</th><th class="num">Latest</th><th title="Rate per month">Trend</th><th class="num" title="Latest month's rate vs the month before it">vs prev.</th><th class="num">To date</th><th class="code">PKG</th><th class="code">MNL</th><th class="code">Cost element</th><th>Status</th></tr></thead>
    <tbody>${
      shown
        .map((r) => {
          const it = r.it,
            o = op === it.ii,
            s1 = statusOf(it);
          return `<tr class="pkw2${o ? ' op' : ''}" data-mo="${it.ii}"><td class="tgc">${o ? '−' : '+'}</td><td><b style="color:#2F5597">${esc(it.vals[3])}</b><span class="help wsv">${esc(grpTail(it.grp))}</span></td><td dir="auto" title="${esc(it.vals[4])}"><span class="wi">${esc(it.vals[4])}</span><span class="help wsv" dir="auto">${it.names ? esc(it.names[0][0]) + (it.names.length > 1 ? ' +' + (it.names.length - 1) : '') : ''}</span></td><td>${it.vals[5] ? `<span class="u" style="background:${unitCol(it.vals[5])}">${esc(it.vals[5])}</span>` : ''}</td><td class="num">${fq(r.qs)}</td><td class="num">${r.ms.length}</td><td>${rng(r)}</td><td class="num"><b>${frt(r.avg)}</b></td><td class="num"><span style="color:var(--navy);font-weight:700">${frt(r.lm.r)}</span><span class="help wsv">${PER[r.lm.p]}</span></td><td>${spark(r.ms)}</td><td class="num" style="color:${r.pm ? (r.d > 1 ? '#9B2C2C' : r.d < -1 ? '#2F6B3A' : '#6b7280') : '#9ca3af'}">${r.pm ? (r.d > 0 ? '▲ ' : r.d < 0 ? '▼ ' : '') + Math.abs(r.d).toFixed(1) + '%' : '-'}</td><td class="num">${fmt(it.td)}</td>${ci(it, 'pkg')}${ci(it, 'mnl')}${ci(it, 'ce')}<td><span class="st ${s1.split(' ')[0]}">${s1}</span></td></tr>${
            o
              ? `<tr class="pkex"><td></td><td colspan="15"><div class="pol">${r.ms
                  .map((m) => {
                    const d = (m.r / r.avg - 1) * 100;
                    return `<div class="pcard ${d < -1 ? 'lo' : d > 1 ? 'hi' : ''}" style="min-width:170px"><span class="nm"><b>${PER[m.p]}</b></span><span class="r">${frt(m.r)}</span><small>${fq(m.q)} ${esc(it.vals[5] || '')} · ${fmt(m.a)}</small><small>${d > 0 ? '+' : ''}${d.toFixed(1)}%</small></div>`;
                  })
                  .join('')}</div></td></tr>`
              : ''
          }`;
        })
        .join('') || `<tr><td colspan="15" class="help" style="padding:20px">Nothing matches.</td></tr>`
    }
    ${rows.length > shown.length ? `<tr><td colspan="15" style="padding:12px;text-align:center"><button id="mrMore">Show all ${rows.length} (the largest ${shown.length} are shown) – or narrow with a family / group on the left</button></td></tr>` : ''}</tbody></table></div></div>`;
  fxScan($('mr'));
  const qi = $('mrQ');
  qi.oninput = () => {
    ST.mrQ = qi.value;
    const ps = qi.selectionStart;
    renderMRate();
    const n = $('mrQ');
    n.focus();
    n.setSelectionRange(ps, ps);
  };
}
// Items and its CJI3 lines: always the bucket you are coding
document.addEventListener('click', (e) => {
  const cv = e.target.closest('[data-cv]');
  if (!cv) return;
  const v = cv.dataset.cv;
  if (v === 'subpk') {
    ST.tab = 'sub';
    ST.sub = 'pkg';
    ST.pkView = ST.pkView || 'alloc';
    ST.bk = SUBI;
    sel.clear();
    render();
    return;
  }
  if (v === 'subpo') {
    ST.tab = 'sub';
    ST.sub = 'po';
    ST.bk = SUBI;
    sel.clear();
    render();
    $('wrap').scrollTop = 0;
    return;
  }
  if (v === ST.tab) return;
  if (v === 'mrate') ST.bk = MATI;
  if (ST.bk < 0 && v !== 'cod' && v !== 'lines') ST.bk = Math.max(0, MATI); // All buckets keeps both its tabs (Items · SAP lines)
  XB.clear();
  ST.tab = v;
  sel.clear();
  render();
});
document.addEventListener('click', (e) => {
  const t = e.target;
  const sw = t.closest('[data-mr]');
  if (sw) {
    ST.tab = sw.dataset.mr === '1' ? 'mrate' : 'cod';
    ST.bk = MATI;
    render();
    return;
  }
  if (!$('mr').contains(t)) return;
  const fx = t.closest('[data-mrx]');
  if (fx) {
    if (fx.dataset.mrx !== 'f') ST.mrQ = '';
    if (fx.dataset.mrx !== 'q') ST.mrF = 'all';
    renderMRate();
    return;
  }
  const fl = t.closest('[data-mrf]');
  if (fl) {
    ST.mrF = fl.dataset.mrf;
    renderMRate();
    return;
  }
  if (t.id === 'mrMore') {
    ST.mrAll = true;
    renderMRate();
    return;
  }
  if (t.id === 'mfGo') {
    const v = { pkg: $('mfPKG').value.trim(), mnl: $('mfMNL').value.trim(), ce: $('mfCE').value.trim() },
      ch = [];
    (R.mrRows || []).forEach((r) =>
      Object.entries(v).forEach(([fl2, x]) => {
        if (x && !r.it[fl2]) ch.push({ t: 'item', bi: MATI, ii: r.it.ii, f: fl2, v: x });
      })
    );
    if (ch.length) change(ch, 'Filled empty codes on materials');
    else toast('Nothing to fill – type a code, and only empty cells are filled');
    return;
  }
  const mo = t.closest('tr[data-mo]');
  if (mo && !t.closest('input')) {
    const ii = +mo.dataset.mo;
    ST.mrOpen = ST.mrOpen === ii ? null : ii;
    renderMRate();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!$('mr').contains(t) || t.dataset.mi === undefined) return;
  const it = BK[MATI].items[+t.dataset.mi];
  change(
    [{ t: 'item', bi: MATI, ii: +t.dataset.mi, f: t.dataset.mf, v: t.value.trim() }],
    FN[t.dataset.mf] + ' ' + (t.value.trim() || '(empty)') + ' · ' + it.vals[3]
  );
});
// steps preview, design A (owner, 16 Dec 2026): what is filtered on Check rates – the search and the Show chip – in the red strip
function mrStrip(n, all, w) {
  if (!SUI) return '';
  const f = ST.mrF || 'all',
    q = ST.mrQ || '',
    lab = { sp: 'Spread ≥ 10%', up: '▲ Up', dn: '▼ Down', not: 'Not coded', mix: 'Mixed items' }[f];
  if (!q && !lab) return '';
  const chip = (k, l) =>
    `<span class="fch" dir="auto">${esc(l)}<button data-mrx="${k}" aria-label="Remove the filter ${esc(l)}" title="Remove this filter">✕</button></span>`;
  return `<div class="fstrip" role="status"><span class="ft" aria-hidden="true">⏷</span><b class="fl">Filtered</b><span class="fm">${n.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} ${w} shown</span>${q ? chip('q', `Search = “${q}”`) : ''}${lab ? chip('f', 'Show = ' + lab) : ''}<span class="sp"></span><button class="fclr" data-mrx="all" title="Show every row again">✕ Clear all filters</button></div>`;
}
