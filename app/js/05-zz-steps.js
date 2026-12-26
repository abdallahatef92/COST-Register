// =====================================================================================  steps preview (test link /steps/): the month as 6 steps
// Files › Split › Adjust › Code › Reports › Export (owner, 12 Dec 2026). Only when SUI (00-steps-flag.js) – the live Tool never runs this.
// The pages behind each step are the Tool's own; new here: the Files page (CJI3 = the main file, 4 detail files that explain parts
// of it), the Split page (CJI3 in 5 parts, revenue apart) and the Export page.
// the 5 parts of CJI3 and the Tool's buckets in each (owner: labour – subcontractor labour is in Subcontractor, casual labour in G&A;
// Internal orders settlement = the 5 order types, today 3 buckets: Equipment / fuel · Fleet / transportation · House rent)
const STP_PARTS = [
  { n: 'Materials', c: '#2F5DA8', b: ['Material'], f: 'MB52' },
  { n: 'Subcontractors', c: '#6B4FA0', b: ['Subcontractor', 'Subcontractor deductions'], f: 'ZSCPRG01 · ZSCD04' },
  { n: 'G&A / Finance', c: '#2F7D55', b: ['G&A', 'Labor', 'Other direct cost'], f: '' },
  { n: 'Assets', c: '#A8641F', b: ['Asset depreciation'], f: '' },
  { n: 'Internal orders', c: '#1F7385', b: ['Equipment / fuel', 'Fleet / transportation', 'House rent'], f: 'ZINTC1' },
];
const STP_SUBN = {
  Labor: 'Labor',
  'Other direct cost': 'Other direct cost',
  'Subcontractor deductions': 'Subcontractor deductions',
};
// the steps in place of the modules: Files (the Data pages) · Split · Adjust · Code (+ the mapping rules and codes) · Reports (Actual,
// Client invoices, Budget, Forecast) · Export
function stepsMods() {
  if (!SUI) return;
  const by = Object.fromEntries(MODS.map((m) => [m.k, m]));
  by.data.n = 'Files';
  by.data.g[0][1].unshift(['files', 'Files', '◎', 'CJI3 is the main file – 4 detail files explain parts of it']);
  // Project overall step 2 opens on the CJI3 summary (owner, 16 Dec 2026 – 05-zz-steps-csum.js), before CJI3 coverage
  const dc = by.data.g[0][1].findIndex(([go]) => go === 'dcov');
  by.data.g[0][1].splice(dc < 0 ? 1 : dc, 0, [
    'csum',
    'CJI3 summary',
    '▤',
    'the whole CJI3 on one page – complete?, cost by month, bucket, cost element, WBS element and document type',
  ]);
  by.data.g[0][1].push([
    'cmp',
    'Excel vs tool',
    '⇄',
    'your own Excel of the month beside the tool – the gap per bucket, PKG, cost element',
  ]);
  by.adj.n = 'Adjust';
  by.cod.n = 'Code';
  // Split decides the bucket of every CJI3 line (the mapping rules); Code keeps the codes (owner, 13 Dec 2026)
  by.cod.g.push(...by.map.g.filter(([g]) => g !== 'Mapping rules'));
  by.act.n = 'Reports';
  by.act.g.push(...by.inv.g, ['Budget', by.bud.g.flatMap(([, its]) => its)], ['Forecast', by.fc.g.flatMap(([, its]) => its)]);
  // Reports: 6 group tabs, the pages as small tabs (owner, UI standard)
  by.act.g = by.act.g.map(([g, its]) => [g === 'Reports' ? 'PO register' : g === 'Billing' ? 'Client invoices' : g, its]);
  // Project overall has one Reports step (owner, 16 Dec 2026): Unique list and WBS view are Overview pages, not menu links
  by.act.g[0][1].push(
    ['ulist', 'Unique list', '▤', 'every item once, in its hierarchy – qty, rate and amount to date'],
    ['wbsv', 'WBS view', '▤', 'the cost by WBS element from CJI3']
  );
  const split = {
      k: 'split',
      n: 'Split',
      g: [
        [
          'Split',
          [
            ['split', '5 parts', '▥', 'CJI3 in 5 parts · revenue apart'],
            ['uml', 'Unmapped lines', '!', 'CJI3 lines no rule puts in a bucket'],
          ],
        ],
        ['Rules', (by.map.g.find(([g]) => g === 'Mapping rules') || [, []])[1]],
      ],
    },
    xport = { k: 'xport', n: 'Export', g: [['Export', [['xport', 'Export to Excel', '⇩', 'the register as one Excel file']]]] };
  MODS.splice(0, MODS.length, by.data, split, by.adj, by.cod, by.act, xport);
  Object.assign(PGNAME, {
    files: 'Files',
    csum: 'CJI3 summary',
    split: 'Split',
    uml: 'Unmapped lines',
    cmp: 'Excel vs tool',
    xport: 'Export',
    adjo: 'Adjust',
  });
  Object.assign(PGLINE, {
    files: 'CJI3 is the main file · 4 detail files explain parts of it',
    csum: 'the whole CJI3 on one page – is it complete, and where the cost is',
    split: 'CJI3 in 5 parts · revenue is set apart (not cost)',
    uml: 'every CJI3 line needs a bucket – the rules decide it: Document types › WBS › Special › GL list',
    xport: 'the register as one Excel file – every sheet, as today',
    cmp: 'your own Excel of the month beside the tool – every gap, with the rows behind it',
    adjo: 'one list – open a row to see its lines and tick what to add',
  });
  // a preview: say so next to the name (the start page too)
  const tn = $('tname');
  if (tn && !tn.querySelector('.stpprev')) {
    tn.title = 'Steps preview of the Cost Register – a test link; the live Tool is unchanged';
    tn.querySelector('b').insertAdjacentHTML('afterend', '<em class="stpprev">STEPS PREVIEW</em>');
  }
  stpCss();
}
// the styles of the steps pages; the Month page uses them for its Adjust table
function stpCss() {
  if ($('stpcss')) return;
  const st = document.createElement('style');
  st.id = 'stpcss';
  st.textContent = `.stpprev{display:block;font-style:normal;font-size:9.5px;font-weight:800;letter-spacing:.06em;color:#14254A;background:#9BD3FF;border-radius:3px;padding:0 5px;width:max-content;line-height:14px}
#mods .mod .mnum{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.18);font-size:11px;font-weight:800;margin-right:2px}
#mods .mod.on .mnum{background:#14254A;color:#fff}
.stp{padding:18px 22px;max-width:1500px}.stp h3{margin:0 0 4px;font-size:15px}.stp .help{color:#6b7280}
.stpmain{border:2px solid #14254A;border-radius:10px;padding:16px 20px;background:#F7F9FC;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.stpic{width:60px;height:60px;border-radius:10px;background:#14254A;color:#fff;display:grid;place-items:center;font-weight:800;flex:none;font-size:13px}
.stpic.s{width:72px;height:40px;font-size:11px;background:var(--c)}
.stpmain .big{font-size:24px;font-weight:800;font-variant-numeric:tabular-nums}.stpk{font-size:11.5px;color:#6b7280;font-weight:700;letter-spacing:.02em}
.stpline{height:22px;margin:0 12%;border:2px solid #CBD5E1;border-top:0;border-radius:0 0 10px 10px;margin-bottom:12px}
.stpgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.stpd{border:1px solid #E5E7EB;border-top:4px solid var(--c);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:7px;background:#fff}
.stpd .ex{font-size:12px;color:var(--c)}.stpd .row{display:flex;gap:10px;align-items:center}.stpd .sp{flex:1}
.stpbar{height:6px;background:#EEF2F7;border-radius:3px}.stpbar i{display:block;height:6px;border-radius:3px;background:var(--c)}
.stpst{font-size:12px;font-weight:700;border-radius:10px;padding:1px 8px}.stpst.g{background:#E7F6EA;color:#1B7A34}.stpst.a{background:#FFF4D6;color:#8A5A00}.stpst.r{background:#FDE7E7;color:#B42318}.stpst.n{background:#EEF2F7;color:#4B5563}
.stpstack{display:flex;height:58px;border-radius:8px;overflow:hidden;color:#fff;margin:6px 0}
.stpstack div{display:flex;flex-direction:column;justify-content:center;padding:0 10px;font-size:12px;min-width:110px;white-space:nowrap;overflow:hidden;cursor:pointer}.stpstack b{font-size:13.5px}
.stpt{width:100%;border-collapse:collapse;margin-top:14px;font-variant-numeric:tabular-nums}.stpt th{text-align:left;font-size:12px;color:#6b7280;border-bottom:2px solid #E5E7EB;padding:7px 10px}
.stpt td{padding:7px 10px;border-bottom:1px solid #EEF0F3}.stpt .n{text-align:right}.stpt i.sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px}
.stpt .stpfb{background:none;border:0;padding:0;font:inherit;font-weight:700;color:inherit;cursor:pointer;min-height:24px}.stpt .stpfb::before{content:"▾ ";color:#6b7280;font-weight:400}.stpt .stpfb[aria-expanded=false]::before{content:"▸ "}
.stpt .stpgo{background:none;border:0;padding:2px 4px;color:#1D4ED8;font:inherit;font-size:12.5px;cursor:pointer;text-decoration:underline;min-height:24px}
.stpt tr.sb td{color:#4B5563;font-size:13px;padding:4px 10px}.stpt tr.sb td:first-child{padding-left:34px}.stpt tr.tt td{font-weight:800;border-top:2px solid #94A3B8}
.stpt tr.rv td{color:#9CA3AF;font-style:italic;background:#FAFAFA}.stpt .bad{color:#B42318;font-weight:700}.stpt .ok{color:#1B7A34;font-weight:700}
.stptie{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13px;color:#4B5563}
.stpx{border:1px solid #E5E7EB;border-radius:10px;padding:18px 20px;max-width:720px;background:#F7F9FC}
.stpa{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}.stpa>.stpl{flex:1 1 760px;min-width:0}.stpbr{flex:0 0 290px;border:1px solid #E5E7EB;border-radius:10px;padding:12px 16px;background:#fff;font-variant-numeric:tabular-nums}
.stpbr div{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #EEF0F3}.stpbr .tot{border-bottom:2px solid #1d2433;font-weight:800}
.stpprog{display:flex;align-items:center;gap:10px;margin-bottom:4px}.stpprog .bar{flex:1;max-width:340px;height:8px;background:#E5E7EB;border-radius:4px}.stpprog .bar i{display:block;height:8px;border-radius:4px;background:#22A55A}
.stpt .add{color:#1B7A34;font-weight:800}.stpt .out{color:#B42318;font-weight:800}.stpt td{vertical-align:top}
.stpseg{display:inline-flex;border:1px solid #CBD5E1;border-radius:6px;overflow:hidden}.stpseg button{border:0;border-right:1px solid #E5E7EB;background:#fff;padding:5px 9px;font:600 12.5px inherit;cursor:pointer;min-height:28px}.stpseg button:last-child{border-right:0}.stpseg button.on{background:#1D4ED8;color:#fff}
.stpdet td{background:#F8FAFC;font-size:12.5px;padding:1px 10px;line-height:1.35}.stpdet th{font-size:11.5px;padding:4px 10px}.stpdet tr.l0 td{background:#E8EEFC;font-weight:600}.stpdet tr.l1 td{background:#F1F5FB;font-weight:400}.stpdet .stpopn{font-size:12.5px}.stpdet tr.l1 td:nth-child(2){padding-left:22px}.stpdet tr.l2 td:nth-child(2){padding-left:40px}
.stpck{width:24px;height:24px;border:0;background:none;padding:0;cursor:pointer;display:inline-grid;place-items:center;vertical-align:middle}.stpck i{width:14px;height:14px;border:1.5px solid #64748B;border-radius:3px;background:#fff;font:normal 700 10px/12px system-ui;color:#fff;text-align:center}.stpck[aria-checked=true] i{background:#1D4ED8;border-color:#1D4ED8}.stpck[aria-checked=mixed] i{background:#93A9E8;border-color:#1D4ED8}
.stpo>tbody>tr.pt>td:nth-child(2)>.stpfb,.stpo>tbody>tr.pt>td:nth-child(2)>b{font-size:15px;font-weight:800}.stpo>tbody>tr.pt>td{padding-top:12px;padding-bottom:12px}
.stpo>thead th{white-space:nowrap}.stpo tr.k-ci{--k:#5b2c8f;--kb:#ede4f7}.stpo tr.k-un{--k:#2e5a22;--kb:#e2efda}.stpo tr.k-ow{--k:#7a5b00;--kb:#fff2cc}.stpo tr.k-dp{--k:#1e6670;--kb:#ddf1f3}.stpo tr.k-cd{--k:#4b5563;--kb:#eef0f4}.stpo tr.k-ex{--k:#9b2c2c;--kb:#fce4d6}
.stpo>tbody>tr.pt>td:first-child{background:var(--kb);border-left:5px solid var(--k);color:var(--k);text-align:center}.stpo>tbody>tr.pt>td:nth-child(2)>.stpfb,.stpo>tbody>tr.pt>td:nth-child(2)>b{color:var(--k)}
.stpo>tbody>tr.stpdet>td:first-child{border-left:5px solid var(--kb)}.stpo>tbody>tr.stpdet>td{background:#fff}
.stpopn{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left}.stpopn::before{content:"▸ ";color:#1D4ED8}.stpopn[aria-expanded=true]::before{content:"▾ "}
.stpa{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.stpa>.stpl{overflow-x:auto;min-width:0}.stpbr{order:-1;flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:4px 26px;padding:10px 16px}.stpbr div{border:0;padding:2px 0;gap:8px}.stpbr .tot{border:0;border-left:2px solid #1d2433;padding-left:12px}
.stpa .stpt .stpfb{text-align:left}.stpa .stpt td:nth-child(2){min-width:240px}.stpa .stpgo,.stpseg button,.stpdet td:nth-child(5),.stpdet td:nth-child(6){white-space:nowrap}.stpa .stpst{display:inline-block;max-width:170px}.stpo>tbody>tr.pt>td:last-child{min-width:150px}
.stpdet>td:nth-child(2){max-width:0;overflow-x:auto}@media(max-width:1200px){.stpo>thead>tr>th:nth-child(3),.stpo>tbody>tr.pt>td:nth-child(3){display:none}.stpa .stpseg button{white-space:normal}}
.stplate{font-size:12px}.stplate.u1{color:#B45309}.stplate.u3{color:#B42318;font-weight:700}
.stpws{display:flex;margin:10px 18px 0}.stpw{flex:1;border:1px solid #CBD5E1;background:#fff;padding:7px 12px;text-align:left;cursor:pointer;font:inherit;min-height:44px}.stpw+.stpw{border-left:0}.stpw:first-child{border-radius:8px 0 0 8px}.stpw:last-child{border-radius:0 8px 8px 0}.stpw b{display:flex;align-items:center;gap:6px;font-size:13.5px}.stpw b i{font-style:normal;display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;color:#fff;font-size:11px}.stpw small{display:block;color:#6B7280;font-size:11.5px;margin-top:2px}.stpw.on{background:#14254A;color:#fff;border-color:#14254A}.stpw.on small{color:#CBD5E1}.stpw:disabled{cursor:default;opacity:.6}\n#stpw .stphb{margin:8px 18px 4px;height:22px}.stprl{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 18px 0}.stprl .help{font-size:12px;margin-left:6px}.dtsp{flex:1}
.dtsep{align-self:center;color:#6b7280;font-size:12px;font-weight:700;margin:0 2px 0 14px}
.stpok,.stpbad,.stpwait{border-radius:8px;padding:12px 16px;margin:0 0 12px;font-size:14px}.stpok{background:#DCFCE7;color:#166534}.stpbad{background:#FEE2E2;color:#B42318}.stpwait{background:#FEF3C7;color:#92400E}
.stpxc{margin:12px 0 14px;padding:10px 14px;border:1px solid #E2E8F0;border-radius:8px;background:#F8FAFC;font-size:13px}.stpxc ul{margin:6px 0 0;padding:0;list-style:none}.stpxc li{padding:3px 0}.stpord{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 14px}.stabs{display:flex;gap:2px;flex-wrap:wrap;border-bottom:1px solid #2f5597;margin:8px 18px 0}.stabs.l3{margin-top:6px;border-bottom-color:#CBD5E1}.stab{border:0;border-radius:6px 6px 0 0;background:#EEF2F7;color:#374151;font:600 12.5px/1 inherit;padding:6px 11px;min-height:30px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}.stab:hover{background:#dde5f0}.stab.on{background:#fff;color:#14254A;box-shadow:inset 0 -3px 0 var(--wc,#2f5597);font-weight:800}.stab:disabled{opacity:.55;cursor:default}.stab b{font-size:10.5px;border-radius:8px;padding:1px 6px;background:#fff;color:#2e7d32}.stab b.w,.stab b.bad{color:#b45309}.stab .stpn{font-style:normal;display:inline-grid;place-items:center;width:17px;height:17px;border-radius:50%;color:#fff;font-size:10.5px}body.moddata.modcod #tools .ctabs{display:none!important}.moddata.modcod .dtab{flex:none;white-space:nowrap}.moddata.modcod .dtab{padding:9px 12px}.dtab.lk{background:transparent;border:1px dashed #CBD5E1;border-bottom:0;font-weight:500;color:#4B5563}.dtab b.r,.dtab b.bad{color:#b42318}.dtab.lk.on{background:#2f5597;color:#fff;border-style:solid}\n.stpcod{margin:8px 0 2px;display:flex;flex-direction:column;gap:8px}.stpord{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.stpcs:disabled{opacity:.55;cursor:default}.stpord .tip{color:#6B7280;cursor:help;margin-left:4px}
.stpcs{border:1px solid #CBD5E1;border-radius:14px;background:#fff;padding:2px 8px;font:600 12px inherit;cursor:pointer;min-height:26px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}.stpcs b{color:#1D4ED8}.stpcs i{width:9px;height:9px;border-radius:2px;display:inline-block}.stpcs.tc{border-color:#F59E0B}.stpcs.on{background:#1D4ED8;color:#fff;border-color:#1D4ED8}.stpcs.on b{color:#fff}.stpar{color:#94A3B8}
.stphb{display:flex;height:26px;border-radius:6px;overflow:hidden;font-size:12px;color:#fff;font-weight:600;}.stphb div{display:flex;align-items:center;padding:0 8px;white-space:nowrap;overflow:hidden;cursor:pointer}
.stpcbt{border-radius:10px;padding:1px 8px;font-size:12px;font-weight:600;color:var(--c);background:color-mix(in srgb,var(--c) 13%,#fff);white-space:nowrap}
@media(max-width:1100px){.stpgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
  document.head.appendChild(st);
}
// a bucket's place in the parts (-1 = not in a part)
const stpPart = (bi) => STP_PARTS.findIndex((p) => p.b.includes(BK[bi].id));
// the parts: CJI3 per part (the lines that are in CJI3 – not the pending invoices / orders not settled yet), To date per part (the
// items, as every report), lines, items left to code. The client deductions are CJI3 lines kept with the revenue: a row of their own.
function stpParts() {
  const P = STP_PARTS.map((p) => ({ ...p, cj: 0, td: 0, ln: 0, subs: new Map() })),
    out = { cj: 0, td: 0, ln: 0, subs: new Map() },
    ls = leftStats();
  for (let i = 0; i < N; i++) {
    if (L.uns && L.uns[i]) continue; // not in CJI3 yet (Adjust decides)
    const k = stpPart(L.b[i]),
      x = k < 0 ? out : P[k],
      id = BK[L.b[i]].id;
    x.cj += L.amt[i];
    x.ln++;
    const s = x.subs.get(id) || { cj: 0, td: 0, left: 0, ln: 0 };
    s.cj += L.amt[i];
    s.ln++;
    x.subs.set(id, s);
  }
  const cd = { cj: R.cdAll || 0, td: 0 };
  BK.forEach((b, bi) => {
    if (b.id === 'Client deductions') {
      cd.td = b.items.reduce((s, it) => s + (it.td || 0), 0);
      return;
    }
    const k = stpPart(bi),
      x = k < 0 ? out : P[k],
      t = b.items.reduce((s, it) => s + (it.td || 0), 0),
      s = x.subs.get(b.id) || { cj: 0, td: 0, left: 0, ln: 0 };
    s.td += t;
    s.left += (ls.bk[bi] && ls.bk[bi].n) || 0;
    x.subs.set(b.id, s);
    x.td += t;
  });
  P.forEach((p) => (p.left = [...p.subs.values()].reduce((s, v) => s + v.left, 0)));
  return { P, out, cd, cj: P.reduce((s, p) => s + p.cj, 0) + out.cj + cd.cj, td: P.reduce((s, p) => s + p.td, 0) + out.td + cd.td };
}
// Split's badge: ✓ when every CJI3 line is in a part, else the lines outside
// Split › Unmapped lines (owner, 13 Dec 2026): CJI3 lines no rule puts in a bucket, by GL – set the bucket on the GL list
const stpUmlBadge = () => {
  const um = mapUnmapped();
  return um ? `<b class="bad" title="${um} line${um === 1 ? '' : 's'} without a bucket">${um}</b>` : '<b class="ok">✓</b>';
};
function stpUml() {
  const ui = BK.findIndex((b) => b.id === 'Unclassified'),
    g = new Map();
  if (ui >= 0)
    for (let i = 0; i < N; i++) {
      if (L.b[i] !== ui) continue;
      const k = S[L.ce[i]],
        e = g.get(k) || g.set(k, { n: S[L.cen[i]], c: 0, a: 0 }).get(k);
      e.c++;
      e.a += L.amt[i];
    }
  const wt = typeof mapStale === 'function' ? mapStale() : 0,
    rows = [...g].sort((x, y) => Math.abs(y[1].a) - Math.abs(x[1].a)),
    tc = rows.reduce((t, [, e]) => t + e.c, 0),
    ta = rows.reduce((t, [, e]) => t + e.a, 0);
  const how = `<div class="stpord"><b>How a line gets its bucket</b> – the first rule that fits wins:
    ${[
      ['rules:d', '1 Document types'],
      ['rules:w', '2 WBS rules'],
      ['rules:s', '3 Special rules'],
      ['rules:g', '4 GL list'],
    ]
      .map(([go, l]) => `<a class="lk" data-mgo="${go}">${l} ›</a>`)
      .join(' ')}
    <span class="help">· a GL with no bucket on the GL list leaves its lines here</span></div>`;
  const wait = wt
    ? `<div class="stpwait">⏳ <b>${wt.toLocaleString('en-US')} line${wt === 1 ? '' : 's'} wait for your rule changes</b> – they move at the next rebuild <a class="lk" data-mgo="rules:g">Rebuild on the GL list ›</a></div>`
    : '';
  if (!rows.length)
    return `<div class="stp">${wait}<div class="stpok">✓ <b>Every CJI3 line has a bucket</b> – ${N.toLocaleString('en-US')} lines, 0 unmapped</div>${how}</div>`;
  return `<div class="stp">${wait}<div class="stpbad">⚠ <b>${tc.toLocaleString('en-US')} CJI3 line${tc === 1 ? '' : 's'} without a bucket</b> · ${fmt(ta)} – give their GL a bucket on the GL list</div>${how}
  <table class="stpt"><thead><tr><th>GL</th><th>GL name</th><th>CJI3 lines</th><th>Amount</th><th></th></tr></thead><tbody>${rows
    .map(
      ([k, e]) =>
        `<tr><td>${esc(k)}</td><td>${esc(e.n || '')}</td><td>${e.c.toLocaleString('en-US')}</td><td>${fmt(e.a)}</td><td><a class="lk" data-mgo="rules:g">Set its bucket ›</a></td></tr>`
    )
    .join(
      ''
    )}<tr class="tot"><td>Σ Total</td><td></td><td>${tc.toLocaleString('en-US')}</td><td>${fmt(ta)}</td><td></td></tr></tbody></table></div>`;
}
function splitBadge() {
  const um = mapUnmapped(),
    wt = typeof mapStale === 'function' ? mapStale() : 0;
  if (um) return [String(um), 'bad', um + ' CJI3 line' + (um === 1 ? '' : 's') + ' without a bucket – Split › Unmapped lines'];
  if (wt) return [String(wt), 'w', wt + ' line' + (wt === 1 ? '' : 's') + ' wait for your rule changes – Rebuild on a rule page'];
  const o = stpParts().out;
  return Math.abs(o.cj) >= 0.5 || o.ln
    ? [String(o.ln), 'bad', o.ln + ' CJI3 line' + (o.ln === 1 ? '' : 's') + ' not in a part']
    : ['✓', 'ok', 'every CJI3 line is in one of the 5 parts'];
}
// what each detail file explains, and how much of that part has its detail
function stpCover(k) {
  const share = (fn, bids) => {
    let a = 0,
      t = 0;
    bids.forEach((bi) =>
      BK[bi].items.forEach((it) => {
        const v = Math.abs(it.td || 0);
        t += v;
        if (fn(it, bi)) a += v;
      })
    );
    return t ? a / t : null;
  };
  const bid = (ids) => BK.map((b, i) => (ids.includes(b.id) ? i : -1)).filter((i) => i >= 0);
  if (k === 'mb52') return share((it) => it.vals[2] && !/no material group/i.test(it.vals[2]), bid(['Material']));
  if (k === 'zscprg01') {
    // the Subcontractor lines with their invoice (certificate) from ZSCPRG01
    let a = 0,
      t = 0;
    for (let i = 0; i < N; i++)
      if (L.b[i] === SUBI) {
        const v = Math.abs(L.amt[i]);
        t += v;
        if (L.cert && L.cert[i] && S[L.cert[i]]) a += v;
      }
    return t ? a / t : null;
  }
  if (k === 'zscd04') return share((it) => it.k !== 'No ZSCD04 detail' && /^\d{6,}/.test(it.k), bid(['Subcontractor deductions']));
  if (k === 'zintc1') {
    // the Internal orders lines that come with their ZINTC1 detail (equipment unit, trip, order)
    const io = new Set(bid(['Equipment / fuel', 'Fleet / transportation', 'House rent']));
    let a = 0,
      t = 0;
    for (let i = 0; i < N; i++)
      if (io.has(L.b[i]) && !(L.uns && L.uns[i])) {
        const v = Math.abs(L.amt[i]);
        t += v;
        if (/^ZINTC1/.test(S[L.src[i]] || '')) a += v;
      }
    return t ? a / t : null;
  }
  return null;
}
const STP_DET = [
  { k: 'mb52', p: 'Materials', w: 'names the material items and their groups' },
  { k: 'zscprg01', p: 'Subcontractors', w: 'invoice detail per PO · pending invoices (Adjust)' },
  { k: 'zscd04', p: 'Subcontractors', w: 'deductions per PO and type' },
  { k: 'zintc1', p: 'Internal orders', nm: 'Internal order detail', w: 'equipment, fuel, fleet, trips, rent – per order' },
];
function stpFiles() {
  const D = META.dlog || { files: [], cov: {}, ovl: [] },
    up = luUploaded(),
    cutYm = String(ST.cut).slice(0, 7),
    fsOf = (k) => D.files.filter((f) => f.src === k || (k === 'mb52' && f.src === 'me2n')),
    last = (fs) =>
      fs
        .map((f) => f.lastDate || ymEnd(f.last))
        .filter(Boolean)
        .sort()
        .pop() || '',
    upd = (fs) =>
      fs
        .map((f) => up.get(f.name) || String(META.built).slice(0, 10))
        .sort()
        .pop() || '',
    rows = (fs) => fs.reduce((t, f) => t + (f.used == null ? f.rows || 0 : f.used), 0),
    stOf = (k, fs) => {
      if (!fs.length) return k === 'cji3' ? ['r', 'Not uploaded – needed'] : ['a', 'Not uploaded – optional'];
      if (k === 'mb52') return ['n', 'Stock list · no dates'];
      const l = fs
        .map((f) => f.last || '')
        .sort()
        .pop();
      return l && l < cutYm ? ['a', 'Older than the cut'] : ['g', 'Up to date'];
    };
  const cj = fsOf('cji3'),
    V = cjCov(),
    cs = stOf('cji3', cj),
    nm = cj.length ? cj[cj.length - 1].name : '–';
  let h = `<div class="stp"><div class="stpmain"><div class="stpic">CJI3</div><div style="min-width:0;flex:1"><div class="stpk">MAIN FILE · ACTUAL COST LINE ITEMS (CJI3N · COST01)</div><div style="font-size:18px;font-weight:800;overflow-wrap:anywhere">${esc(nm)}${cj.length > 1 ? ` <span class="help">+ ${cj.length - 1} earlier</span>` : ''}</div><div class="help">${fmt(rows(cj))} lines · ${esc(dLong(V.first) || '–')} to ${esc(dLong(V.last) || '–')} · uploaded ${esc(dLong(upd(cj)) || '–')} <span class="stpst ${cs[0]}">${esc(cs[1])}</span></div></div><div style="text-align:right"><div class="help">CJI3 cost (revenue kept out)</div><div class="big">${fmt(META.cost)}</div></div><button class="pri" data-lgo="upload" title="Upload the new SAP files – only what is new">⇪ Upload files…</button></div><div class="stpline"></div><div class="stpgrid">`;
  const tp = teamPart(), // team: a part sees CJI3 and its own files only
    dets = STP_DET.filter((d) => !tp || d.p === tp.n);
  if (tp && !dets.length) h += `<p class="help">${esc(tp.n)} has no SAP file of its own – CJI3 has all its lines.</p>`;
  dets.forEach((d) => {
    const r = REPS.find((x) => x.k === d.k) || { n: d.k, t: d.k.toUpperCase() },
      fs = fsOf(d.k),
      s = stOf(d.k, fs),
      p = STP_PARTS.find((x) => x.n === d.p),
      cv = fs.length ? stpCover(d.k) : null,
      pc = cv == null ? null : Math.round(cv * 1000) / 10;
    h += `<div class="stpd" style="--c:${p.c}"><div class="ex">explains ▸ <b>${esc(d.p)}</b></div><div class="row"><div class="stpic s">${esc(r.t)}</div><div style="min-width:0"><b>${esc(d.nm || r.n)}</b><div class="help">${esc(d.w)}</div></div></div>${
      pc == null
        ? `<div class="help">${fs.length ? 'in the register' : 'without it the register still ties to CJI3 – ' + esc(d.p) + ' has less detail'}</div>`
        : `<div class="stpbar" title="${pc}% of ${esc(d.p)} to date has its detail from ${esc(r.t)}"><i style="width:${Math.min(100, pc)}%"></i></div><div class="row help"><span>${pc}% of ${esc(d.p === 'Subcontractors' && d.k === 'zscd04' ? 'the deductions' : d.p)} has its detail</span></div>`
    }<div class="row help"><span class="stpst ${s[0]}">${esc(s[1])}</span><span class="sp"></span><span>${fs.length ? fmt(rows(fs)) + ' lines' + (d.k !== 'mb52' && last(fs) ? ' · to ' + esc(dShort(last(fs))) : '') : ''}</span></div></div>`;
  });
  h += `</div><p class="help" style="margin-top:14px">${
    tp
      ? 'The detail files are optional: CJI3 alone ties the register. Project overall uploads the SAP files – upload here only a file of your part that is not in yet.'
      : 'The detail files are optional: CJI3 alone ties the register. The SAP files table, the CJI3 coverage, the checks and the Data log are the next tabs.'
  }</p></div>`;
  return h;
}
const STPF = { fold: new Set() };
function stpSplit() {
  const X = stpParts(),
    tot = META.cost,
    diff = r2(tot - X.cj),
    rev = (() => {
      const V = cjCov();
      return V.has ? V.ms.reduce((t, m) => t + (V.c[m].rev || 0), 0) : 0;
    })();
  let h = `<div class="stp"><div class="stpstack" role="img" aria-label="CJI3 in 5 parts – the table below has the figures">${X.P.filter(
    (p) => Math.abs(p.cj) >= 0.5
  )
    .map(
      (p) =>
        `<div style="flex:${Math.max(Math.abs(p.cj), tot * 0.04)};background:${p.c}" title="${esc(p.n)}"><b>${esc(p.n)}</b><span>${fmt(p.cj)}</span><span>${tot ? ((p.cj / tot) * 100).toFixed(1) : 0}%</span></div>`
    )
    .join(
      ''
    )}</div><div class="stptie"><span>CJI3 cost <b>${fmt(tot)}</b> = Materials + Subcontractors + G&amp;A + Depreciation + Internal orders${Math.abs(X.cd.cj) >= 0.5 ? ' + client deductions (kept with the revenue)' : ''}</span><span class="stpst ${Math.abs(diff) < 0.5 && !X.out.ln ? 'g' : 'r'}">${Math.abs(diff) < 0.5 && !X.out.ln ? 'Not in a part: 0 ✓' : 'Not in a part: ' + fmt(X.out.cj) + ' · ' + X.out.ln + ' lines'}</span></div>`;
  h += `<table class="stpt"><thead><tr><th>Part</th><th>Tool buckets in it</th><th class="n">CJI3 lines</th><th class="n">CJI3</th><th class="n">Share</th><th class="n">To date</th><th>Detail file</th><th>To code</th></tr></thead><tbody>`;
  X.P.forEach((p) => {
    const fold = STPF.fold.has(p.n),
      subs = [...p.subs.entries()].filter(([, s]) => Math.abs(s.cj) >= 0.5 || Math.abs(s.td) >= 0.5);
    h += `<tr class="pt"><td><i class="sw" style="background:${p.c}"></i><button class="stpfb" data-stpf="${esc(p.n)}" aria-expanded="${fold ? 'false' : 'true'}" title="${fold ? 'Show' : 'Hide'} its buckets">${esc(p.n)}</button></td><td class="help">${subs.length ? subs.length + ' bucket' + (subs.length === 1 ? '' : 's') : 'none in this project'}</td><td class="n">${fmt(p.ln)}</td><td class="n"><b>${fmt(p.cj)}</b></td><td class="n">${tot ? ((p.cj / tot) * 100).toFixed(1) : 0}%</td><td class="n">${fmt(p.td)}</td><td>${esc(p.f || '–')}</td><td>${p.left ? `<span class="stpst a">${fmt(p.left)} to code</span> <button class="stpgo" data-stpcod="${esc(p.n)}">Code ›</button>` : '<span class="stpst g">✓</span>'}</td></tr>`;
    if (!fold)
      subs.forEach(([id, s]) => {
        h += `<tr class="sb"><td>└ ${esc(STP_SUBN[id] || bkName(id))}</td><td class="help">bucket</td><td class="n">${fmt(s.ln)}</td><td class="n">${fmt(s.cj)}</td><td class="n">${tot ? ((s.cj / tot) * 100).toFixed(1) : 0}%</td><td class="n">${fmt(s.td)}</td><td></td><td>${s.left ? fmt(s.left) : ''}</td></tr>`;
      });
  });
  if (X.out.ln || Math.abs(X.out.cj) >= 0.5)
    h += `<tr><td class="bad">Not in a part</td><td class="help">${esc([...X.out.subs.keys()].join(', '))}</td><td class="n">${fmt(X.out.ln)}</td><td class="n bad">${fmt(X.out.cj)}</td><td></td><td class="n">${fmt(X.out.td)}</td><td></td><td></td></tr>`;
  if (Math.abs(X.cd.cj) >= 0.5 || Math.abs(X.cd.td) >= 0.5)
    h += `<tr><td><i class="sw" style="background:#9CA3AF"></i><b>Client deductions</b></td><td class="help">CJI3 lines kept with the revenue – count them as cost in Adjust</td><td></td><td class="n">${fmt(X.cd.cj)}</td><td class="n">${tot ? ((X.cd.cj / tot) * 100).toFixed(1) : 0}%</td><td class="n">${fmt(X.cd.td)}</td><td>–</td><td></td></tr>`;
  h += `<tr class="tt"><td>Σ Total cost (CJI3)</td><td></td><td class="n">${fmt(X.P.reduce((s, p) => s + p.ln, 0) + X.out.ln)}</td><td class="n">${fmt(X.cj)}</td><td class="n">100%</td><td class="n">${fmt(X.td)}</td><td></td><td></td></tr>`;
  h += `<tr><td>Difference to CJI3</td><td class="help">the CJI3 file total − the rows above</td><td></td><td class="n ${Math.abs(diff) < 0.5 ? 'ok' : 'bad'}">${Math.abs(diff) < 0.5 ? '0 ✓' : fmt2(diff)}</td><td></td><td></td><td></td><td></td></tr>`;
  if (Math.abs(rev) >= 0.5)
    h += `<tr class="rv"><td>Revenue – client invoices</td><td>set apart, not cost (a credit in SAP) · Reports › Client invoices</td><td></td><td class="n">${fmt(Math.abs(rev))}</td><td></td><td></td><td></td><td></td></tr>`;
  h += `</tbody></table><p class="help" style="margin-top:10px">${Math.abs(X.cd.cj) >= 0.5 ? `Why To date (${fmt(X.td)}) is below the CJI3 total: the client deductions (${fmt(X.cd.cj)}) are kept with the revenue until you count them as cost in step 3. ` : ''}CJI3 = the SAP lines in each part. To date = CJI3 + the adjustments of step 3 (pending invoices, owner material, what is taken out) – the same figure as in every report. A GL moves between buckets in Code › Rules › GL list.</p></div>`;
  return h;
}
function stpExport() {
  return `<div class="stp"><div class="stpx"><h3>Export to Excel</h3><p class="help">One Excel file with every sheet of the register – Summary, Expenses, PKG summary, the PO register, the lines with their codes, the adjustments and the checks – as at the cut date ${esc(dLong(String(ST.cut)))}. The layout is the same as today.</p><p class="help">Total in the file = To date <b>${fmt(R.toDate)}</b> · difference to CJI3 <b>${Math.abs(R.diff) < 0.01 ? '0.00 ✓' : fmt2(R.diff)}</b></p>${stpXCheck()}<button class="pri" data-stpx="1">⇩ Export to Excel</button></div></div>`;
}
// before the file goes out: what is still open in steps 2–4 (the file is fine to send, but say so – new user, wf6)
function stpXCheck() {
  const um = mapUnmapped(),
    ad = stepTasks('adj').filter((x) => !x.ok && !x.info).length,
    ls = leftStats(),
    row = (ok, t, go, l) =>
      `<li class="${ok ? 'stpok' : 'stpwait'}">${ok ? '✓' : '⚠'} ${t}${ok ? '' : ` <a class="lk" data-mgo="${go}">${l} ›</a>`}</li>`;
  const open = (um ? 1 : 0) + (ad ? 1 : 0) + (ls.n ? 1 : 0);
  return `<div class="stpxc"><b>${open ? 'Still open – the file shows these as they are now' : '✓ Nothing open – ready to send'}</b><ul>${row(!um, um ? `Split: ${plural(um, 'CJI3 line')} without a bucket` : 'Split: every CJI3 line has a bucket', 'uml', 'Unmapped lines')}${row(!ad, ad ? `The parts · Adjust: ${plural(ad, 'decision')} to make` : 'The parts · Adjust: every decision made', 'adjo', 'Decisions')}${row(!ls.n, ls.n ? `The parts · Code: ${ls.n.toLocaleString('en-US')} items to code · ${fmt(ls.l)} – they go out as “To code”` : 'The parts · Code: every item coded', 'sec:cod', 'Code')}</ul></div>`;
}
// ---- Adjust (R2): one list of decisions (owner, 12 Dec 2026). Each row: what waits, what is in the cost, your decision, its status.
// The pending invoices / orders open month › type of works (bucket) › invoice (order) with a tick on each – the Tool's own ticks
// (unsTick), as on the full pages. "Don't add this month" is saved as a decision: the Tool's 'pick' with nothing ticked (no new field).
const STPA = { open: new Set(), node: new Set() };
const stpDec = (m) => m && m !== 'none';
function stpUnsRows(V) {
  const T = unsTree(V),
    rows = [],
    ck = (n) =>
      `<button class="stpck" role="checkbox" aria-checked="${n.st === 'y' ? 'true' : n.st === 'p' ? 'mixed' : 'false'}" data-stpt="${V}|${esc(n.key)}" title="${n.st === 'y' ? 'Added – click to leave it out' : 'Click to add it to the cost'}"><i>${n.st === 'y' ? '✓' : n.st === 'p' ? '–' : ''}</i></button>`,
    opn = (n, txt) =>
      `<button class="stpopn" data-stpn="${V}|${esc(n.key)}" aria-expanded="${STPA.node.has(V + '|' + n.key)}">${txt}</button>`;
  T.roots.forEach((m) => {
    const lc = unsLateC(m.late);
    rows.push(
      `<tr class="l0"><td>${ck(m)}</td><td>${opn(m, '<bdi>' + esc(m.label) + '</bdi> · ' + plural(V === 'c' ? m.nCert : m.nOrd, V === 'c' ? 'invoice' : 'order'))}</td><td></td><td></td><td class="n">${fmt(m.tot)}</td><td class="n">${m.on ? fmt(m.on) : '–'}</td><td><span class="stplate ${lc}">${esc(unsLateL(m.late))}</span></td></tr>`
    );
    if (!STPA.node.has(V + '|' + m.key)) return;
    m.kids.forEach((g) => {
      rows.push(
        `<tr class="l1"><td>${ck(g)}</td><td>${opn(g, '<bdi>' + esc(V === 'c' ? g.label : bkName(g.label)) + '</bdi> · ' + plural(V === 'c' ? g.nCert : g.nOrd, V === 'c' ? 'invoice' : 'order'))}</td><td></td><td>${(() => {
          const na = V === 'c' ? g.kids.filter((x) => x.cat.st && x.cat.st.has('Not approved')).length : 0;
          return na ? `<span style="color:#B45309">${na} not approved – tick it yourself</span>` : '';
        })()}</td><td class="n">${fmt(g.tot)}</td><td class="n">${g.on ? fmt(g.on) : '–'}</td><td></td></tr>`
      );
      if (!STPA.node.has(V + '|' + g.key)) return;
      g.kids.forEach((x) => {
        const st = V === 'c' ? [...(x.cat.st || [])].join(', ') : '';
        rows.push(
          `<tr class="l2"><td>${ck(x)}</td><td><bdi>${esc(x.label)}</bdi></td><td><bdi>${esc(V === 'c' ? x.sup || '' : x.desc || '')}</bdi></td><td${/Not approved/.test(st) ? ' style="color:#B45309"' : ''}>${esc(st.replace('Approved, not in CJI3', 'approved').replace('Not approved', 'not approved'))}</td><td class="n">${fmt(x.tot)}</td><td class="n">${x.on ? fmt(x.on) : '–'}</td><td></td></tr>`
        );
      });
    });
  });
  return { T, html: rows.join('') };
}
// inMonth: only the table, for the Month page (what changes the team files: invoices, orders, owner material, depreciation)
function stpAdj(inMonth) {
  if (inMonth) stpCss();
  const T = stepTasks('adj').filter((x) => !x.info),
    done = T.filter((x) => x.ok).length,
    rep = esc(R.repLab || ''),
    rows = [],
    st = (ok, txt) => `<span class="stpst ${ok ? 'g' : 'a'}">${ok ? '✓ ' : ''}${esc(txt)}</span>`,
    seg = (bs) =>
      `<span class="stpseg">${bs.map(([lab, act, on, tip]) => `<button data-stpd="${act}" class="${on ? 'on' : ''}" aria-pressed="${!!on}" title="${esc(tip || '')}">${esc(lab)}</button>`).join('')}</span>`,
    full = (go) => `<button class="stpgo" data-stpgo="${go}">Full page ›</button>`;
  [
    ['c', 'Pending subcontractor invoices', 'in ZSCPRG01, not in CJI3 yet', 'Subcontractors', ST.unsc],
    ['o', 'Orders not settled', 'in ZINTC1, not settled into CJI3 yet', 'Internal orders', ST.uns],
  ].forEach(([V, nm, sub, part, S0]) => {
    if (!(HASUNS && R.unsMk && R.unsMk[V].size)) return;
    const U = stpUnsRows(V),
      all = U.T.roots.reduce((s, n) => s + n.tot, 0),
      inK = R.unsInK[V] || 0,
      dec = stpDec(S0.mode),
      op = STPA.open.has(V),
      ticked = U.T.roots.reduce((s, m) => s + m.kids.reduce((t, g) => t + g.kids.filter((x) => x.st !== 'n').length, 0), 0);
    rows.push(
      `<tr class="pt k-${V === 'c' ? 'ci' : 'un'}"><td aria-hidden="true" class="add">+</td><td><button class="stpfb" data-stpa="${V}" aria-expanded="${op}">${esc(nm)}</button><div class="help">${esc(sub)} · ${plural(
        new Set(U.T.roots.flatMap((m) => [...(m.docs || [])])).size,
        V === 'c' ? 'invoice' : 'order'
      )} · ▸ open it to tick one by one</div></td><td>${esc(part)}</td><td class="n">${fmt(all)}</td><td class="n ${inK ? 'add' : ''}">${inK ? fmt(inK) : '0'}</td><td>${seg(
        [
          [
            V === 'c' ? 'Tick all approved to ' + rep : 'Tick all before ' + rep,
            V + ':cut',
            S0.mode === 'cut',
            V === 'c'
              ? 'every approved invoice up to the cut date'
              : 'every month before the cut month – ZINTC1 settles the cut month itself',
          ],
          ["Don't add this month", V + ':out', S0.mode === 'pick' && !inK, 'add none this month – saved as your decision'],
        ]
      )}</td><td>${dec ? st(true, inK ? 'decided · ' + plural(ticked, V === 'c' ? 'invoice' : 'order') + ' ticked' : 'decided · not added') : st(false, 'to decide')}<br>${full('uns:' + V)}</td></tr>`
    );
    if (op)
      rows.push(
        `<tr class="stpdet k-${V === 'c' ? 'ci' : 'un'}"><td></td><td colspan="6"><table class="stpt" style="margin:0"><thead><tr><th style="width:40px">Add</th><th>${V === 'c' ? 'Month › type of works › invoice' : 'Month › bucket › order'}</th><th>${V === 'c' ? 'Subcontractor' : 'What'}</th><th>${V === 'c' ? 'Status' : ''}</th><th class="n">Amount</th><th class="n">Added</th><th>How late</th></tr></thead><tbody>${U.html}</tbody></table></td></tr>`
      );
  });
  if (HASOWN) {
    const o = ownStats();
    rows.push(
      `<tr class="pt k-ow"><td aria-hidden="true" class="add">+</td><td><b>Owner-supplied material</b><div class="help">quantity only – type a rate, qty × rate is added</div></td><td>Materials</td><td class="n">–</td><td class="n ${R.ownIn ? 'add' : ''}">${R.ownIn ? fmt(R.ownIn) : '0'}</td><td><button class="stpgo" data-stpgo="own">${o.noRate ? 'Type ' + o.noRate + ' rate' + (o.noRate === 1 ? '' : 's') + ' ›' : 'See the rates ›'}</button>${o.noRate ? ` ${seg([['Leave out (no rate)', 'own:out', false, 'the items without a rate are not counted – the cost stays as CJI3 for them']])}` : ''}</td><td>${o.noRate ? st(false, o.noRate + ' without a rate') : st(true, o.out ? 'decided · ' + plural(o.out, 'item') + ' left out' : 'every one has a rate')}<br>${full('own')}</td></tr>`
    );
  }
  if (DEPI >= 0) {
    const op = STPA.open.has('dep');
    rows.push(
      `<tr class="pt k-dp"><td aria-hidden="true" class="out">−</td><td><button class="stpfb" data-stpa="dep" aria-expanded="${op}">Asset depreciation</button><div class="help">in CJI3 · ${plural(R.depM.size, 'month')} · ▸ open it to see each month and its cost elements</div></td><td>Depreciation</td><td class="n">${fmt([...R.depM.values()].reduce((s, e) => s + e.all, 0))}</td><td class="n ${R.depExc ? 'out' : ''}">${R.depExc ? '−' + fmt(R.depExc) : '0'}</td><td>${seg(
        [
          ['Keep in the cost', 'dep:in', ST.depx.mode === 'pick' && !R.depExc],
          ['Take all out', 'dep:out', ST.depx.mode === 'all'],
        ]
      )}</td><td>${stpDec(ST.depx.mode) ? st(true, R.depExc ? 'decided · ' + fmt(R.depExc) + ' taken out' : 'decided · kept in') : st(false, 'to decide')}<br>${full('dep')}</td></tr>`
    );
    if (op) rows.push(stpMonths('dep'));
  }
  if (HASCD && !inMonth) {
    const op = STPA.open.has('cd');
    rows.push(
      `<tr class="pt k-cd"><td aria-hidden="true" class="out">−</td><td><button class="stpfb" data-stpa="cd" aria-expanded="${op}">Client deductions</button><div class="help">in CJI3, kept with the revenue unless you count them · ${plural(R.cdM.size, 'month')} · ▸ open it</div></td><td>Split › own row</td><td class="n">${fmt(R.cdAll || 0)}</td><td class="n ${R.cdIn ? 'add' : ''}">${R.cdIn ? fmt(R.cdIn) : '0'}</td><td>${seg(
        [
          ['Count as cost', 'cd:in', ST.cdx.mode === 'all'],
          ['Leave with the revenue', 'cd:out', ST.cdx.mode === 'none'],
        ]
      )}</td><td>${st(true, ST.cdx.mode === 'none' ? 'left with the revenue' : ST.cdx.mode === 'all' ? 'counted as cost' : 'some months counted')}<br>${full('cdx')}</td></tr>`
    );
    if (op) rows.push(stpMonths('cd'));
  }
  if (inMonth) {
    // one card width: the status sits under the buttons, the part's name is not needed
    const tight = rows.map((r) =>
      r.startsWith('<tr class="pt')
        ? r.replace(/<\/td><td>(<span class="stpst[\s\S]*?)<\/td><\/tr>/, '<div class="mxst">$1</div></td></tr>')
        : r
    );
    return rows.length
      ? `<div class="stp mxadj"><table class="stpt stpo"><thead><tr><th></th><th>What</th><th>Part</th><th class="n">Waiting</th><th class="n">In the cost</th><th>Your decision</th></tr></thead><tbody>${tight.join('')}</tbody></table></div>`
      : '';
  }
  rows.push(
    `<tr class="pt k-ex"><td aria-hidden="true">±</td><td><b>Your own lines</b><div class="help">anything else – typed by hand, with a reason</div></td><td>–</td><td class="n">–</td><td class="n">${R.excl ? '−' + fmt(R.excl) : '0'}</td><td><button class="stpgo" data-stpgo="adjl">Adjustment lines ›</button></td><td class="help">optional</td></tr>`
  );
  const add = (R.unsIn || 0) + (R.ownIn || 0) + (R.vatIn || 0) + (R.cdIn || 0),
    out = (R.excl || 0) + (R.depExc || 0) + (R.cdOut || 0),
    ok = Math.abs(R.diff) < 0.01;
  return `<div class="stp"><div class="stpa"><div class="stpl"><div class="stpprog"><b>${done} of ${T.length} decided</b><div class="bar"><i style="width:${T.length ? (done / T.length) * 100 : 100}%"></i></div><span class="help">Next is fine before all are decided – Export will list what is open</span></div>
<table class="stpt stpo"><thead><tr><th></th><th>What</th><th>Part</th><th class="n">Waiting</th><th class="n">In the cost</th><th>Your decision</th><th>Status</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<p class="help" style="margin-top:10px">▸ opens a row: month › type of works › invoice (orders: month › bucket › order; depreciation and deductions: month › cost element), a tick on each – nothing is added without a tick. The buttons tick or untick all at once. Your ticks and “Don't add this month” are saved as your decision.</p></div>
<div class="stpbr"><div class="stpk" style="border:0">BRIDGE</div><div><span>CJI3 cost</span><b>${fmt(META.cost)}</b></div><div><span class="add" style="color:#1B7A34">+ Added</span><b style="color:#1B7A34">${add ? '+' + fmt(add) : '0'}</b></div><div><span style="color:#B42318">− Taken out</span><b style="color:#B42318">${out ? '−' + fmt(out) : '0'}</b></div>${Math.abs(R.pend) >= 0.5 ? `<div title="dated after the cut date – counted next month"><span>− After the cut date (Pending)</span><b>−${fmt(R.pend)}</b></div>` : ''}<div class="tot"><span>= To date</span><span>${fmt(R.toDate)}</span></div><div style="border:0"><span>Difference to CJI3</span><b style="color:${ok ? '#1B7A34' : '#B42318'}">${ok ? '0.00 ✓' : fmt2(R.diff)}</b></div></div></div></div>`;
}
// depreciation / client deductions, opened: month › cost element, a tick per month – "in the cost" (the Tool decides them by month)
function stpMonths(K) {
  const D = K === 'dep',
    M = D ? R.depM : R.cdM,
    keys = [...M.keys()].sort((a, b) => (a === 'a' ? 1 : b === 'a' ? -1 : +a - +b)),
    // the cost elements of a month: [name, GL, amount, in the cost?, item key (depreciation: a tick of its own)]
    els = (k) =>
      D
        ? BK[DEPI].items
            .filter((it) => it.da && Math.abs(it.da.get(k) || 0) >= 0.005)
            .map((it) => [itemCode(it), '', it.da.get(k), !R.depOffL(k, it.k) && it.inc !== 'No', it.k])
        : [...R.cdG.values()]
            .filter((x) => Math.abs(x.m.get(k) || 0) >= 0.005)
            .map((x) => [x.name, x.gl, x.m.get(k), R.cdOnL(k, x.gl), x.gl]),
    ck = (st, key, tip) =>
      `<button class="stpck" role="checkbox" aria-checked="${st}" data-stpm="${esc(key)}" title="${esc(tip)}"><i>${st === true ? '✓' : st === 'mixed' ? '–' : ''}</i></button>`,
    rows = [];
  keys.forEach((k) => {
    const xs = els(k),
      nIn = xs.filter((x) => x[3]).length,
      st = nIn === xs.length ? true : nIn ? 'mixed' : false,
      inAmt = xs.reduce((s, x) => s + (x[3] ? x[2] : 0), 0),
      nk = K + '|' + k;
    rows.push(
      `<tr class="l0"><td>${ck(st, K + '|' + k, st === true ? 'In the cost – click to take this month out' : 'Click to count the whole month')}</td><td><button class="stpopn" data-stpn="${esc(nk)}" aria-expanded="${STPA.node.has(nk)}">${esc(depLab(k))} · ${plural(xs.length, 'cost element')}</button></td><td></td><td class="n">${fmt(M.get(k).all)}</td><td class="n">${Math.abs(inAmt) >= 0.5 ? fmt(inAmt) : '–'}</td><td>${st === true ? 'in the cost' : st ? `<span style="color:#B45309">${nIn} of ${xs.length} in the cost</span>` : `<span style="color:#B42318">${D ? 'taken out' : 'with the revenue'}</span>`}</td></tr>`
    );
    if (STPA.node.has(nk))
      xs.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).forEach(([n, g, v, on, ik]) =>
        rows.push(
          `<tr class="l2"><td>${ck(on, (D ? 'depi|' : 'cdi|') + k + '|' + ik, on ? 'In the cost – click to take it out of ' + depLab(k) : 'Click to count it in ' + depLab(k))}</td><td><bdi>${esc(n)}</bdi></td><td>${esc(g)}</td><td class="n">${fmt(v)}</td><td class="n">${on ? fmt(v) : '–'}</td><td>${on ? '' : `<span style="color:#B42318">${D ? 'taken out' : 'with the revenue'}</span>`}</td></tr>`
        )
      );
  });
  return `<tr class="stpdet k-${D ? 'dp' : 'cd'}"><td></td><td colspan="6"><table class="stpt" style="margin:0"><thead><tr><th style="width:40px">In</th><th>Month › cost element</th><th>${D ? '' : 'GL'}</th><th class="n">Amount</th><th class="n">In the cost</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></td></tr>`;
}
// one cost element in one month in or out of the cost (depreciation, key 'month|item'); a whole month out stays one key
function stpDepItem(k, ik) {
  const its = BK[DEPI].items.filter((it) => it.da && Math.abs(it.da.get(k) || 0) >= 0.005).map((it) => it.k),
    pick = new Set(ST.depx.mode === 'all' ? [...R.depM.keys()] : ST.depx.pick || []);
  if (pick.has(k)) {
    // the whole month was out: it stays out, but this one comes back
    pick.delete(k);
    its.filter((x) => x !== ik).forEach((x) => pick.add(k + '|' + x));
  } else pick.has(k + '|' + ik) ? pick.delete(k + '|' + ik) : pick.add(k + '|' + ik);
  // every cost element of the month out: one key for the month
  if (its.length && its.every((x) => pick.has(k + '|' + x))) {
    its.forEach((x) => pick.delete(k + '|' + x));
    pick.add(k);
  }
  const it = BK[DEPI].items.find((x) => x.k === ik),
    out = pick.has(k) || pick.has(k + '|' + ik);
  depSet('pick', pick, (out ? 'Excluded depreciation ' : 'Counted depreciation ') + (it ? itemCode(it) + ' · ' : '') + depLab(k));
}
// one GL of the client deductions in one month counted or not (key 'month|GL'); a whole month counted stays one key
function stpCdItem(k, gl) {
  const months = [...R.cdM.keys()],
    gls = [...R.cdG.values()].filter((x) => Math.abs(x.m.get(k) || 0) >= 0.005).map((x) => x.gl),
    on = new Set(ST.cdx.mode === 'all' ? months : ST.cdx.mode === 'pick' ? ST.cdx.pick || [] : []);
  if (on.has(k)) {
    // the whole month was counted: it stays counted, but this GL goes back to the revenue
    on.delete(k);
    gls.filter((x) => x !== gl).forEach((x) => on.add(k + '|' + x));
  } else on.has(k + '|' + gl) ? on.delete(k + '|' + gl) : on.add(k + '|' + gl);
  if (gls.length && gls.every((x) => on.has(k + '|' + x))) {
    gls.forEach((x) => on.delete(k + '|' + x));
    on.add(k);
  }
  const full = months.every((m) => on.has(m)),
    inNow = on.has(k) || on.has(k + '|' + gl);
  cdSet(
    on.size ? (full ? 'all' : 'pick') : 'none',
    full ? [] : on,
    (inNow ? 'Counted client deductions ' : 'Excluded client deductions ') + gl + ' · ' + depLab(k)
  );
}
// a decision button on the Adjust list
function stpDecide(a) {
  const [k, v] = a.split(':');
  if (k === 'c' || k === 'o') {
    ST.unsView = k;
    unsSet(
      v === 'cut' ? 'cut' : 'pick',
      [],
      (k === 'c' ? 'Pending subcontractor invoices' : 'Orders not settled') +
        (v === 'cut'
          ? ': all ticked to ' + R.repLab
          : ': not added this month' + (R.unsInK[k] ? ' – your ticks cleared (Undo brings them back)' : ''))
    );
  } else if (k === 'dep')
    depSet(v === 'out' ? 'all' : 'pick', [], v === 'out' ? 'Depreciation: all excluded' : 'Depreciation: kept in the cost');
  else if (k === 'own') {
    const xs = ownStats().list.filter((x) => x.yes && !x.rate);
    change(
      xs.map((x) => ({ t: 'ownset', k: x.it.k, v: 'no' })),
      'Owner-supplied material: ' + plural(xs.length, 'item') + ' without a rate left out'
    );
  } else if (k === 'cd')
    cdSet(v === 'in' ? 'all' : 'none', [], v === 'in' ? 'Client deductions: all counted' : 'Client deductions: all excluded');
}
// ---- Code (R3, owner 12 Dec 2026): the coding order – 1 previous report › 2 by hand › 3 unique list › 4 mapping rules – and how
// every item got its codes. "By hand" is recorded from now on (ST.cby); older codes show where they most likely came from.
const STP_CBY = [
  ['Previous report', '#4F46E5', 'the codes came with last month’s report'],
  ['By hand', '#DB2777', 'Hand coded: a single SAP transaction line coded by you (Transaction lines) – it wins over its item'],
  ['By item', '#16A34A', 'the item coded once (By item) – all its lines take it'],
  ['Mapping rules', '#0284C7', 'the GL list, the WBS rules or the Indirect presets'],
  ['Earlier, not recorded', '#94A3B8', 'coded before the way was recorded'],
  ['To code', '#F59E0B', 'a code is still missing'],
];
// how an item got its codes (owner, R3): typed on the item this month · last month's report · the unique list · the rules
function codedBy(it) {
  if (statusOf(it) !== 'Coded') return 'To code';
  const k = BK[it.bi].id + '|' + it.k;
  if (ST.cby[k]) return 'By item';
  if (HASPREV && !ITNEW.has(k)) return 'Previous report';
  const rk = ruleKeyOf(it),
    r = rk && ST.crules[rk];
  if (r && Object.entries(r).every(([f, v]) => it[f] === v)) return 'By item';
  if ((it.n > 0 && it.nw === it.n) || (it.pkg && isIndPkg(it.pkg))) return 'Mapping rules';
  return 'Earlier, not recorded';
}
// counts and To date per way for one bucket (-1 = all); the lines you coded yourself move from their item's way to By hand
function stpCby(bi) {
  const m = new Map(STP_CBY.map(([n]) => [n, { n: 0, a: 0 }]));
  BK.forEach((b, j) => {
    if (bi >= 0 && j !== bi) return;
    b.items.forEach((it) => {
      if (it.inc === 'No') return;
      const x = m.get(codedBy(it));
      x.n++;
      x.a += it.td; // signed, as the Σ To date of the table
    });
  });
  if (R.hand)
    for (let i = 0; i < R.hand.length; i++) {
      if (!R.hand[i] || L.b[i] < 0 || (bi >= 0 && L.b[i] !== bi)) continue;
      const it = BK[L.b[i]].items[L.it[i]];
      if (it.inc === 'No') continue;
      m.get(codedBy(it)).a -= L.amt[i];
      const h = m.get('By hand');
      h.n++;
      h.a += L.amt[i];
    }
  return m;
}
// the Code step (owner, R3 v4): like Files – no left menu; the buckets are sheet tabs, the look-ups on the right
const STP_LOOK = ['pkl', 'rlist', 'res:x'],
  // short names in the bar's narrow parts
  STP_CBS = {
    'Previous report': 'Prev.',
    'By hand': 'Hand coded',
    'By item': 'By item',
    'Mapping rules': 'Rules',
    'Earlier, not recorded': 'Earlier',
    Open: 'Open',
  },
  // short names on the sheet tabs (the full name is the tab's tip)
  STP_TABN = {
    'All buckets': 'All',
    'Subcontractor deductions': 'Sub. deductions',
    'Equipment / fuel': 'Equipment',
    'Fleet / transport': 'Fleet',
    'Fleet / transportation': 'Fleet',
    'Resources mapping': 'Resource map',
    'Pending subcontractor invoices': 'Pending invoices',
    'Owner-supplied material': 'Owner material',
  };
// ---- the sheet tabs of every step (owner, UI standard 12 Dec 2026): no side menu; the second level is a row of small tabs
const STPLG = {}; // the last page opened in each Reports group
const stpGrpOf = (m) => modGroups(m).find(([, its]) => its.some(([go]) => modIs(go)));
const stpBadge = (go) => {
  const b = modBadge(go);
  return b ? `<b class="${b[1]}"${b[2] ? ` title="${esc(b[2])}"` : ''}>${esc(b[0])}</b>` : '';
};
function stpTabs(m) {
  if (m.k === 'cod') return stpCodTabs(m);
  const tab = (go, l, d, on, badge) =>
    `<button class="dtab${on ? ' on' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}" role="tab" aria-selected="${on}"${on ? ' aria-current="page"' : ''}>${esc(l)}${badge || ''}</button>`;
  if (m.k === 'act') {
    const cur = stpGrpOf(m);
    if (cur) STPLG[cur[0]] = (cur[1].find(([go]) => modIs(go)) || [])[0];
    return modGroups(m)
      .map(([g, its]) => {
        const go = STPLG[g] || its[0][0],
          bd = its.map(([x]) => modBadge(x)).find((b) => b && b[1] !== 'ok'); // a warning of any page shows on its group
        return tab(go, g, its.map(([, l]) => l).join(' · '), cur && cur[0] === g, bd ? `<b class="${bd[1]}">${esc(bd[0])}</b>` : '');
      })
      .join('');
  }
  let its = modItems(m);
  if (m.k === 'adj' && teamPart()) its = its.filter(([go]) => teamAdj(teamPart()).includes(go)); // a part: its own decisions
  if (m.k === 'adj') its.sort((a, b) => STP_ADJO.indexOf(a[0]) - STP_ADJO.indexOf(b[0])); // the owner's order
  const h = its.map(
    ([go, l, , d]) =>
      (m.k === 'split' && go === 'rules:g'
        ? '<span class="dtsep" title="The mapping rules – they put every CJI3 line in a bucket">Rules ›</span>'
        : '') + tab(go, STP_TABN[l] || l, d, modIs(go), go === 'uml' ? stpUmlBadge() : go === 'cmp' ? stpCmpBadge() : stpBadge(go))
  );
  // Adjust: the owner's 7 tabs – Asset depreciation greyed when the project has none
  if (m.k === 'adj' && !teamPart() && !its.some(([go]) => go === 'dep'))
    h.splice(
      Math.max(
        0,
        its.findIndex(([go]) => go === 'cdx' || go === 'adjl')
      ),
      0,
      '<button class="dtab" disabled title="No asset depreciation in this project – nothing to decide" role="tab" aria-selected="false">Asset depreciation<b>–</b></button>'
    );
  return h.join('');
}
const STP_ADJO = ['adjo', 'uns:c', 'uns:o', 'own', 'dep', 'cdx', 'adjl'];
// the second level: Code's 4 ways · the pages of a Reports group
function stpSecond(m) {
  if (m.k === 'cod') return stpLook() ? '' : stpWays();
  if (m.k !== 'act') return '';
  const g = stpGrpOf(m);
  if (!g || g[1].length < 2) return '';
  return `<div class="stabs" role="tablist" aria-label="${esc(g[0])}">${g[1]
    .map(([go, l, , d]) => {
      const on = modIs(go);
      return `<button class="stab${on ? ' on' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}" role="tab" aria-selected="${on}">${esc(l)}${stpBadge(go)}</button>`;
    })
    .join('')}</div>`;
}
// the title: step · tab (· page), and the line under it says what the page is for
function stpTitle() {
  if (TEAM_PG.includes(ST.tab)) return teamTitle();
  if (teamPart() && ST.tab === 'files') return ['Files · ' + teamPart().n, 'CJI3 and the files of ' + teamPart().n];
  const m = modNow(),
    its = modItems(m),
    it = its.find(([go]) => modIs(go));
  if (m.k === 'cod') {
    if (stpLook()) return ['Code · ' + (STP_TABN[it[1]] || it[1]), it[3] || ''];
    const w = stpWay(),
      bn = ST.bk >= 0 ? bkName(BK[ST.bk].id) : 'All buckets',
      wn = ['Previous report', 'Transaction lines', 'By item', 'Mapping rules'][w - 1];
    return ['Code · ' + (w === 4 ? wn + (it ? ' · ' + it[1] : '') : (STP_TABN[bn] || bn) + ' · ' + wn), STP_WAYL[w - 1]];
  }
  if (teamPart() && TEAM_CHK[teamPart().n] && modIs(TEAM_CHK[teamPart().n][0]))
    return [TEAM_CHK[teamPart().n][1] + ' · ' + teamPart().n, TEAM_CHK[teamPart().n][2]]; // team: the part's check step
  if (m.k === 'act' && teamPart()) return ['Reports · ' + (it ? it[1] : m.n) + ' · ' + teamPart().n, (it && it[3]) || '']; // team: the part's report
  if (m.k === 'act') {
    const g = stpGrpOf(m);
    return [m.n + (g ? ' · ' + g[0] + (g[1].length > 1 && it ? ' · ' + it[1] : '') : ''), (it && it[3]) || ''];
  }
  const tn = it ? STP_TABN[it[1]] || it[1] : '';
  return [m.n + (tn && tn !== m.n ? ' · ' + tn : ''), (it && it[3]) || ''];
}
const STP_WAYL = [
  'the items whose codes came with last month’s report',
  'every SAP transaction line – code a single line when it differs from its item; it wins',
  'every item once – all its lines take the code, new lines too',
  'the GL list, the WBS rules and the Indirect presets – they code what nothing above has coded (every bucket)',
];
function stpCodTabs(m) {
  const its = modItems(m),
    look = STP_LOOK.includes(its.find(([go]) => modIs(go)) && its.find(([go]) => modIs(go))[0]),
    tab = ([go, l, , d], on) => {
      const b = modBadge(go);
      return `<button class="dtab${on ? ' on' : ''}${STP_LOOK.includes(go) ? ' lk' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}" role="tab" aria-selected="${on}"${on ? ' aria-current="page"' : ''}>${esc(STP_TABN[l] || l)}${b && !STP_LOOK.includes(go) ? `<b class="${b[1]}">${esc(b[0])}</b>` : ''}</button>`;
    },
    bks = its.filter(([go]) => go.startsWith('bk:') && teamBk(+go.slice(3))); // a part sees its own buckets
  return (
    bks.map((x) => tab(x, !look && ST.tab !== 'rules' && ST.bk === +x[0].slice(3))).join('') + // the rules are for every bucket: no bucket lit
    '' // the look-ups are quiet links on the How row (calm design)
  );
}
// the Code step opens on the first bucket with items still to code (owner's loop: Material first), else All
const stpFirstBk = () => {
  const i = BK.findIndex((b, j) => (leftStats().bk[j] || {}).n);
  return 'bk:' + i;
};
const stpLook = () => STP_LOOK.some((go) => modIs(go));
// which way is on screen: 1 Previous report · 2 By hand – lines · 3 By item · 4 Mapping rules
function stpWay() {
  if (ST.tab === 'rules') return 4;
  if (ST.tab === 'lines') return 2;
  const f = ST.tab === 'cod' && vs().f.cby;
  return f && f.set.has('Previous report') ? 1 : 3;
}
// the 4 ways of the bucket on screen and how it is coded (a bar on every Code page)
function stpWays() {
  const bi = ST.bk,
    m = stpCby(bi),
    w = stpWay(),
    bn = bi >= 0 ? bkName(BK[bi].id) : 'all buckets',
    pv = m.get('Previous report').n,
    op = m.get('To code').n,
    hd = m.get('By hand').n,
    way = (i, n, cnt, cls, dis, tip) =>
      `<button class="stab${w === i ? ' on' : ''}" style="--wc:${STP_CBY[i - 1][1]}" data-stpw="${i}" role="tab" aria-selected="${w === i}"${dis ? ' disabled' : ''} title="${esc(tip)}">${esc(n)}${cnt !== '' ? `<b class="${cls}">${esc(cnt)}</b>` : ''}</button>`,
    tot = [...m.values()].reduce((s, x) => s + Math.max(0, x.a), 0),
    bar = STP_CBY.filter(([n]) => m.get(n).a >= 0.5)
      .map(([n, c]) => {
        const x = m.get(n),
          p = tot ? (100 * Math.max(0, x.a)) / tot : 0;
        return `<div data-stpcb="${esc(n)}" style="flex:${Math.max(p, 0.6)};background:${c}${n === 'To code' ? ';color:#3b2a00' : ''}" title="${esc(n)} · ${fmt(x.a)} · ${p.toFixed(1)}%${n === 'By hand' ? '' : ' – click to show only these items'}">${p >= 22 ? `${esc(n)} ${Math.round(p)}%` : p >= 6 ? `${STP_CBS[n]} ${Math.round(p)}%` : ''}</div>`;
      })
      .join(''),
    rules =
      w === 4
        ? `<div class="stabs l3" role="tablist" aria-label="Mapping rules">${(MODS.find((x) => x.k === 'cod').g.find(
            ([g]) => g === 'Rules'
          ) || ['', []])[1]
            .map(
              ([go, l, , d]) =>
                `<button class="stab${modIs(go) ? ' on' : ''}" data-stpr="${esc(go)}" role="tab" aria-selected="${modIs(go)}" title="${esc(d || l)}">${esc(l)}${stpBadge(go)}</button>`
            )
            .join('')}</div>`
        : '';
  // calm design (owner, 15 Dec 2026): How: the 3 ways (no numbers), the look-ups as quiet links, one line on what the way does
  const looks = modItems(MODS.find((x) => x.k === 'cod'))
      .filter(([go]) => STP_LOOK.includes(go) && (go === 'pkl' || BK.some((b, i) => b.id === 'Material' && teamBk(i))))
      .map(
        ([go, l, , d]) =>
          `<button class="clk${modIs(go) ? ' on' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}">${esc(STP_TABN[l] || l)}</button>`
      )
      .join(''),
    hint = [
      pv
        ? `<b>${plural(pv, 'item')}</b> took their codes from last month’s report – look them over, change a code here if it is wrong`
        : STP_WAYL[0],
      'Every SAP line takes its item’s code – code a <b>single line</b> here only when it differs from its item: it shows as Hand coded (pink) and wins',
      'Every item once – its code goes to all its lines, new lines too',
      STP_WAYL[3],
    ][w - 1];
  return `<div class="cway"><span class="lbl">How:</span><div class="stabs" role="tablist" aria-label="The way to code ${esc(bn)} – in your order">${way(1, 'Previous report', pv ? pv.toLocaleString('en-US') : HASPREV ? '0' : '', 'ok', !pv, pv ? 'Items whose codes came with last month’s report – show them' : 'Optional – no item of ' + bn + ' took its codes from last month’s report (read last month’s register in step 1 Files)')}${way(2, 'Transaction lines', hd ? hd.toLocaleString('en-US') : '', 'ok', false, 'Every SAP transaction line of ' + bn + ' – code a single line when it differs from its item; it wins')}${way(3, 'By item', op ? op.toLocaleString('en-US') : '✓', op ? 'w' : 'ok', false, 'Every item of ' + bn + ' once – all its lines take the code, new lines too')}</div><span class="sp"></span>${looks}</div>${rules}<div class="chint">${hint}</div><div class="stphb" aria-hidden="true">${bar}</div>`;
}
// the Status column on the Code tables (owner, calm design): how each row got its codes – a filter ▾ like every column.
// Names as the owner reads them: Previous report · By item · Hand coded (a line coded by itself) · Left (no code yet)
const STP_SHOW = { 'By hand': 'Hand coded', 'To code': 'Left', 'Earlier, not recorded': 'Earlier' };
const stpShow = (n) => STP_SHOW[n] || n;
function stpCbyCol(D) {
  if (D.cols.some((c) => c.k === 'cby')) return;
  const col = (n) => (n === 'To code' ? '#b45309' : (STP_CBY.find((y) => y[0] === n) || [n, '#94A3B8'])[1]),
    way = (r) => (r.i !== undefined && R.hand[r.i] ? 'By hand' : codedBy(r.it)); // a line you coded yourself: Hand coded
  D.cols = D.cols.filter((c) => c.k !== 'st'); // the old Coded / Not coded column: Status says it, and how
  // To date / Amount next to the codes, so it is on screen at 1366 (UI review, calm design)
  const ti = D.cols.findIndex((c) => c.l === 'To date' || c.l === 'Amount'),
    pi = D.cols.findIndex((c) => c.k === 'pkg');
  if (ti > pi && pi >= 0) D.cols.splice(pi, 0, D.cols.splice(ti, 1)[0]);
  const at = D.cols.findIndex((c) => c.k === 'pkg');
  D.cols.splice(at >= 0 ? at : D.cols.length, 0, {
    k: 'cby',
    l: 'Status',
    tip: 'How the codes came: Previous report (last month) · By item (the item once) · Hand coded (this line by itself – it wins) · Left (no code yet)',
    w: 150,
    v: (r) => (r.it ? stpShow(way(r)) : ''),
    h: (r) => {
      if (!r.it) return '<td></td>';
      const n = way(r),
        d = n === 'By item' ? ST.cby[BK[r.it.bi].id + '|' + r.it.k] : '';
      // half coded (a PKG typed, no cost element yet): say what is still missing, not only "Left"
      const FN = { pkg: 'PKG', mnl: 'MNL', ce: 'cost element' },
        miss = n === 'To code' ? codeF(r.it.bi).filter((f) => !r.it[f]) : [],
        half = miss.length && miss.length < codeF(r.it.bi).length;
      const t = (n === 'To code' ? '● ' : '✓ ') + stpShow(n); // short: what is still missing is in the tip
      return `<td><span class="stpcbt" style="--c:${col(n)}" title="${esc(half ? 'Still needs ' + miss.map((f) => FN[f]).join(' + ') + ' – the item counts as coded once every code is in' : (STP_CBY.find((y) => y[0] === n) || ['', '', ''])[2])}${d ? ' · ' + esc(dLong(d)) : ''}">${esc(t)}</span></td>`;
    },
  });
  // a coded row reads green, a line coded by itself pink (owner, calm design)
  const rc = D.rowCls;
  D.rowCls = (r) => {
    const n = r.it ? way(r) : '';
    return (rc ? rc(r) + ' ' : '') + (n === 'By hand' ? 'cdhd' : n && n !== 'To code' ? 'cdok' : '');
  };
}
function renderStepPage() {
  // keep the keyboard focus on the same control after the page is drawn again
  const a = document.activeElement,
    fk =
      a && a.closest && a.closest('#last')
        ? ['stpa', 'stpn', 'stpt', 'stpm', 'stpd', 'stpf', 'stpgo'].find((k) => a.dataset && a.dataset[k] !== undefined)
        : '',
    fv = fk ? a.dataset[fk] : '';
  $('last').innerHTML = TEAM_PG.includes(ST.tab)
    ? teamPage()
    : ST.tab === 'csum'
      ? stpCsum()
      : ST.tab === 'split'
        ? stpSplit()
        : ST.tab === 'uml'
          ? stpUml()
          : ST.tab === 'cmp'
            ? stpCmp()
            : ST.tab === 'xport'
              ? stpExport()
              : ST.tab === 'adjo'
                ? stpAdj()
                : stpFiles();
  if (fk) {
    const b = [...$('last').querySelectorAll('[data-' + fk + ']')].find((x) => x.dataset[fk] === fv);
    if (b) b.focus();
  }
}
// capture: the page's own figure clicks (the drill-down) must not open on these buttons
document.addEventListener(
  'click',
  (e) => {
    // on the Month page only its Adjust table is theirs
    if (!SUI && !(MUI && ST.tab === 'tmonth' && e.target.closest('.mxadj'))) return;
    const f = e.target.closest('[data-stpf]');
    if (f) {
      e.stopPropagation();
      const k = f.dataset.stpf;
      STPF.fold.has(k) ? STPF.fold.delete(k) : STPF.fold.add(k);
      renderStepPage();
      return;
    }
    const c = e.target.closest('[data-stpcod]');
    if (c) {
      e.stopPropagation();
      // the part's bucket with the most left to code
      const p = STP_PARTS.find((x) => x.n === c.dataset.stpcod),
        ls = leftStats(),
        bs = BK.map((b, i) => i).filter((i) => p && p.b.includes(BK[i].id)),
        bi = bs.sort((a, b) => ((ls.bk[b] && ls.bk[b].n) || 0) - ((ls.bk[a] && ls.bk[a].n) || 0))[0] ?? -1;
      // another step opens as a pop-up (owner, UI standard): after this click, so the pop-up sees where you came from
      setTimeout(() => {
        CURMOD = 'cod';
        modGo(bi >= 0 ? 'bk:' + bi : 'sec:cod');
      });
      return;
    }
    const cb = e.target.closest('[data-stpcb]');
    if (cb) {
      e.stopPropagation();
      const n = cb.dataset.stpcb;
      if (n === 'By hand') {
        ST.tab = 'lines'; // the lines you coded are on Transaction lines
        render();
        return;
      }
      if (ST.tab !== 'cod') ST.tab = 'cod';
      const on = !!n && !(vs().f.cby && vs().f.cby.set.has(n));
      if (ST.next && on && n !== 'To code') ST.next = false; // a coded way: show all, not only To code (the view changes first)
      const f = vs().f;
      if (on) f.cby = { set: new Set([n]) };
      else delete f.cby;
      render();
      return;
    }
    const wy = e.target.closest('[data-stpw],[data-stpr]');
    if (wy) {
      e.stopPropagation();
      PEEK.click = null; // Code's ways switch the table – never a pop-up (this runs before the pop-up sees the click)
      sel.clear();
      if (wy.dataset.stpr) modGo(wy.dataset.stpr);
      else {
        const i = +wy.dataset.stpw;
        if (i === 4)
          modGo('rules:' + (MRV.tab || 'g')); // back on the rule page you left
        else {
          ST.tab = i === 2 ? 'lines' : 'cod';
          if (i !== 2) {
            if (i === 1) ST.next = false;
            const f = vs().f;
            if (i === 1) f.cby = { set: new Set(['Previous report']) };
            else if (f.cby && f.cby.set.has('Previous report')) delete f.cby;
          }
          render();
          $('wrap').scrollTop = 0;
        }
      }
      const b = document.querySelector(wy.dataset.stpr ? `[data-stpr="${wy.dataset.stpr}"]` : `[data-stpw="${wy.dataset.stpw}"]`);
      if (b) b.focus();
      return;
    }
    const a = e.target.closest('[data-stpa],[data-stpn],[data-stpt],[data-stpm],[data-stpd],[data-stpgo]');
    if (a) {
      e.stopPropagation();
      const d = a.dataset;
      if (d.stpa) STPA.open.has(d.stpa) ? STPA.open.delete(d.stpa) : STPA.open.add(d.stpa);
      else if (d.stpn) STPA.node.has(d.stpn) ? STPA.node.delete(d.stpn) : STPA.node.add(d.stpn);
      else if (d.stpt) {
        const V = d.stpt[0];
        ST.unsView = V;
        R.unsT = unsTree(V);
        R.unsVis = new Map(); // no filter here: a tick takes every line of the row
        unsTick(d.stpt.slice(2));
      } else if (d.stpm)
        d.stpm.startsWith('cdi|')
          ? stpCdItem(d.stpm.split('|')[1], d.stpm.split('|').slice(2).join('|'))
          : d.stpm.startsWith('depi|')
            ? stpDepItem(d.stpm.split('|')[1], d.stpm.split('|').slice(2).join('|'))
            : d.stpm.startsWith('dep|')
              ? depToggle(d.stpm.slice(4))
              : cdToggle(d.stpm.slice(3));
      else if (d.stpd) stpDecide(d.stpd);
      else if (d.stpgo) return modGo(d.stpgo);
      if (ST.tab === 'adjo') renderStepPage();
      else if (MUI && ST.tab === 'tmonth') mcDraw();
      return;
    }
    if (e.target.closest('[data-stpx]')) $('bExport').click();
  },
  true
);
