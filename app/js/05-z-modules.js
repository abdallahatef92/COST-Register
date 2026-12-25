// =====================================================================================  two-layer navigation: the modules on top, the module's pages on the left
// Top bar = the main modules (Data · Data adjustment · Coding · Actual · Budget · Forecast · Client Invoices · Mapping). Left pane = the pages and reports of
// the module picked, in groups. The month close (1 Update › 2 Code › 3 Decide › 4 Forecast) is a strip under the top bar –
// each step opens its page in its module. The pages themselves (and their own tabs) are unchanged.
// A left item is a "go" spec: a page id, 'sec:<step>' (a month-close step), 'rules:<tab>', 'res:x', 'sub:reg', 'rates', 'gl'.
const MODS = [
  {
    k: 'data',
    n: 'Data',
    g: [
      [
        'Files',
        [
          // owner, 5.43: these are the sheet tabs of the Data page (no left menu) – in this order; Data opens on SAP files
          ['dguide', 'How it works', '?', 'the tool on one picture – where you are this month; click a box to go there'],
          ['sec:chk', 'SAP files', '◎', 'what to run in SAP, what is in, what it covers'],
          ['dcov', 'CJI3 coverage', '▥', 'which posting dates CJI3 covers, month by month – cost and revenue apart'],
          ['chk', 'Checks', '✓', 'every check that the register ties to CJI3'],
          ['sub:bridge', 'Bridge to CJI3', '⇄', 'subcontractor invoices (ZSCPRG01) against CJI3, invoice by invoice'],
          ['dlog', 'Data log', '☰', 'every file read, what it covers and how it is merged · the updates'],
          ['data', 'Data explorer', '▦', 'every table behind the register – filter and export'],
        ],
      ],
    ],
  },
  {
    k: 'adj',
    n: 'Data adjustment',
    g: [], // filled from the register: adjustment lines, what is not in CJI3 yet, owner material, depreciation
  },
  {
    k: 'cod',
    n: 'Coding',
    g: [
      ['Buckets', []], // filled from the register: one item per bucket ('bk:<i>'), with what is left to code
    ],
  },
  {
    k: 'act',
    n: 'Actual',
    g: [
      [
        'Overview',
        [
          ['sum', 'Summary', '▤', 'the month on one screen'],
          ['mon', 'Month', '▤', 'one month: what accrued, its codes, what is left'],
          ['xpm', 'Expenses', '▤', 'every item by month'],
        ],
      ],
      [
        'Analysis',
        [
          ['flow', 'Cost flow', '↳', 'bucket › PKG'],
          ['drv', 'Cost drivers', '↳', 'rates and monthly costs'],
          ['psum', 'PKG summary', '↳', 'Direct by PKG · Indirect by cost element'],
          ['gl', 'GL · WBS', '↳', 'by cost element or WBS'],
          ['rates', 'Rates', '↳', 'rate per unit by month'],
        ],
      ],
      ['Reports', [['sub:reg', 'PO register', '▤', 'every PO and its status']]],
    ],
  },
  {
    k: 'bud',
    n: 'Budget',
    g: [
      [
        'Cost report',
        [
          ['bca', 'Cost Analysis', '◫', 'BOQ items and their resources'],
          ['bprog', 'Progress', '↳', 'done qty per BOQ item'],
        ],
      ],
      ['Analysis', [['res', 'Resources', '▤', 'ZSDPS budget against the actuals – qty and rate']]],
    ],
  },
  {
    k: 'fc',
    n: 'Forecast',
    g: [
      [
        'Month close',
        [
          ['bsum', 'All PKGs', '◫', 'EAC per PKG, grouped as your report'],
          ['bpkg', 'PKG pages', '↳', 'EVM · ETC · EAC per PKG'],
        ],
      ],
    ],
  },
  { k: 'inv', n: 'Client Invoices', g: [['Billing', [['cinv', 'Client invoices', '▤', 'invoice register · WBS × month · margin']]]] },
  {
    k: 'map',
    n: 'Mapping',
    g: [
      [
        'Mapping rules',
        [
          ['rules:g', 'GL list', '◎', 'GL → bucket · group · indirect'],
          ['rules:d', 'Document types', '↳', 'checked first'],
          ['rules:w', 'WBS rules', '↳', 'one WBS per line – its bucket and its codes'],
          ['rules:s', 'Special rules', '↳', 'the few exceptions'],
          ['rules:i', 'Indirect', '↳', 'heads and cost elements'],
          ['rules:y', 'Your rules', '↳', 'your own rules · settings'],
        ],
      ],
      [
        'Codes',
        [
          ['pkl', 'PKG names', '▦', 'the name of every PKG'],
          ['rlist', 'Resource List', '▦', 'the SAP resource codes – names the material groups'],
          ['res:x', 'Resources mapping', '↳', 'actual groups → budget groups'],
        ],
      ],
    ],
  },
];
// the module icons (line icons, as the menu's)
const MODI = ((d) =>
  Object.fromEntries(
    Object.entries(d).map(([k, v]) => [
      k,
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${v}</svg>`,
    ])
  ))({
  data: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V5.5"/><path d="M4.5 12v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V12"/>',
  cod: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  adj: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  act: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  bud: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4z"/><path d="M4 7V6a2 2 0 0 1 2-2h10v3"/><circle cx="16" cy="13.5" r="1.3"/>',
  fc: '<path d="M3 20h18"/><path d="M5 16l4-5 4 3 6-8"/><path d="M19 6h-4M19 6v4"/>',
  inv: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
  map: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M8 6h3a3 3 0 0 1 3 3v0a3 3 0 0 0 3 3M8 18h3a3 3 0 0 0 3-3v0"/>',
});
stepsMods(); // the steps preview: the 6 steps in place of the modules (05-zz-steps.js; nothing in the live Tool)
monthMods(); // the month preview: Month · Split · Mapping · Coding · Reports (05-zz-month.js; nothing in the live Tool)
const MODS_SHORT = { inv: 'Client Invoices' }; // short names for a narrower screen
let CURMOD = '';
const LASTM = {}; // the last page opened in each module (a module opens where you left it)
// the groups of a module – Coding lists the buckets of the register
function modAdj() {
  const G = [['Adjustments', [['adjl', 'Adjustment lines', '◫', 'every adjustment, line by line · CJI3 → To date']]]];
  if (HASUNS) {
    const it = [];
    if (R.unsMk && R.unsMk.o.size) it.push(['uns:o', 'Orders not settled', '↳', 'ZINTC1 charges not yet in CJI3 – add to the cost?']);
    if (R.unsMk && R.unsMk.c.size)
      it.push([
        'uns:c',
        'Pending subcontractor invoices',
        '↳',
        'subcontractor invoices (ZSCPRG01) not yet in CJI3, approved or not – add to the cost?',
      ]);
    if (it.length) G.push(['Not in CJI3 yet', it]);
  }
  if (HASOWN) G.push(['Quantity only', [['own', 'Owner-supplied material', '↳', 'materials with a quantity and no amount – value them']]]);
  const cj = [
    ...(DEPI >= 0 ? [['dep', 'Asset depreciation', '↳', 'take months of depreciation out of the cost?']] : []),
    ...(HASCD ? [['cdx', 'Client deductions', '↳', 'count the client deductions as cost? (kept with revenue unless you do)']] : []),
  ];
  if (cj.length) G.push(['In CJI3', cj]);
  if (SUI) G.unshift(['Decide', [['adjo', 'Decisions', '☰', 'one list – every adjustment and your decision']]]); // steps preview
  return G;
}
const modGroups = (m) =>
  m.k === 'adj'
    ? modAdj()
    : m.k === 'cod'
      ? m.g.map(([g, its]) =>
          g === 'Buckets'
            ? [
                g,
                [
                  // lines of every bucket (Month › a part, WBS rules › Lines): "All buckets" on top, lit
                  ['bk:-1', 'All buckets', '▦', 'every item of every bucket in one list (Items · SAP transaction lines)'],
                  ...BK.map((b, i) => ['bk:' + i, bkName(b.id), '◫', bkName(b.id) + ' – give its items their PKG, MNL and cost element']), // full names (5.39)
                ],
              ]
            : [g, its]
        )
      : m.g;
const modItems = (m) => modGroups(m).flatMap(([, its]) => its);
// does a go spec match the page on screen?
function modIs(go) {
  const t = ST.tab,
    rv = typeof RESV !== 'undefined' ? RESV.tab : 'm';
  if (go.startsWith('uns:')) return t === 'uns' && ST.unsView === go.slice(4);
  if (go.startsWith('bk:')) return secOf(t) === 'cod' && (t === 'sub' ? SUBI : ST.bk) === +go.slice(3);
  if (go === 'sec:chk') return t === 'last'; // its pages behind it are their own items (owner 5.41: one navigation)
  if (go.startsWith('sec:')) return secOf(t) === go.slice(4);
  if (go.startsWith('rules:')) return t === 'rules' && (typeof MRV !== 'undefined' ? MRV.tab : 'g') === go.slice(6);
  if (go === 'res:x') return t === 'res' && rv === 'x';
  if (go === 'res') return t === 'res' && rv !== 'x';
  if (go === 'sub:reg') return t === 'sub' && ST.sub === 'reg';
  if (go === 'sub:bridge') return t === 'sub' && ST.sub === 'bridge';
  if (go === 'chk') return t === 'chk';
  if (go === 'rates') return t === 'mrate' || (t === 'sub' && ST.sub === 'pkg');
  if (go === 'gl') return t === 'gl' || t === 'wbs';
  if (go === 'bpkg') return t === 'bpkg';
  return t === go;
}
// the module of the page on screen: the one picked if the page is in it, else the first module that has it
function modNow() {
  const cur = MODS.find((m) => m.k === CURMOD);
  if (cur && modItems(cur).some(([go]) => modIs(go))) return cur;
  return MODS.find((m) => modItems(m).some(([go]) => modIs(go))) || cur || MODS[2];
}
// open a go spec
function modGo(go) {
  sel.clear();
  if (go.startsWith('sec:')) return goSec(go.slice(4));
  if (go.startsWith('uns:')) {
    ST.tab = 'uns';
    ST.unsView = go.slice(4);
    render();
    $('wrap').scrollTop = 0;
    return;
  }
  if (go.startsWith('bk:')) {
    // a bucket: its Items (or SAP lines, if you were on them)
    ST.bk = +go.slice(3);
    ST.tab = ST.tab === 'lines' ? 'lines' : 'cod';
    render();
    $('wrap').scrollTop = 0;
    return;
  }
  if (go.startsWith('rules:')) {
    MRV.tab = go.slice(6);
    ST.tab = 'rules';
  } else if (go === 'res:x') {
    RESV.tab = 'x';
    ST.tab = 'res';
  } else if (go === 'res') {
    if (RESV.tab === 'x') RESV.tab = 'm';
    ST.tab = 'res';
  } else if (go === 'sub:reg') {
    ST.tab = 'sub';
    return goSub('reg');
  } else if (go === 'sub:bridge') {
    ST.tab = 'sub';
    return goSub('bridge');
  } else if (go === 'rates') {
    if (ST.rates === 's' || MATI < 0) {
      ST.tab = 'sub';
      return goSub('rate');
    }
    ST.tab = 'mrate';
    ST.bk = MATI;
  } else if (go === 'gl') ST.tab = ST.glw || 'gl';
  else if (go === 'bpkg') {
    ST.tab = 'bpkg';
    if (ST.bud) {
      const ps = budPkgs(budCalc());
      if (!ST.bpk || !ps.includes(ST.bpk)) ST.bpk = ps[0];
    }
  } else ST.tab = go;
  render();
  $('wrap').scrollTop = 0;
}
// Forecast's badge (5.39): ! = no cost report, a number = PKGs over budget, ✓ = none
function fcBadge() {
  if (!ST.bud) return ['!', 'bad', 'read the cost report in Budget first'];
  const C = budCalc(),
    n = budPkgs(C).filter((p) => budSum([...C.pk.get(p).values()]).vac < -0.5).length;
  return n ? [String(n), 'w', n + ' PKG' + (n === 1 ? '' : 's') + ' over budget – check the ETC'] : ['✓', 'ok'];
}
// the badge of a left item / a module
function modBadge(go) {
  if (go === 'sec:chk') return chkBadge();
  if (go === 'split') return splitBadge(); // steps preview only
  if (go === 'sec:cod') {
    const n = leftStats().n;
    return n ? [n > 999 ? Math.round(n / 100) / 10 + 'k' : String(n), 'w'] : ['✓', 'ok'];
  }
  if (go === 'sec:adj') {
    const o = stepTasks('adj').filter((x) => !x.ok && !x.info).length;
    return o ? [String(o), 'w'] : ['✓', 'ok'];
  }
  if (go.startsWith('uns:')) {
    // how late the oldest month still left out is (months before the cut month)
    const v = go.slice(4),
      old = [...(R.unsMk[v] || new Map())]
        .filter(([k, e]) => k !== 'a' && R.rep - +k > 0 && Math.abs(e.all - e.on) >= 0.5)
        .map(([k]) => R.rep - +k);
    if (old.length)
      return [Math.max(...old) + ' mo late', 'w', 'the oldest month left out is ' + Math.max(...old) + ' months before the cut month'];
    const m = (go === 'uns:o' ? ST.uns : ST.unsc).mode;
    return m && m !== 'none' ? ['✓', 'ok'] : ['?', 'w', 'not decided yet – open it, then add the lines or leave them out'];
  }
  if (go === 'own') {
    const o = ownStats();
    return o.noRate
      ? [String(o.noRate), 'w', o.noRate + ' owner-supplied item' + (o.noRate === 1 ? '' : 's') + ' without your rate yet']
      : ['✓', 'ok'];
  }
  if (go === 'bk:-1') {
    const n = leftStats().n;
    return n ? [n > 999 ? Math.round(n / 100) / 10 + 'k' : String(n), 'w'] : ['✓', 'ok'];
  }
  if (go.startsWith('bk:')) {
    const x = leftStats().bk[+go.slice(3)];
    return x && x.n ? [String(x.n), 'w'] : ['✓', 'ok'];
  }
  if (go === 'bca') return ST.bud ? ['✓', 'ok'] : ['!', 'bad', 'the cost report is not read yet'];
  if (go === 'bsum') return fcBadge();
  if (go === 'bpkg') return null;
  if (go === 'rules:g') {
    const um = mapUnmapped();
    return um ? [String(um), 'bad'] : ['✓', 'ok'];
  }
  if (go === 'pkl') {
    const nn = pkNoName().length;
    return nn ? [String(nn), 'w'] : null;
  }
  if (go === 'res:x' && ST.res && typeof resData === 'function') {
    const u = (resData() || { U: [] }).U.length;
    return u ? [String(u), 'w'] : null;
  }
  return null;
}
const MODB = {
  data: 'sec:chk',
  adj: 'sec:adj',
  cod: 'sec:cod',
  bud: 'bca',
  fc: 'bsum',
  map: 'rules:g',
  ...(SUI ? { split: 'split' } : {}),
};
function renderMods() {
  const m = modNow();
  CURMOD = m.k;
  const on = modItems(m).find(([go]) => modIs(go));
  if (on) LASTM[m.k] = on[0];
  $('mods').innerHTML = MODS.map((x) => {
    const b = MODB[x.k] ? modBadge(MODB[x.k]) : null;
    return `<button class="mod${x.k === m.k && ST.tab !== 'more' ? ' on' : ''}${x.k === 'map' && !MUI ? ' right' : ''}" data-mod="${x.k}" title="${esc(x.n)}">${SUI ? `<span class="mnum">${MODS.indexOf(x) + 1}</span>` : MODI[x.k]}<span class="ml">${esc(x.n)}</span><span class="ms">${esc(MODS_SHORT[x.k] || x.n)}</span>${b ? `<b class="${b[1]}"${b[2] ? ` title="${esc(b[2])}" aria-label="${esc(b[2])}"` : ''}>${esc(b[0])}</b>` : ''}</button>`;
  }).join('');
  {
    const hs = $('hSet'),
      o = modIs('more');
    if (hs) {
      hs.classList.toggle('on', o);
      if (o) hs.setAttribute('aria-current', 'page');
      else hs.removeAttribute('aria-current');
    }
  }
  $('nmod').innerHTML =
    `<div class="nmh"><small>${esc(m.n.toUpperCase())}</small></div>` +
    modGroups(m)
      .map(
        ([g, its]) =>
          `<div class="ng">${esc(g.toUpperCase())}</div>${its
            .map(([go, l, ic, d]) => {
              const b = modBadge(go);
              return `<button class="nlk${modIs(go) ? ' on' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}"><span class="ni">${ic || '▤'}</span><span class="tx">${esc(l)}</span>${b ? `<span class="nst"${b[2] ? ` title="${esc(b[2])}" aria-label="${esc(b[2])}"` : ''}><b class="${b[1]}">${esc(b[0])}</b></span>` : ''}</button>`;
            })
            .join('')}`
      )
      .join('');
  // Data (owner, 5.43): its pages are sheet tabs on the page, like Excel – no left menu
  document.body.classList.toggle('moddata', (m.k === 'data' || SUI) && ST.tab !== 'more'); // steps preview: Split and Export have no left menu
  document.body.classList.toggle('modmx', MUI && (ST.tab === 'tmonth' || ST.tab === 'tsplit')); // month preview: cards, no left menu
  document.body.classList.toggle('modmore', ST.tab === 'more'); // Settings (⚙) is its own page: no step menu, no Back / Next (deep test 5.45)
  $('dtabs').innerHTML =
    m.k === 'data' && ST.tab !== 'more'
      ? calmDataTabs(modItems(m)) // steps preview, Project overall: Upload's tabs or CJI3 summary's (05-zz-steps-calm.js)
          .map(([go, l, , d]) => {
            const b = go === 'sec:chk' ? modBadge(go) : null; // SAP files: ✓ when every report is in and it ties
            return `<button class="dtab${modIs(go) ? ' on' : ''}" data-mgo="${esc(go)}" title="${esc(d || l)}"${modIs(go) ? ' aria-current="page"' : ''}>${esc(l)}${b ? `<b class="${b[1]}">${esc(b[0])}</b>` : ''}</button>`;
          })
          .join('')
      : SUI && ST.tab !== 'more'
        ? stpTabs(m) // steps preview: every step's pages as sheet tabs (UI standard)
        : '';
  if (SUI) {
    let w = $('stpw');
    if (!w) $('dtabs').insertAdjacentElement('afterend', (w = Object.assign(document.createElement('div'), { id: 'stpw' })));
    w.innerHTML = ST.tab !== 'more' ? stpSecond(m) : '';
    teamAfter(); // the role chip and the role's own left menu (05-zz-steps-team.js)
  }
  document.body.classList.toggle('modcod', m.k === 'cod'); // Coding: the buckets are on the left, not as tabs on top
  document.body.classList.toggle('modadj', m.k === 'adj'); // Data adjustment: its pages are on the left too
  // the month-close strip: which step you are on
  const mon = new Date(String(ST.cut) + 'T00:00:00');
  $('mcsT').textContent = 'Month close' + (isNaN(mon) ? '' : ' · ' + MON[mon.getMonth()] + '-' + String(mon.getFullYear()).slice(2));
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#hSet')) {
    CURMOD = 'data'; // the ⚙ in the top bar: Files & settings (also in the Data menu)
    modGo('more');
    return;
  }
  const md = e.target.closest('#mods [data-mod]');
  if (md) {
    const m = MODS.find((x) => x.k === md.dataset.mod);
    CURMOD = m.k;
    modGo(
      LASTM[m.k] || (m.k === 'cod' ? (SUI ? stpFirstBk() : 'sec:cod') : m.k === 'data' ? (SUI ? 'files' : 'sec:chk') : modItems(m)[0][0])
    ); // Coding opens on the bucket with the most left · Data on SAP files (5.43)
    return;
  }
  const it = e.target.closest('#nmod [data-mgo], #dtabs [data-mgo], #stpw [data-mgo], #last .stp [data-mgo]');
  if (it) {
    CURMOD = modNow().k;
    modGo(it.dataset.mgo);
  }
});
// Coding: the Group filter goes up into the title line – no row of its own, every line of the screen for the table
function modTidy() {
  const g = document.querySelector('#side .sgrp'),
    r1 = document.querySelector('#phd .r1');
  if (document.body.classList.contains('modcod') && g && r1) {
    g.classList.add('sgrp-up');
    r1.appendChild(g);
  }
}
document.addEventListener('change', (e) => {
  const g = e.target.closest('#phd [data-grpsel], #tools [data-grpsel]');
  if (!g) return;
  ST.grpSel[ST.bk] = g.value;
  if (g.value.startsWith('L3:')) vs().fold.clear(); // one level-3 group: open, its items in view
  sel.clear();
  render();
  $('wrap').scrollTop = 0;
});
// Budget / Forecast › Outside the cost report: Coding › All buckets with only those items (5.41); ✕ shows every item again
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-outbud]');
  if (!b) return;
  ST.outBud = b.dataset.outbud === 'go';
  if (ST.outBud) {
    CURMOD = 'cod';
    modGo('bk:-1');
  } else render();
});
globalThis.__MOD = { now: () => modNow().k, go: modGo, MODS }; // for the checks (test/run.js)
