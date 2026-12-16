// =====================================================================================  CJI3 summary (steps preview · Project overall step 2)
// Owner, 16 Dec 2026: mock-up B "with full details, you can resize more" – the whole CJI3 on one page, before Split: is the pull
// complete, the cost per posting month, by bucket (Sub. deductions on a row of their own, not netted), the top cost elements and WBS
// elements, the document types, and the lines worth a look. Calm (design A): white cards, #F3F5F8 table heads, soft lines, one colour
// per bucket, red only for an error, gold only for the cut month. Every figure comes from the engine (META.dlog.c3, src/datalog.js);
// the page only shows them – and shows that every list adds up to the CJI3 cost (difference 0).
const CSUM_TOP = 6; // rows of a top list before "n more"
// what a document type is (SAP standard; SC and ZY are this company's: subcontract invoice, accrual reversal)
const CSUM_TY = {
  SC: 'subcontract',
  WA: 'goods issue',
  WE: 'goods receipt',
  SA: 'G/L posting',
  KR: 'vendor invoice',
  KG: 'vendor credit memo',
  KZ: 'vendor payment',
  SK: 'cash',
  ZY: 'accrual reversal',
  RV: 'billing',
  DR: 'customer invoice',
  AF: 'depreciation',
  AB: 'clearing',
  RE: 'invoice receipt',
  '(blank)': 'CO settlement',
};
const csumOk = (v) => Math.abs(v) < 0.005;
const csumDiff = (v) => (csumOk(v) ? '0.00' : fmt2(v));
// the checks of the pull, from the engine's figures (a failed one reads red)
function csumChecks(c3) {
  const cut = String(ST.cut),
    cutYm = cut.slice(0, 7),
    ms = c3.mon.map((m) => m[0]).filter((m) => /^\d{4}-\d\d$/.test(m)),
    first = ms[0] || cutYm,
    want = [];
  for (let m = first; m <= cutYm; ) {
    want.push(m);
    let y = +m.slice(0, 4),
      k = +m.slice(5, 7) + 1;
    if (k > 12) {
      k = 1;
      y++;
    }
    m = y + '-' + String(k).padStart(2, '0');
  }
  const have = want.filter((m) => ms.includes(m)).length,
    V = cjCov(),
    last = V.last || '',
    sap = META.grand == null ? null : r2(META.grand - META.sum),
    twice = (META.dupes || 0) + (META.cjiConflictN || 0),
    um = mapUnmapped();
  return {
    want,
    first: V.first,
    last,
    sap,
    list: [
      [have === want.length, have + ' of ' + want.length + ' months', 'every month from the first line to the cut month', 'dcov'],
      [
        last >= cut,
        last >= cut ? 'ends on the cut date' : 'ends ' + dLong(last) + ' – before the cut date',
        'the last posting date in CJI3 is the cut date ' + dLong(cut),
        'dcov',
      ],
      [
        sap === null || csumOk(sap),
        sap === null ? 'no SAP grand total in the file' : '= SAP grand total',
        'the lines add up to the grand-total row SAP put at the bottom of CJI3',
        'chk',
      ],
      [!twice, twice ? plural(twice, 'line') + ' read twice' : 'no line read twice', 'the same document + row + year counted once', 'chk'],
      [!um, um ? plural(um, 'line') + ' without a bucket' : 'every line has a bucket', 'the rules put every CJI3 line in a bucket', 'uml'],
    ],
  };
}
// a list as a table: top rows, "n more", the total (it must be the CJI3 cost)
function csumTable(rows, o) {
  const top = rows.slice(0, o.top || rows.length),
    rest = rows.slice(top.length),
    sum = (a) => a.reduce((t, x) => t + x[3], 0),
    ln = (a) => a.reduce((t, x) => t + x[2], 0),
    tot = r2(sum(rows)),
    d = r2(tot - o.cost);
  const w = o.w || ['26%', '', '62px', '96px'];
  let h = `<table class="csmt"><colgroup>${w
    .concat(o.share ? ['52px'] : [])
    .map((x) => `<col${x ? ` style="width:${x}"` : ''}>`)
    .join(
      ''
    )}</colgroup><thead><tr><th>${esc(o.k)}</th><th>${esc(o.n)}</th><th class="n">Lines</th><th class="n">LE</th>${o.share ? '<th class="n">Share</th>' : ''}</tr></thead><tbody>`;
  top.forEach((x) => {
    const nm = o.name ? o.name(x) : x[1];
    h += `<tr${o.cls ? ` class="${o.cls(x)}"` : ''}><td class="k" title="${esc(o.tip ? o.tip(x) : x[0])}">${o.key ? o.key(x) : esc(x[0])}</td><td class="nm" title="${esc(nm)}" dir="auto">${esc(nm)}</td><td class="n">${x[2].toLocaleString('en-US')}</td><td class="n">${fmt(x[3])}</td>${o.share ? `<td class="n s">${o.cost ? ((100 * x[3]) / o.cost).toFixed(1) : 0}%</td>` : ''}</tr>`;
  });
  if (rest.length)
    h += `<tr class="mr"><td colspan="2" title="${esc(
      rest
        .slice(0, 40)
        .map((x) => x[0] + (x[1] ? ' ' + x[1] : ''))
        .join(' · ') + (rest.length > 40 ? ' …' : '')
    )}">${rest.length.toLocaleString('en-US')} more ${esc(o.more)}</td><td class="n">${ln(rest).toLocaleString('en-US')}</td><td class="n">${fmt(sum(rest))}</td>${o.share ? `<td class="n s">${o.cost ? ((100 * sum(rest)) / o.cost).toFixed(1) : 0}%</td>` : ''}</tr>`;
  h += `</tbody><tfoot><tr><td colspan="2">Total <span class="tie${csumOk(d) ? '' : ' bad'}" title="the CJI3 cost ${esc(fmt2(o.cost))} − this total">${csumOk(d) ? '= CJI3 ✓' : 'difference ' + esc(fmt2(d))}</span></td><td class="n">${ln(rows).toLocaleString('en-US')}</td><td class="n">${fmt(tot)}</td>${o.share ? '<td class="n s">100%</td>' : ''}</tr></tfoot></table>`;
  return { h, d };
}
function stpCsum() {
  const c3 = META.dlog && META.dlog.c3;
  if (!c3)
    return `<div class="stp" id="csum"><section class="cscd csno"><h3>CJI3 summary</h3><p class="help">This register was built before the CJI3 summary existed – update it once (any SAP file, or rebuild) and the summary shows here. The CJI3 coverage and the checks are on the next tabs.</p><button class="cslk" data-mgo="dcov">CJI3 coverage ›</button></section></div>`;
  const cost = META.cost,
    K = csumChecks(c3),
    allOk = K.list.every((x) => x[0]),
    cutYm = String(ST.cut).slice(0, 7),
    nf = (v) => v.toLocaleString('en-US');
  // ---- 1 is the pull complete
  const bad = K.list.filter((x) => !x[0]).length,
    status = `<section class="csst${allOk ? '' : ' no'}"><span class="ic" aria-hidden="true">${allOk ? '✓' : '!'}</span><h3>${allOk ? 'Complete and ties to SAP' : 'This CJI3 needs a look – ' + plural(bad, 'check')}</h3><ul>${K.list
      .map(
        ([ok, t, tip, go]) =>
          `<li class="${ok ? 'ok' : 'bad'}"><button class="csck" data-mgo="${esc(go)}" title="${esc(tip)}">${esc(t)}</button></li>`
      )
      .join('')}</ul><button class="cslk" data-mgo="chk">All checks ›</button></section>`;
  // ---- 2 the figures
  const rev = c3.rev,
    sapOk = K.sap === null || csumOk(K.sap),
    kp = (l, v, s, cls, tip) =>
      `<div${tip ? ` title="${esc(tip)}"` : ''}><span>${esc(l)}</span><b class="${cls || ''}">${v}</b><em>${s}</em></div>`,
    kpis = `<section class="cskp">${kp('CJI3 cost', fmt(cost), 'LE', '', 'every CJI3 line whose GL does not start with 4 – ' + fmt2(cost))}${kp(
      'Lines in CJI3',
      nf(c3.n + rev[0]),
      nf(c3.n) + ' cost · ' + nf(rev[0]) + ' revenue'
    )}${kp('Months covered', nf(K.want.filter((m) => c3.mon.some((x) => x[0] === m)).length) + ' of ' + nf(K.want.length), esc(K.first ? dShort(K.first) + ' – ' + dLong(K.last) : '–'))}${kp(
      'Revenue kept out',
      fmt(Math.abs(rev[1])),
      nf(rev[0]) + ' lines',
      '',
      'client invoices (GL starting with 4) – set apart, never netted against the cost'
    )}${kp(
      'vs SAP grand total',
      K.sap === null ? '–' : csumDiff(K.sap) + (sapOk ? ' <small>✓</small>' : ''),
      'file total ' + fmt(META.sum),
      sapOk ? 'g' : 'r',
      'cost ' +
        fmt2(cost) +
        ' + revenue ' +
        fmt2(rev[1]) +
        ' = the CJI3 file total ' +
        fmt2(META.sum) +
        (META.grand == null ? '' : ' · SAP grand total ' + fmt2(META.grand))
    )}</section>`;
  // ---- 3 cost per posting month (gold = the cut month)
  const mon = c3.mon.filter((m) => /^\d{4}-\d\d$/.test(m[0])),
    mx = Math.max(1, ...mon.map((m) => m[3])),
    many = mon.length > 12,
    ci = mon.findIndex((z) => z[0] === cutYm),
    zy = c3.zy,
    aftN = mon.filter((m) => m[0] > cutYm).reduce((t, m) => t + m[2], 0),
    aftA = mon.filter((m) => m[0] > cutYm).reduce((t, m) => t + m[3], 0),
    worth = `<div class="cswl"><h4>Worth a look · not errors</h4><ul>
<li><button class="csck" data-mgo="dcov" title="cost lines with an amount below 0 – credit notes, returns, reversals, deductions (CJI3 coverage › Cost credit)">${esc(plural(c3.neg[0], 'credit line'))}</button><span>${fmt(c3.neg[1])}</span></li>
<li><button class="csck" data-mgo="chk" title="ZY accrual reversals take the bucket of their equal-and-opposite line (Checks)">${esc(plural(zy[0], 'reversal'))} (ZY)</button><span class="${zy[1] < zy[0] ? 'bad' : ''}">${zy[0] ? (zy[1] >= zy[0] ? 'all paired' : zy[1] + ' of ' + zy[0] + ' paired') : '–'}</span></li>
${aftN ? `<li><button class="csck" data-mgo="dcov" title="CJI3 lines posted after the cut date ${esc(dLong(String(ST.cut)))} – in the register as Pending (the pale bars)">${esc(plural(aftN, 'line'))} after the cut</button><span>${fmt(aftA)}</span></li>` : ''}
<li><button class="csck" data-mgo="dcov" title="lines with an amount of 0 – they change nothing">${esc(plural(c3.zero, 'line'))} with amount 0</button><span>no effect</span></li></ul></div>`;
  // ---- 4 cost by bucket – in the order of Split's 5 parts, Sub. deductions on a row of its own
  const ord = STP_PARTS.flatMap((p) => p.b),
    bk = c3.bk.slice().sort((a, b) => {
      const r = (x) => (x[0] === 'Unclassified' ? 99 : x[0] === 'Client deductions' ? 98 : ord.includes(x[0]) ? ord.indexOf(x[0]) : 50);
      return r(a) - r(b) || Math.abs(b[3]) - Math.abs(a[3]);
    }),
    col = (id) => {
      const i = BK.findIndex((b) => b.id === id);
      return id === 'Client deductions' ? '#9CA3AF' : i >= 0 ? bkColor(i) : '#CBD2DC';
    },
    pos = bk.filter((x) => x[3] > 0 && x[0] !== 'Unclassified'),
    bar = `<div class="csbar" aria-hidden="true">${pos.map((x) => `<i style="flex:${x[3]};background:${col(x[0])}" title="${esc(bkName(x[0]))} ${esc(fmt(x[3]))}"></i>`).join('')}</div>`,
    B = csumTable(bk, {
      w: ['126px', '', '62px', '86px'],
      k: 'Bucket',
      n: 'Part',
      cost,
      share: 1,
      key: (x) =>
        `<i class="sw" style="background:${col(x[0])}"></i>${esc(x[0] === 'Unclassified' ? 'No bucket' : STP_TABN[x[0]] || bkName(x[0]))}`,
      tip: (x) =>
        x[0] === 'Client deductions'
          ? 'Client deductions – CJI3 lines kept with the revenue (Adjust can count them as cost)'
          : x[0] === 'Unclassified'
            ? 'CJI3 lines no rule puts in a bucket – Split › Unmapped lines'
            : x[0] === 'Subcontractor deductions'
              ? 'Subcontractor deductions (part Subcontractors) – on a row of their own, not netted against Subcontractor'
              : bkName(x[0]),
      name: (x) =>
        x[0] === 'Subcontractor deductions'
          ? 'own row'
          : x[0] === 'Client deductions'
            ? 'with the revenue'
            : (STP_PARTS.find((p) => p.b.includes(x[0])) || { n: '' }).n,
      cls: (x) => (x[0] === 'Unclassified' ? 'bad' : ''),
    }),
    // ---- 5 the details: top cost elements, top WBS elements, document types
    CE = csumTable(c3.ce, { w: ['78px', '', '62px', '92px'], k: 'GL', n: 'Cost element', cost, top: CSUM_TOP, more: 'cost elements' }),
    WN = META.wbsNames || {},
    WB = csumTable(c3.wbs, {
      w: ['150px', '', '62px', '92px'],
      k: 'WBS element',
      n: 'Name',
      cost,
      top: CSUM_TOP,
      more: 'WBS elements',
      name: (x) => WN[x[0]] || x[1],
    }),
    TY = csumTable(c3.ty, { w: ['58px', '', '62px', '92px'], k: 'Type', n: 'What it is', cost, name: (x) => CSUM_TY[x[0]] || '' }),
    M = r2(mon.reduce((t, m) => t + m[3], 0) - cost);
  // ---- the month chart, stacked by bucket (design from the old tool: one colour per bucket, the cut month in gold, click → coverage)
  const bkOrd = bk
      .filter((x) => x[0] !== 'Unclassified' && x[0] !== 'Client deductions')
      .map((x) => x[0])
      .concat(['Unclassified']),
    mtot = (m) => bkOrd.reduce((t, b) => t + Math.max(0, (c3.mb[m[0]] || {})[b] || 0), 0),
    mxs = Math.max(1, ...mon.map(mtot)),
    stack = `<div class="csch" role="img" aria-label="CJI3 cost per posting month, stacked by bucket – the cut month in gold">${mon
      .map((m, i) => {
        const cut = m[0] === cutYm,
          aft = m[0] > cutYm,
          t = mtot(m),
          segs = bkOrd
            .map((b) => [b, Math.max(0, (c3.mb[m[0]] || {})[b] || 0)])
            .filter((z) => z[1] > 0)
            .map(
              ([b, v]) =>
                `<i style="height:${((100 * v) / (t || 1)).toFixed(2)}%;background:${col(b)}" title="${esc(bkName(b))} ${esc(fmt(v))}"></i>`
            )
            .join('');
        return `<button class="${cut ? 'cut' : aft ? 'aft' : ''}" data-mgo="dcov" title="${esc(ymLbl(m[0]))} · ${esc(fmt(m[3]))} · ${esc(plural(m[2], 'cost line'))}${aft ? ' · after the cut date (Pending)' : ''} – open CJI3 coverage"><span class="v">${many && !cut ? '' : esc(fmtM(m[3]))}</span><span class="stk" style="height:${Math.max(1.5, (100 * t) / mxs).toFixed(1)}%">${segs}</span><span class="x">${i === 0 || cut || !many ? esc(ymLbl(m[0])) : m[0].endsWith('-01') ? esc(ymLbl(m[0])) : ''}</span>${cut ? '<span class="c">cut month</span>' : ''}</button>`;
      })
      .join('')}</div><div class="csleg">${bkOrd
      .filter((b) => mon.some((m) => ((c3.mb[m[0]] || {})[b] || 0) > 0))
      .map(
        (b) =>
          `<span><i class="sw" style="background:${col(b)}"></i>${esc(b === 'Unclassified' ? 'No bucket' : STP_TABN[b] || bkName(b))}</span>`
      )
      .join('')}</div>`,
    // the bucket chips (click → that bucket's postings)
    chips = `<div class="cschip"><span>Open a bucket:</span>${pos
      .map((x) => {
        const bi = BK.findIndex((b) => b.id === x[0]),
          c = col(x[0]);
        return `<button data-mgo="${bi >= 0 ? 'bk:' + bi : 'split'}" style="--c:${c}" title="${esc(bkName(x[0]))} – open its postings"><b>${esc((STP_TABN[x[0]] || bkName(x[0])).slice(0, 1))}</b>${esc(STP_TABN[x[0]] || bkName(x[0]))} · ${esc(Math.round((100 * x[3]) / (cost || 1)) + '%')}</button>`;
      })
      .join('')}</div>`,
    // cumulative cost (the months up to the cut month; pale after it)
    cum = (() => {
      let t = 0;
      const pts = mon.map((m) => (t += m[3])),
        W = 300,
        H = 130,
        top = Math.max(1, t),
        xy = pts.map((v, i) => [10 + (mon.length < 2 ? 140 : (i * (W - 20)) / (mon.length - 1)), H - 8 - (v / top) * (H - 22)]);
      return `<svg class="cscu" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative CJI3 cost"><polyline fill="none" stroke="#2E7D32" stroke-width="2.4" vector-effect="non-scaling-stroke" points="${xy.map((z) => z.join(',')).join(' ')}"/></svg><div class="cscx"><span>${esc(mon[0] ? ymLbl(mon[0][0]) : '')}</span><b>${esc(fmt(t))}</b><span>${esc(mon.length ? ymLbl(mon[mon.length - 1][0]) : '')}</span></div>`;
    })();
  const card = (t, sub, go, gl, body, cls) =>
    `<section class="cscd${cls ? ' ' + cls : ''}"><div class="hd"><h3>${esc(t)}</h3>${sub ? `<small>${sub}</small>` : ''}${go ? `<button class="cslk" data-mgo="${esc(go)}">${esc(gl)} ›</button>` : ''}</div>${body}</section>`;
  const ties = [
      ['months', M],
      ['buckets', B.d],
      ['document types', TY.d],
      ['cost elements', CE.d],
      ['WBS elements', WB.d],
    ],
    tieOk = ties.every(([, d]) => csumOk(d)) && sapOk;
  const tie = `<p class="cstie${tieOk ? '' : ' bad'}" title="every list on this page adds up to the CJI3 cost ${esc(fmt2(cost))} – the difference of each; cost + revenue = the CJI3 file total = the SAP grand total"><b>Ties to CJI3 ${esc(fmt2(cost))}</b> ${ties
    .map(([l, d]) => `${esc(l)} <span class="${csumOk(d) ? 'ok' : 'bad'}">${esc(csumDiff(d))}${csumOk(d) ? ' ✓' : ''}</span>`)
    .join(
      ' · '
    )} · cost + revenue = SAP grand total <span class="${sapOk ? 'ok' : 'bad'}">${K.sap === null ? '–' : esc(csumDiff(K.sap)) + (sapOk ? ' ✓' : '')}</span></p>`;
  return `<div class="stp" id="csum">${kpis}${chips}
<div class="csr1">${card('Cost per posting month', 'stacked by bucket · click a bar for the coverage', 'dcov', 'CJI3 coverage', stack + worth, 'csmo')}</div>
<div class="csr3">${card('Top cost elements', plural(c3.ce.length, 'GL'), 'gl', 'GL · WBS', CE.h)}${card('Document types', plural(c3.ty.length, 'type'), 'rules:d', 'Type rules', TY.h)}${card('Cumulative cost', '', '', '', cum)}</div>
<div class="csr4">${card('Top WBS elements', plural(c3.wbs.length, 'WBS element'), 'wbsv', 'WBS view', WB.h)}${card('Cost by bucket', 'share of the CJI3 cost', 'split', 'Split & buckets', bar + B.h, 'csbk')}</div>
${status}
${tie}</div>`;
}
if (SUI) {
  const st = document.createElement('style');
  st.textContent = `#csum{max-width:none;padding:6px 18px 6px;display:flex;flex-direction:column;gap:7px;color:#1D2433;font-variant-numeric:tabular-nums;font-size:12.5px}
#csum h3{margin:0;font-size:13px;font-weight:650;color:#1D2433;white-space:nowrap}
#csum .cslk{background:none;border:0;padding:2px 4px;color:#2F5597;font:600 12px inherit;cursor:pointer;white-space:nowrap;min-height:24px}#csum .cslk:hover{text-decoration:underline}
#csum .csck{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left;min-height:17px}#csum .csck:hover{text-decoration:underline}
#csum .csst{display:flex;align-items:center;gap:12px;padding:5px 12px;border-radius:8px;background:#F3F8F0;border:1px solid #E1EDDA}
#csum .csst.no{background:#fff;border-color:#E3E7EE}
#csum .csst .ic{flex:none;width:22px;height:22px;border-radius:50%;background:#2E7D32;color:#fff;font-weight:700;font-size:12px;display:inline-flex;align-items:center;justify-content:center}#csum .csst.no .ic{background:#B42318}
#csum .csst h3{font-size:14px}
#csum .csst ul{display:flex;flex-wrap:wrap;gap:0 14px;list-style:none;margin:0;padding:0;flex:1;min-width:0;color:#4B5563}
#csum .csst li{white-space:nowrap}#csum .csst li::before{content:'✓';color:#2E7D32;font-weight:700;margin-right:4px}#csum .csst li.bad{color:#B42318;font-weight:650}#csum .csst li.bad::before{content:'✕';color:#B42318}
#csum .cskp{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));background:#fff;border:1px solid #E3E7EE;border-radius:8px}
#csum .cskp>div{padding:4px 12px 5px;border-left:1px solid #EEF1F5;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px}#csum .cskp>div:first-child{border-left:0}
#csum .cskp span{flex-basis:100%;font-size:11px;line-height:15px;color:#5B6472;font-weight:600;white-space:nowrap}
#csum .cskp b{font-size:16px;line-height:21px;font-weight:650;white-space:nowrap}#csum .cskp b.g small{color:#2E7D32;font-size:13px}#csum .cskp b.r{color:#B42318}
#csum .cskp em{flex:1;min-width:0;font-style:normal;font-size:11px;color:#6B7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#csum .csr1{display:block}
#csum .csr4{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
#csum .csr2{display:grid;grid-template-columns:minmax(0,.78fr) minmax(0,1.3fr) minmax(0,.98fr);gap:8px}
#csum .csr3{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.85fr) minmax(0,.85fr);gap:8px}
#csum .cscd{background:#fff;border:1px solid #E3E7EE;border-radius:8px;padding:6px 12px 6px;min-width:0;display:flex;flex-direction:column}
#csum .cscd .hd{display:flex;align-items:baseline;gap:8px;margin-bottom:2px;min-width:0}#csum .cscd .hd small{font-size:11.5px;color:#6B7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#csum .cscd .hd .cslk{margin-left:auto}
#csum .csch{display:flex;align-items:stretch;gap:6px;flex:1;min-height:150px;max-height:260px;padding:0 4px;border-bottom:1px solid #D5DBE4;margin:0 0 40px}
#csum .csch>div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative;min-width:0}
#csum .csch i{display:block;width:min(52px,70%);background:#B4BFCE;border-radius:3px 3px 0 0}#csum .csch .cut i{background:#BF8F00}#csum .csch .aft i{background:#DDE3EB}
#csum .csch .v{font-size:11px;color:#4B5563;margin-bottom:2px;white-space:nowrap}#csum .csch .cut .v,#csum .csch .cut .x{font-weight:700;color:#1D2433}
#csum .csch .x{position:absolute;top:100%;margin-top:3px;font-size:10.5px;color:#4B5563;white-space:nowrap}
#csum .csch .c{position:absolute;top:100%;margin-top:16px;font-size:10.5px;color:#8A6A00;font-weight:650;white-space:nowrap}
#csum .cswl{border-top:1px solid #EEF1F5;padding-top:4px;margin-top:auto}
#csum .cswl h4{margin:0 0 1px;font-size:11.5px;color:#5B6472;font-weight:650}
#csum .cswl ul{list-style:none;margin:0;padding:0}#csum .cswl li{display:flex;align-items:center;gap:8px;line-height:17px}#csum .cswl li::before{content:'';width:5px;height:5px;border-radius:50%;background:#9CA3AF;flex:none}
#csum .cswl li span{margin-left:auto;color:#5B6472;white-space:nowrap}#csum .cswl li span.bad{color:#B42318;font-weight:650}
#csum .csbar{display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px;margin:2px 0 6px}#csum .csbar i{display:block;min-width:3px}
#csum table.csmt{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11.5px}
#csum table.csmt th{background:#F3F5F8;color:#4B5563;font-weight:600;font-size:11px;text-align:left;padding:2px 6px;border-bottom:1px solid #E3E7ED;white-space:nowrap}
#csum table.csmt td{padding:0 6px!important;height:17px;line-height:17px;border-bottom:1px solid #F0F2F6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#csum table.csmt .n{text-align:right}#csum table.csmt td.s{color:#6B7280}#csum table.csmt td.nm{color:#4B5563}
#csum table.csmt tr.mr td{color:#6B7280;font-style:italic}
#csum table.csmt tfoot td{font-weight:700;border-top:1px solid #C9D1DC;border-bottom:0;background:#FAFBFC}
#csum table.csmt .tie{font-weight:600;color:#2E7D32;margin-left:6px;font-size:11px}#csum table.csmt .tie.bad,#csum table.csmt tr.bad td{color:#B42318}
#csum table.csmt i.sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:7px;vertical-align:0}
#csum .stdneg,#csum td.stdneg{color:inherit!important}
#csum .cstie{margin:0;font-size:11.5px;color:#5B6472}#csum .cstie b{color:#1D2433;margin-right:6px}#csum .cstie .ok{color:#2E7D32;font-weight:650}#csum .cstie .bad{color:#B42318;font-weight:700}
#csum .csno{max-width:640px;gap:8px;padding:16px 18px}
#csum .cskp>div{border-top:3px solid var(--kc,#B4BFCE)}#csum .cskp>div:nth-child(1){--kc:#1F3A5F}#csum .cskp>div:nth-child(2){--kc:#2F6FA8}#csum .cskp>div:nth-child(3){--kc:#2A8579}#csum .cskp>div:nth-child(4){--kc:#9AA5B4}#csum .cskp>div:nth-child(5){--kc:#2E7D32}
#csum .cschip{display:flex;flex-wrap:wrap;gap:6px;align-items:center}#csum .cschip>span{color:#5B6472;font-weight:600;font-size:11.5px}
#csum .cschip button{display:inline-flex;align-items:center;gap:6px;border:1px solid color-mix(in srgb,var(--c) 35%,#fff);background:color-mix(in srgb,var(--c) 10%,#fff);color:var(--c);border-radius:14px;padding:2px 10px 2px 3px;font:600 12px inherit;cursor:pointer;min-height:24px}#csum .cschip button:hover{background:color-mix(in srgb,var(--c) 22%,#fff)}
#csum .cschip button b{width:18px;height:18px;border-radius:50%;background:var(--c);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10.5px}
#csum .csch>button{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative;min-width:0;background:none;border:0;padding:0;cursor:pointer}
#csum .csch>button .stk{display:flex;flex-direction:column-reverse;width:min(54px,70%);border-radius:3px 3px 0 0;overflow:hidden}#csum .csch>button .stk i{display:block;width:100%}
#csum .csch>button .v{font-size:11px;color:#4B5563;margin-bottom:2px;white-space:nowrap}#csum .csch>button.cut .stk{outline:2px solid #BF8F00}#csum .csch>button.aft .stk{opacity:.4}
#csum .csch>button .x{position:absolute;top:100%;margin-top:3px;font-size:10.5px;color:#4B5563;white-space:nowrap}#csum .csch>button .c{position:absolute;top:100%;margin-top:16px;font-size:10.5px;color:#8A6A00;font-weight:650;white-space:nowrap}
#csum .csch>button:hover .stk{filter:brightness(.93)}
#csum .csleg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:11px;color:#4B5563;margin:0 0 8px}#csum .csleg i.sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px}
#csum .cscu{width:100%;height:130px;display:block;border-bottom:1px solid #D5DBE4}#csum .cscx{display:flex;justify-content:space-between;font-size:11px;color:#5B6472;padding-top:3px}#csum .cscx b{color:#1D2433}
@media (max-width:1280px){#csum .csr2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#csum .csr2>.cscd:last-child{grid-column:1/-1}#csum .cskp{grid-template-columns:repeat(3,minmax(0,1fr))}}`;
  document.head.appendChild(st);
}
