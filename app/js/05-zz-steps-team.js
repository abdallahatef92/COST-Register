// =====================================================================================  team (steps preview, owner 14 Dec 2026)
// One data file per project, 5 parts: each person works in their own part, Project overall sees and edits every part.
// The role is picked from the chip in the header (kept in this browser); the left menu, the home page and the pages follow it.
// No review step: a part owner closes their part with Done. Every change is logged with the role that made it.
const TEAM = { role: 'all', view: '', menu: false };
try {
  TEAM.role = localStorage.getItem('cr.team.role') || 'all';
} catch (e) {
  /* private window: Project overall */
}
// an icon per role (owner: not a person)
const TEAM_IC = {
  all: '🏗️',
  Materials: '🧱',
  Subcontractors: '🤝',
  'G&A / Finance': '💼',
  'Internal orders': '🚚',
  Assets: '🏢',
};
// the part's Adjust pages, its own SAP files and its check (the step before Done)
const TEAM_ADJ = {
  Materials: ['own'],
  Subcontractors: ['uns:c'],
  'G&A / Finance': ['cdx', 'adjl'],
  'Internal orders': ['uns:o'],
  Assets: ['dep'],
};
const TEAM_FILES = {
  Materials: [
    ['mb52', 'MB52', 'stock on site'],
    ['me2n', 'ME2N', 'purchase orders'],
  ],
  Subcontractors: [
    ['zscprg01', 'ZSCPRG01', 'subcontractor invoices'],
    ['zscd04', 'ZSCD04', 'subcontractor deductions'],
  ],
  'Internal orders': [['zintc1', 'ZINTC1', 'internal orders not settled']],
};
const TEAM_CHK = {
  Materials: ['rates', 'Check rates', 'the same material bought at very different prices – look before you finish'],
  Subcontractors: ['sub:bridge', 'Bridge to CJI3', 'the subcontractor invoices against CJI3, invoice by invoice'],
};
// Division colours (owner, 14 Dec 2026): colour-blind safe (Paul Tol "muted" + "light"), in the tool's quiet tones, and every
// Division of the project gets one – given in code order, so a Division keeps its colour month after month
const TEAM_PAL = [
  '#332288',
  '#EE8866',
  '#44AA99',
  '#CC6677',
  '#77AADD',
  '#999933',
  '#AA4499',
  '#117733',
  '#DDCC77',
  '#882255',
  '#88CCEE',
  '#BBCC33',
  '#FFAABB',
  '#44BB99',
  '#EEDD88',
  '#AAAA00',
  '#99DDFF',
];
let TEAM_DCM = null;
function teamDcMap() {
  if (TEAM_DCM) return TEAM_DCM;
  TEAM_DCM = new Map();
  const b = BK[MATI],
    j = b ? b.cols.indexOf('Division') : -1;
  if (j >= 0)
    [...new Set(b.items.map((it) => S[it.v[j]]).filter(Boolean))].sort().forEach((d, k) => TEAM_DCM.set(d, TEAM_PAL[k % TEAM_PAL.length]));
  return TEAM_DCM;
}
const teamDc = (d) => teamDcMap().get(d) || '#94A3B8';
// a material group's Division colour (its code starts with the Division: M030201 › M03), null when it is not one
function teamGrpDc(k) {
  let best = '';
  for (const d of teamDcMap().keys()) if (d.length >= 2 && String(k).startsWith(d) && d.length > best.length) best = d;
  return best ? teamDc(best) : null;
}
const TEAM_PG = ['home', 'ulist', 'wbsv', 'pdone', 'plog'];
const teamRoles = () => [{ n: 'Project overall', k: 'all' }, ...STP_PARTS.map((p) => ({ n: p.n, k: p.n, c: p.c }))];
// the part on screen: the role's own part, or the part Project overall opened (null = the whole project)
function teamPart() {
  if (!SUI) return null;
  const n = TEAM.role === 'all' ? TEAM.view : TEAM.role;
  return (n && STP_PARTS.find((p) => p.n === n)) || null;
}
function teamRoleName() {
  return TEAM.role === 'all' ? 'Project overall' : TEAM.role;
}
// is a bucket in the part on screen (every bucket for the whole project)
function teamBk(bi) {
  const p = teamPart();
  return !p || (BK[bi] && p.b.includes(BK[bi].id));
}
const teamBks = (p) => BK.map((b, i) => i).filter((i) => p.b.includes(BK[i].id));
const teamHas = (go) => MODS.some((m) => modItems(m).some(([g]) => g === go));
const teamAdj = (p) => (TEAM_ADJ[p.n] || []).filter(teamHas);
// To date of the part on screen (the whole register when none)
const teamTd = () => {
  const p = teamPart();
  return p ? teamBks(p).reduce((s, bi) => s + BK[bi].items.reduce((t, it) => t + (it.td || 0), 0), 0) : R.toDate;
};
// the Code figures of the part on screen (the whole project when none)
function teamLs() {
  const s = leftStats(),
    p = teamPart();
  if (!p) return s;
  const b = teamBks(p).map((i) => s.bk[i]),
    a = b.reduce((t, x) => t + x.a, 0),
    l = b.reduce((t, x) => t + x.l, 0);
  return { bk: s.bk, a, l, n: b.reduce((t, x) => t + x.n, 0), pc: a ? Math.floor((100 * (a - l)) / a) : 100 };
}
const teamLeft = (p) => teamBks(p).reduce((s, i) => s + ((leftStats().bk[i] || {}).n || 0), 0);
const teamAdjOpen = (p) =>
  teamAdj(p).filter((go) => {
    const b = modBadge(go);
    return b && b[1] !== 'ok';
  }).length;
const teamDoneRec = (p) => {
  const d = ST.team && ST.team.done && ST.team.done[p.n];
  return d && d.cut === ST.cut ? d : null;
};
const teamChecked = (p) => !TEAM_CHK[p.n] || !!(ST.team && ST.team.chk && ST.team.chk[p.n] === ST.cut);
// the part's state: done (marked and still nothing left) · ready (nothing left, not marked) · working
function teamState(p) {
  const open = teamLeft(p) + teamAdjOpen(p) + (teamChecked(p) ? 0 : 1);
  return open ? 'working' : teamDoneRec(p) ? 'done' : 'ready';
}
// a change someone else made in this part
const teamOther = (x, p) => x.role && x.role !== teamRoleName() && x.part === p.n;
const teamFileIn = (src) => ((META.dlog || {}).files || []).some((f) => f.src === src);
// ---- the header: the role chip (an icon for the role, not a person)
function teamChip() {
  let c = $('tmChip');
  if (!c) {
    $('tname').insertAdjacentHTML('afterend', '<div class="tmchip" id="tmChip"></div>');
    c = $('tmChip');
  }
  const r = teamRoles(),
    me = r.find((x) => x.k === TEAM.role) || r[0];
  c.innerHTML = `<button class="tmb" data-tmr="?" aria-haspopup="menu" aria-expanded="${TEAM.menu}" title="Your role – pick the part you work on"><span class="tmi" aria-hidden="true">${TEAM_IC[me.k] || '◎'}</span><b>${esc(me.n)}</b>${
    me.k === 'all' && TEAM.view
      ? `<span class="tmv">› <span aria-hidden="true">${TEAM_IC[TEAM.view] || ''}</span> ${esc(TEAM.view)}</span>`
      : `<small>${me.k === 'all' ? 'all parts' : 'one part'}</small>`
  }<span aria-hidden="true">▾</span></button>${
    TEAM.menu
      ? `<div class="tmmenu" role="menu"><div class="tmh">I work on</div>${r
          .map(
            (x) =>
              `<button role="menuitemradio" aria-checked="${x.k === TEAM.role}" data-tmr="${esc(x.k)}"${x.c ? ` style="--c:${x.c}"` : ''}><span class="tmi" aria-hidden="true">${TEAM_IC[x.k]}</span><span>${esc(x.n)}<small>${
                x.k === 'all'
                  ? 'see and edit every part · close the cut'
                  : 'one part · ' +
                    esc(
                      STP_PARTS.find((p) => p.n === x.k)
                        .b.map(bkName)
                        .join(' · ')
                    )
              }</small></span>${x.k === TEAM.role ? '<b>✓</b>' : ''}</button>`
          )
          .join('')}<div class="tmf">Kept in this browser. Every change is logged with the role.</div></div>`
      : ''
  }`;
}
function teamSetRole(k) {
  TEAM.role = k;
  TEAM.view = '';
  TEAM.menu = false;
  try {
    localStorage.setItem('cr.team.role', k);
  } catch (e) {
    /* this session only */
  }
  ST.tab = 'home';
  render();
  $('wrap').scrollTop = 0;
}
// ---- the left menu: a different one per role
function teamNav() {
  const p = teamPart(),
    it = (go, l, ic, b, on, sub) =>
      `<button class="nlk${(on ?? modIs(go)) ? ' on' : ''}${sub ? ' tmsub' : ''}" data-mgo="${esc(go)}" title="${esc(l)}"><span class="ni">${ic}</span><span class="tx">${esc(l)}</span>${b ? `<span class="nst"${b[2] ? ` title="${esc(b[2])}"` : ''}><b class="${b[1]}">${esc(b[0])}</b></span>` : ''}</button>`,
    g = (t) => `<div class="ng">${esc(t)}</div>`,
    n = (v) => (v > 999 ? Math.round(v / 100) / 10 + 'k' : String(v));
  let h = '';
  if (!p) {
    // Project overall (owner, 16 Dec 2026): Home, the 7 steps of the month, History – the parts, the reports and the look-ups are
    // in the steps (Home's table opens a part · Reports has 6 group tabs · PKG names and Resource list are Code's look-ups)
    h =
      it('home', 'Home', '⌂', ['register', 'n']) +
      calmNavCycle(calmAllSteps(), 'Month ' + R.repLab) +
      g('History') +
      it('plog', 'Changes', '☰', ST.log.length ? [n(ST.log.length), 'n'] : null);
  } else {
    const bks = teamBks(p),
      onCod = ['cod', 'lines'].includes(ST.tab) && teamBk(ST.bk),
      others = ST.log.filter((x) => teamOther(x, p)).length;
    h =
      (TEAM.role === 'all'
        ? `<button class="nlk tmback" data-teamv="" title="Back to the whole project"><span class="ni">‹</span><span class="tx">Project overall</span></button>`
        : '') +
      it('home', 'Home', '⌂', ['cycle', 'n']) +
      calmNavCycle(calmSteps(p), 'Cycle', {
        // the look-ups of Code and Excel vs tool show under their step while you are in it (calm design: a shorter menu)
        cod:
          bks.length && (onCod || stpLook())
            ? it('pkl', 'PKG names', '·', modBadge('pkl'), null, 1) +
              (p.n === 'Materials'
                ? it('rlist', 'Resource list', '·', null, null, 1) + it('res:x', 'Resource map', '·', null, null, 1)
                : '')
            : '',
        done: ['pdone', 'cmp'].includes(ST.tab) ? it('cmp', 'Excel vs tool', '·', null, null, 1) : '',
      }) +
      g('Reports') +
      it('xpm', 'Expenses', '▤') +
      it('ulist', 'Unique list', '▤') +
      it('wbsv', 'WBS view', '▤') +
      (p.n === 'Subcontractors' ? it('sub:reg', 'PO register', '▤') : '') +
      g('History') +
      it('plog', 'Changes by others', '☰', others ? [n(others), 'n'] : null);
  }
  $('nmod').innerHTML = h;
}
// ---- after the top bar is drawn: the team menu instead of the steps
function teamAfter() {
  if (!TEAM.init) {
    // the first page: the role's home (its cycle)
    TEAM.init = 1;
    teamCss();
    if (ST.tab !== 'more' && !TEAM_PG.includes(ST.tab)) {
      ST.tab = 'home';
      setTimeout(render);
    }
  }
  document.body.classList.add('team');
  teamChip();
  teamNav();
  const p = teamPart(),
    m = modNow();
  // the sheet tabs: only the part's own (Code: its buckets · Adjust: its pages); reports and team pages are in the menu
  // Project overall (owner, 16 Dec 2026): Split & buckets shows its tabs (5 parts · Unmapped lines · the rules); Reports its 6 group
  // tabs and the group's pages – Unique list and WBS view too
  const rp = !p && m.k === 'act' && (!TEAM_PG.includes(ST.tab) || ['ulist', 'wbsv'].includes(ST.tab)),
    tp = TEAM_PG.includes(ST.tab) && !rp;
  if (tp || !(['cod', 'adj'].includes(m.k) || (!p && ['data', 'split'].includes(m.k)) || rp)) $('dtabs').innerHTML = '';
  // one bucket / one Adjust page: no sheet tab to pick – the title says it (calm design)
  if (p && ((m.k === 'cod' && teamBks(p).length < 2) || (m.k === 'adj' && teamAdj(p).length < 2))) $('dtabs').innerHTML = '';
  const w = $('stpw'),
    g = m.k === 'act' && stpGrpOf(m);
  // the second row: Code's 4 ways, and Budget / Forecast keep their pages (Budget · Progress · Resources); the rest is in the menu
  if (w && (tp || !(m.k === 'cod' || rp || (g && g[1].some(([go]) => go === 'bca' || go === 'bsum'))))) w.innerHTML = '';
  document.body.classList.toggle('tmnotabs', !$('dtabs').innerHTML.trim());
}
// Back / Next follow the role's cycle
function teamCycle() {
  const p = teamPart();
  if (!p) return [['home', 'Home'], ...calmAllSteps().map((x) => [x.go, x.l])];
  const a = teamAdj(p),
    bks = teamBks(p),
    ck = TEAM_CHK[p.n];
  return [
    ['home', 'Home'],
    ['files', 'Files'],
    ...(a.length ? [[a[0], 'Adjust']] : []),
    ...(bks.length ? [['bk:' + bks[0], 'Code']] : []),
    ...(ck ? [[ck[0], ck[1]]] : []),
    ['pdone', 'Done'],
    ['ulist', 'Reports'],
  ];
}
function teamCmdNav() {
  const c = teamCycle();
  let i = c.findIndex(([go]) =>
    go.startsWith('bk:')
      ? ['cod', 'lines'].includes(ST.tab)
      : go === 'home'
        ? ST.tab === 'home'
        : modIs(go) || (teamPart() && (TEAM_ADJ[teamPart().n] || []).includes(go) && modIs(go))
  );
  if (i < 0) {
    // another tab of a step (a Files tab, Adjustment lines …): Back / Next of the step it belongs to (consistency audit, calm design)
    const cs = (teamPart() ? calmSteps(teamPart()) : calmAllSteps()).find((x) => x.on());
    if (cs) i = c.findIndex(([go]) => go === cs.go || (cs.k === 'cod' && go.startsWith('bk:')));
  }
  const p = c[i - 1],
    nx = ST.tab === 'home' ? (teamPart() ? calmSteps(teamPart()) : calmAllSteps()).find((x) => x.now && x.go) : null, // Home: Next = the next step
    q = nx ? [nx.go, nx.l, nx.next] : c[i + 1];
  $('cmdNav').innerHTML =
    i < 0
      ? ''
      : `${p ? `<button data-tmgo="${esc(p[0])}" title="Back: ${esc(p[1])}">‹ ${esc(p[1])}</button>` : ''}${q ? `${q[2] && !teamPart() ? `<span class="cnxt">Next: ${esc(q[2])}</span>` : ''}<button class="nx" data-tmgo="${esc(q[0])}">Next: ${esc(q[1])} ›</button>` : ''}`;
}
// the title of the team pages
function teamTitle() {
  const p = teamPart(),
    pn = p ? p.n : 'Project';
  return (
    {
      home: p
        ? ['Cycle · ' + p.n, 'the same loop every cut – the steps are yours, Done closes your part']
        : ['The cost cycle', 'every cut runs the same loop · you start it, the parts work in parallel, you close it'],
      ulist: ['Reports · Unique list · ' + pn, 'every item once, in its hierarchy – qty, rate (amount ÷ qty) and amount to date'],
      wbsv: ['Reports · WBS view · ' + pn, 'the cost by WBS element from CJI3 – open a WBS to see its items'],
      pdone: ['Done · ' + pn, 'close your part for this cut'],
      plog: [p ? 'Changes by others · ' + pn : 'Changes', 'every change, newest first, with the role that made it'],
    }[ST.tab] || ['', '']
  );
}
// ---- the home pages
function teamHome() {
  const p = teamPart();
  return p ? calmPartHome(p) : teamAllHome(); // the part home: calm design (owner, 15 Dec 2026)
}
const teamSt = (cls, t) => `<span class="tmp ${cls}">${esc(t)}</span>`;
// Project overall's Home (owner, 16 Dec 2026): the register state (the last register read, this month's SAP files, where the month
// is), the 7 steps and how every part got its codes. Only what the app stores: In Excel / Coded in both wait for the register's
// read-back (base codes in the Coding sheets) – they are left out, not guessed.
function teamAllHome() {
  const st = calmAllSteps(),
    fl = ((META.dlog || {}).files || []).filter((f) => f.used),
    pv = fl.find((f) => f.src === 'prev'),
    bs = DBF.db ? dbBuilds() : [],
    built = String((bs[0] && bs[0].built) || META.built || ''),
    pcut = bs[1] && bs[1].cut, // the cut of the update before this one (the data file keeps every update)
    xp = jobExported(),
    when = built ? dLong(built) + (built.length > 15 ? ' · ' + built.slice(11, 16) : '') : '–',
    cutT = dLong(String(ST.cut));
  // the register and this month's files
  const chip = (f) => {
    if (f.src !== 'cji3') return `<span class="hmf ok">${esc(DLSRC[f.src] || f.src)} ✓</span>`;
    const ok = !f.lastDate || f.lastDate >= String(ST.cut);
    return `<span class="hmf ${ok ? 'ok' : 'bad'}" title="CJI3 covers ${esc(dLong(f.first + '-01'))} – ${esc(dLong(f.lastDate || ''))}">CJI3 to ${ok ? `<b class="gold">${esc(cutT)}</b> ✓` : esc(dLong(f.lastDate)) + ' ⚠'}</span>`;
  };
  if (sregOn() && SREG.file === undefined) sregLoad().then(() => render());
  const rb = sregOn() && SREG.file; // the coded Register uploaded in step 1
  const reg = `<div class="tmcard hmreg">
<div class="hmc hmbase${rb || pv ? '' : ' none'}"><span class="xl" aria-hidden="true">XLSX</span><div><small>LAST MONTH’S REGISTER – THE BASE</small>${
    rb
      ? `<b title="${esc(rb.name)}">${esc(rb.name)}</b><span>read ${esc(dLong(String(rb.at).slice(0, 10)))} · its codes are kept</span>`
      : pv
        ? `<b title="${esc(pv.name)}">${esc(pv.name)}</b><span>${pcut ? 'Cut ' + esc(dLong(pcut)) + ' · ' : ''}codes of ${pv.used.toLocaleString('en-US')} items</span>`
        : `<b>No register read in this update</b><span>the codes come from the data file – Upload reads last month’s register</span>`
  }</div></div>
<div class="hmc"><small>THIS MONTH’S FILES</small><div class="hmfs">${fl
    .filter((f) => f.src !== 'prev')
    .sort((x, y) => (x.src === 'cji3' ? -1 : y.src === 'cji3' ? 1 : 0))
    .map(chip)
    .join('')}</div></div>
<div class="hmc"><small>REGISTER STATE</small><dl>
<dt>Month in register</dt><dd>${pcut ? esc(ymLbl(String(pcut).slice(0, 7))) + ' → ' : ''}${esc(R.repLab)}</dd>
<dt>Last uploaded</dt><dd>${esc(when)}</dd>
<dt>${esc(R.repLab)} register</dt><dd class="${xp ? 'ok' : ''}" title="Kept in this browser">${xp ? 'downloaded ✓' : 'not downloaded yet'}</dd></dl></div></div>`;
  // the 7 steps
  const strip = `<div class="tmcard hmst"><div class="hmh"><h3>The month, in ${st.length} steps</h3><span class="help">the register goes in at 1 and comes out at ${st.length} · Code can be done in Excel instead</span></div><div class="hmsteps">${st
    .map(
      (x) =>
        `<button class="hms${x.done ? ' dn' : ''}${x.now ? ' nw' : ''}${x.opt ? ' op' : ''}" data-mgo="${esc(x.go)}" title="${esc(x.l + (x.done ? ' – done' : x.now ? ' – the next step' : ''))}"><span class="hd"><i aria-hidden="true">${x.done ? '✓' : x.i}</i><b>${esc(x.l)}</b></span><small>${esc(x.d)}</small><em class="${x.s[0]}">${esc(x.s[1])}</em></button>`
    )
    .join('')}</div><div class="hmloop"><span>↺ next month: upload this register again with the new CJI3</span></div></div>`;
  // how every part got its codes: Previous report · In tool · To code (= Items)
  const sp = stpParts(),
    rows = sp.P.map((x) => ({ n: x.n, c: x.c, td: x.td, it: 0, pr: 0, tl: 0, tc: 0 })),
    out = { n: 'Not in a part', td: sp.out.td, it: 0, pr: 0, tl: 0, tc: 0 },
    cd = { n: 'Client deductions', td: sp.cd.td, it: 0, pr: 0, tl: 0, tc: 0 };
  BK.forEach((b, bi) => {
    const k = stpPart(bi),
      x = b.id === 'Client deductions' ? cd : k < 0 ? out : rows[k];
    b.items.forEach((it) => {
      if (it.inc === 'No') return;
      const w = codedBy(it);
      x.it++;
      if (w === 'To code') x.tc++;
      else if (w === 'Previous report') x.pr++;
      else x.tl++;
    });
  });
  const all = [...rows, ...[out, cd].filter((x) => x.it || Math.abs(x.td) >= 0.5)],
    T = all.reduce((t, x) => ({ it: t.it + x.it, td: t.td + x.td, pr: t.pr + x.pr, tl: t.tl + x.tl, tc: t.tc + x.tc }), {
      it: 0,
      td: 0,
      pr: 0,
      tl: 0,
      tc: 0,
    }),
    nn = (v, r) => (v ? `<span class="${r || ''}">${v.toLocaleString('en-US')}</span>` : '<span class="z">–</span>'),
    row = (x) =>
      `<tr><td>${x.c ? `<button class="tmln" data-teamv="${esc(x.n)}" title="Open ${esc(x.n)} – its own 5 steps, as its owner sees it"><span class="tmdot" style="background:${x.c}"></span>${esc(x.n)}</button>` : esc(x.n)}</td><td class="n">${nn(x.it)}</td><td class="n">${x.it || Math.abs(x.td) >= 0.5 ? fmt(x.td) : '<span class="z">–</span>'}</td><td class="n">${nn(x.pr)}</td><td class="n">${nn(x.tl)}</td><td class="n">${nn(x.tc, 'r')}</td></tr>`;
  const cod = `<div class="tmcard hmcod"><div class="hmh"><h3>Coding, by part – where it was done</h3><span class="help">open a part to see its own steps</span></div>
<table class="tmt"><thead><tr><th>Part</th><th class="n">Items</th><th class="n">To date</th><th class="n" title="the codes came with last month’s register"><i class="sw" style="background:#4F46E5"></i>Prev. report</th><th class="n" title="coded in the tool – By item, Hand coded, Mapping rules or earlier"><i class="sw" style="background:#16A34A"></i>In tool</th><th class="n">To code</th></tr></thead>
<tbody>${all.map(row).join('')}</tbody><tfoot><tr><td>Σ Total</td><td class="n">${T.it.toLocaleString('en-US')}</td><td class="n">${fmt(T.td)}</td><td class="n">${nn(T.pr)}</td><td class="n">${nn(T.tl)}</td><td class="n">${nn(T.tc, 'r')}</td></tr></tfoot></table>
<p class="help hmnote">Items and To date as the reports, cut ${esc(cutT)} · Prev. report + In tool + To code = Items. In Excel and Coded in both come when the register is read back with its codes.</p></div>`;
  // what is still open, step by step
  const open = st.filter((x) => !x.done),
    nxt = `<div class="tmcard"><h3>Open this month</h3>${
      open.length
        ? `<table class="tmt">${open
            .map(
              (x) =>
                `<tr><td><span class="hmn${x.now ? ' nw' : ''}">${x.i}</span></td><td><b>${esc(x.l)}</b>${x.opt ? ' <span class="help">optional</span>' : ''}<br><span class="help">${esc(x.s[1])}</span></td><td class="n"><button class="stpgo" data-mgo="${esc(x.go)}">Go ›</button></td></tr>`
            )
            .join('')}</table>`
        : `<p class="cok">Every step is done for ${esc(R.repLab)} ✓</p>`
    }</div>`;
  return `<div class="stp tmhome hmall">${reg}${strip}<div class="tmcards">${cod}${nxt}</div>${TEAM_WORDS}</div>`;
}
const HOME_CSS = `
.hmall{display:flex;flex-direction:column;gap:14px}.hmall .tmcards{margin-top:0;grid-template-columns:minmax(0,2fr) minmax(0,1fr)}.hmall .tmwords{margin-top:0}
.hmreg{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1.1fr) minmax(0,1fr);gap:0;padding:14px 0}.hmc{padding:0 18px;min-width:0}.hmc+.hmc{border-left:1px solid #E5E7EB}
.hmc small{display:block;font-size:10.5px;font-weight:700;letter-spacing:.06em;color:#6B7280;margin-bottom:6px}
.hmbase{display:flex;gap:14px;align-items:center}.hmbase .xl{flex:none;width:46px;height:46px;border-radius:8px;background:#E9F5EE;border:1px solid #BFE3CC;color:#1E7B34;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}.hmbase.none .xl{background:#F3F5F8;border-color:#E5E7EB;color:#9CA3AF}
.hmbase>div{min-width:0}.hmbase b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hmbase span:not(.xl){display:block;color:#6B7280;font-size:12.5px;margin-top:2px}
.hmfs{display:flex;flex-wrap:wrap;gap:6px}.hmf{background:#F3F5F8;border-radius:6px;padding:3px 8px;font-size:12.5px;font-weight:600;color:#1F2937;white-space:nowrap}.hmf.ok{color:#1F2937}.hmf.bad{background:#FEF2F2;color:#B42318}.hmf .gold{background:#FFF4D1;color:#7A5600;border-radius:4px;padding:0 4px}
.hmc dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;margin:0;font-size:13px}.hmc dt{color:#6B7280}.hmc dd{margin:0;font-weight:700;white-space:nowrap}.hmc dd.ok{color:#1E7B34}
.hmh{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:8px}.hmh h3{margin:0}.hmh .help{font-size:12.5px}
.hmsteps{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}
.hms{display:flex;flex-direction:column;gap:3px;text-align:left;background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:9px 10px;font:inherit;color:inherit;cursor:pointer;min-width:0;min-height:96px}.hms:hover{border-color:#94A3B8}
.hms .hd{display:flex;align-items:center;gap:7px}.hms .hd i{flex:none;width:20px;height:20px;border-radius:50%;border:1.5px solid #C3CAD6;display:inline-flex;align-items:center;justify-content:center;font:700 11px/1 inherit;color:#6B7280}
.hms b{font-size:13px;line-height:1.2}.hms small{color:#6B7280;font-size:11.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hms em{font-style:normal;font-size:12px;font-weight:700;margin-top:auto}.hms em.g{color:#1E7B34}.hms em.w{color:#8A5A00}.hms em.r{color:#DC2626}.hms em.x{color:#6B7280;font-weight:600}
.hms.dn{background:#F3FBF5;border-color:#CDEBD6}.hms.dn .hd i{background:#16A34A;border-color:#16A34A;color:#fff}
.hms.nw{border:2px solid #1F3864;padding:8px 9px}.hms.nw .hd i{border-color:#1F3864;color:#1F3864}.hms.nw b{color:#1F3864}.hms.op:not(.dn){border-style:dashed}
.hmloop{margin:4px 40px 0;border:1.5px dashed #CBD5E1;border-top:0;border-radius:0 0 12px 12px;height:12px;position:relative}.hmloop span{position:absolute;left:50%;transform:translateX(-50%);bottom:-9px;background:#fff;padding:0 8px;color:#6B7280;font-size:12px;white-space:nowrap}
.hmst{padding-bottom:18px}
.hmcod .tmt th{background:#F3F5F8;border-bottom:1px solid #E3E7ED}.hmcod .tmt th.n{text-align:right}.hmcod .tmt .sw{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}
.hmcod .tmt td .r{color:#DC2626;font-weight:700}.hmcod .tmt .z{color:#9CA3AF}.hmcod .tmt tfoot td{font-weight:800;border-top:2px solid #94A3B8;background:#F8FAFC}.hmcod .tmln{min-height:28px}
.hmnote{font-size:12px;margin:8px 0 0}.hmn{display:inline-flex;width:20px;height:20px;border-radius:50%;border:1.5px solid #C3CAD6;align-items:center;justify-content:center;font:700 11px/1 inherit;color:#6B7280}.hmn.nw{border-color:#1F3864;color:#1F3864}
#cmdNav .cnxt{color:#4B5563;font-size:12.5px;margin-right:8px;white-space:nowrap;align-self:center}
#nav .copt{font-size:11px;color:#6B7280;font-weight:400}#nav .nlk.on .copt{color:inherit;opacity:.8}
@media (max-width:1240px){.hmsteps{grid-template-columns:repeat(4,minmax(0,1fr))}.hmreg{grid-template-columns:1fr 1fr}.hmreg .hmc:last-child{grid-column:1/-1;border-left:0;border-top:1px solid #E5E7EB;padding-top:10px;margin-top:10px}}
`;
// the words a new person meets on the way (workflow review, 14 Dec 2026)
const TEAM_WORDS = `<details class="tmcard tmwords"><summary><b>Words used here</b> <span class="help">– bucket, PKG, MNL, cost element …</span></summary><dl>
<dt>Bucket</dt><dd>a cost type the tool sorts every CJI3 line into (Material, Subcontractor, Labor …) – a part has one or more</dd>
<dt>Item</dt><dd>one material, service or cost element in a bucket – it is coded once and all its SAP lines follow</dd>
<dt>PKG</dt><dd>the cost-report package the item belongs to (from the project's cost report)</dd>
<dt>MNL</dt><dd>material, labour or equipment (MAT · LAB · EQP …) – the resource type of the item</dd>
<dt>Cost element</dt><dd>the line of the cost report the item is reported on</dd>
<dt>Division · Group</dt><dd>the material hierarchy from SAP (MB52): Family › Division › Group › Material</dd>
<dt>Owner material</dt><dd>material the client supplies – booked with a quantity but no value; you give it a rate in Adjust</dd>
<dt>To date · CJI3 · Difference</dt><dd>the cost up to the cut date · the SAP total · they must differ by 0.00</dd></dl></details>`;
// ---- Done: the part's checklist and the one button
function teamDone() {
  const p = teamPart();
  if (!p) return `<div class="stp"><p class="help">Pick a part first.</p></div>`;
  const a = teamAdj(p),
    ao = teamAdjOpen(p),
    l = teamLeft(p),
    ck = TEAM_CHK[p.n],
    s = teamState(p),
    d = teamDoneRec(p),
    chk = modBadge('sec:chk'),
    rows = [
      [chk && chk[1] === 'ok', 'Files read', chk && chk[1] === 'ok' ? 'done' : 'waiting for the SAP files', 'files'],
      [
        !ao,
        'Adjust – ' +
          (a.length
            ? a.map((go) => (modItems(MODS.find((m) => m.k === 'adj')).find(([g]) => g === go) || [, go])[1]).join(' · ')
            : 'nothing to adjust'),
        ao ? ao + ' left' : 'done',
        a[0],
      ],
      [
        !l,
        'Code – every item has its PKG, MNL and cost element',
        l ? plural(l, 'item') + ' left' : 'done',
        teamBks(p).length ? 'bk:' + teamBks(p)[0] : '',
      ],
      ...(ck ? [[teamChecked(p), ck[1] + ' – ' + ck[2], teamChecked(p) ? 'looked at' : 'tick when you have looked', ck[0], 'chk']] : []),
      [
        Math.abs(R.diff) < 0.01,
        'The register ties to CJI3',
        Math.abs(R.diff) < 0.01 ? 'difference 0.00' : 'difference ' + fmt2(R.diff),
        'files',
      ],
    ];
  return `<div class="stp tmdone"><div class="tmcards"><div class="tmcard"><h3>Before you finish</h3><table class="tmt">${rows
    .map(
      ([ok, t, st2, go, kind]) =>
        `<tr><td class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '⚠'}</td><td>${esc(t)}</td><td>${teamSt(ok ? 'g' : 'w', st2)}</td><td>${kind === 'chk' ? `<button class="stpgo" data-tmchk="${esc(p.n)}">${ok ? '☑ I looked · undo' : '☐ Tick: I looked'}</button> ` : ''}${go && !ok ? `<button class="stpgo" data-mgo="${esc(go)}">Go ›</button>` : ''}</td></tr>`
    )
    .join('')}</table>
<div class="tmdo">${
    s === 'done'
      ? `<span class="stpok">✓ ${esc(p.n)} is done for this cut – marked ${esc(new Date(d.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} by ${esc(d.by)}</span><button class="stpgo" data-tmdone="">Reopen</button>`
      : `<button class="pri" data-tmdone="${esc(p.n)}"${s === 'ready' ? '' : ' disabled'}>${s === 'ready' ? '✓ Mark ' + esc(p.n) + ' done' : '🔒 Locked – ' + rows.filter((r) => !r[0]).length + ' left above'}</button><span class="help">${s === 'ready' ? 'everything above is ✓' : 'clear every ⚠ line above – each has its Go ›'}</span>`
  }</div></div>
<div class="tmcard"><h3>What happens when you mark it done</h3><ul class="tmul"><li>Project overall's cycle shows <b>${esc(p.n)} ✓</b></li><li>your part stays open – a change later puts it back to <b>working</b></li><li>the next cut starts from these codes</li></ul><h3 style="margin-top:14px">The part as Excel</h3><p class="help">every report of your part – one Excel button on each table</p><button class="stpgo" data-mgo="ulist">Unique list ›</button> <button class="stpgo" data-mgo="xpm">Expenses ›</button> <button class="stpgo" data-mgo="wbsv">WBS view ›</button></div></div></div>`;
}
// ---- Changes: the log with the role (a part sees the changes others made in it)
function teamLog() {
  const p = teamPart(),
    me = teamRoleName(),
    rows = ST.log
      .slice()
      .reverse()
      .filter((x) => !p || teamOther(x, p))
      .slice(0, 1500),
    tm = (iso) =>
      new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<div class="stp"><table class="stpt"><thead><tr><th>When</th><th>Role</th><th>Change</th><th class="n">Cells</th><th>Cut</th></tr></thead><tbody>${
    rows
      .map(
        (x) =>
          `<tr><td>${esc(tm(x.at))}</td><td>${x.role ? (TEAM_IC[x.role === 'Project overall' ? 'all' : x.role] || '') + ' ' + esc(x.role) : '<span class="help">–</span>'}</td><td dir="auto">${esc(x.label)}</td><td class="n">${x.n ?? ''}</td><td>${esc(dLong(x.cut) || x.cut || '')}</td></tr>`
      )
      .join('') || `<tr><td colspan="5" class="help">${p ? 'No one else changed ' + esc(p.n) + ' yet.' : 'No changes yet.'}</td></tr>`
  }</tbody></table></div>`;
}
// ===================================================================================== the tree tables (owner's table standard)
// one row size · + / − on every group and + all / − all · ▾ filter on every column (Excel-like) · Excel on every table ·
// fixed Division colours · no sideways scroll
const TT = { open: {}, flt: {}, sort: {}, pop: null, q: {}, mode: {} };
const ttOpen = (key) => TT.open[key] || (TT.open[key] = new Set());
// cols: { k, l, n (number), v(leaf) → value, f(value) → text, g (group: true = sum) }
// nodes: { id, kids, leaf, lab (html), c (colour), cls }
function ttRender(key, cols, roots, opt = {}) {
  const fl = TT.flt[key] || {},
    q = (TT.q[key] || '').toLowerCase(),
    open = ttOpen(key),
    so = TT.sort[key],
    keep = (lf) =>
      cols.every((c) => !fl[c.k] || fl[c.k].has(ttTxt(c, lf))) && (!q || cols.some((c) => String(ttTxt(c, lf)).toLowerCase().includes(q)));
  // the sums of the visible leaves, bottom up
  const agg = (nd) => {
    if (nd.leaf) {
      nd.vis = keep(nd.leaf);
      nd.s = {};
      cols.forEach((c) => c.n && (nd.s[c.k] = nd.vis ? +c.v(nd.leaf) || 0 : 0));
      return nd.vis;
    }
    nd.s = {};
    cols.forEach((c) => c.n && (nd.s[c.k] = 0));
    nd.vis = false;
    nd.kids.forEach((k) => {
      if (agg(k)) {
        nd.vis = true;
        cols.forEach((c) => c.n && (nd.s[c.k] += k.s[c.k]));
      }
    });
    if (nd.vis && opt.groupAgg) opt.groupAgg(nd);
    return nd.vis;
  };
  roots.forEach(agg);
  const sortK = (arr) => {
    if (!so) return arr;
    const c = cols.find((x) => x.k === so.k);
    if (!c) return arr;
    const val = (nd) => (c.n ? nd.s[c.k] : nd.leaf ? String(ttTxt(c, nd.leaf)) : nd.sortTxt || '');
    return arr.slice().sort((a, b) => (c.n ? val(a) - val(b) : String(val(a)).localeCompare(String(val(b)))) * (so.d || 1));
  };
  let rows = '',
    nRows = 0;
  const walk = (nds, lv) =>
    sortK(nds).forEach((nd) => {
      if (!nd.vis) return;
      nRows++;
      if (nRows > 4000) return;
      const op = open.has(nd.id) || (q && !nd.leaf) || (Object.keys(fl).some((k) => fl[k]) && !nd.leaf && opt.openOnFilter !== false),
        stripe = nd.c ? `box-shadow:inset 4px 0 0 ${nd.c}` : '';
      rows += `<tr class="${nd.leaf ? 'lf' : 'gp l' + Math.min(lv, 3)}${nd.cls ? ' ' + nd.cls : ''}" style="${stripe}">${cols
        .map((c, j) => {
          if (j === 0)
            return `<td class="t0" style="padding-left:${(opt.flat ? 8 : 8 + lv * 16) + (nd.leaf ? 18 : 0)}px">${nd.leaf ? '' : `<button class="tg" data-ttt="${esc(key + '\u0001' + nd.id)}" aria-expanded="${op}" title="${op ? 'Close' : 'Open'}">${op ? '−' : '+'}</button>`}${nd.c ? `<i class="dvd" style="background:${nd.c}"></i>` : ''}${nd.lab}</td>`;
          if (c.n) {
            const v = nd.leaf ? nd.s[c.k] : nd.s[c.k];
            return `<td class="n${c.b ? ' b' : ''}">${c.f ? c.f(v, nd) : fmt(v)}</td>`;
          }
          if (nd.leaf)
            return `<td${c.cl ? ` class="${c.cl}"` : ''}${c.dir ? ' dir="auto"' : ''}>${c.h ? c.h(nd.leaf) : esc(ttTxt(c, nd.leaf))}</td>`;
          return `<td${c.cl ? ` class="${c.cl}"` : ''}${c.dir ? ' dir="auto"' : ''}>${c.gh ? c.gh(nd) : ''}</td>`;
        })
        .join('')}</tr>`;
      if (!nd.leaf && op) walk(nd.kids, lv + 1);
    });
  walk(roots, 0);
  const tot = {};
  let nLeaf = 0;
  const cnt = (nd) => (nd.leaf ? nd.vis && nLeaf++ : (nd.kids || []).forEach(cnt));
  roots.forEach(cnt);
  let D0n = 0;
  const cnt0 = (nd) => (nd.leaf ? D0n++ : (nd.kids || []).forEach(cnt0));
  roots.forEach(cnt0);
  cols.forEach((c) => c.n && (tot[c.k] = roots.reduce((s, r) => s + (r.vis ? r.s[c.k] : 0), 0)));
  const nf = Object.keys(fl).filter((k) => fl[k]).length;
  const head = cols
    .map(
      (c) =>
        `<th class="${c.n ? 'n' : ''}"${c.w ? ` style="width:${c.w}px"` : ''}>${esc(c.l)}<button class="ttf${fl[c.k] || (so && so.k === c.k) ? ' on' : ''}" data-ttf="${esc(key + '\u0001' + c.k)}" title="Sort and filter this column" aria-label="Filter ${esc(c.l)}">▾</button></th>`
    )
    .join('');
  // design A (owner, 16 Dec 2026): search first; what is filtered sits in one red strip above the table, a search counts
  const tq = TT.q[key] || '',
    chips = Object.keys(fl)
      .filter((k) => fl[k])
      .map((k) => {
        const l = (cols.find((c) => c.k === k) || {}).l || k,
          v = [...fl[k]].map(String),
          txt = v.length <= 2 ? `${l} = ${v.join(', ')}` : `${l} = ${v[0]} +${(v.length - 1).toLocaleString('en-US')} more`;
        return `<span class="fch" dir="auto" title="${esc(v.slice(0, 40).join('\n'))}">${esc(txt)}<button data-ttc="${esc(key + '\u0001' + k)}" aria-label="Remove the filter ${esc(txt)}" title="Remove this filter">✕</button></span>`;
      }),
    strip =
      nf || tq
        ? `<div class="fstrip" role="status"><span class="ft" aria-hidden="true">⏷</span><b class="fl">Filtered</b><span class="fm">${nLeaf.toLocaleString('en-US')} of ${D0n.toLocaleString('en-US')} rows shown</span>${tq ? `<span class="fch" dir="auto">Search = “${esc(tq)}”<button data-ttqx="${esc(key)}" aria-label="Remove the search" title="Remove this filter">✕</button></span>` : ''}${chips.slice(0, 4).join('')}${chips.length > 4 ? `<span class="fmore">+${chips.length - 4} more columns</span>` : ''}<span class="sp"></span><button class="fclr" data-ttca="${esc(key)}" title="Show every row again">✕ Clear all filters</button></div>`
        : '';
  return `<div class="ttbar"><input type="search" class="ttq" data-ttq="${esc(key)}" placeholder="Search…  ( / )" aria-label="Search this table" value="${esc(tq)}">${opt.tools || ''}<span class="seg ttx"><button data-tta="${esc(key)}|1" title="Open every group"><i class="tg">+</i>all</button><button data-tta="${esc(key)}|0" title="Close every group"><i class="tg">−</i>all</button></span><span class="sp"></span></div><div class="stdxb ttxb"><button data-stdx="1" class="xb" title="This table as Excel – the rows as you see them">⇩ Export this table</button></div>${strip}<div class="ttw"><table class="tt" data-ttk="${esc(key)}"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody><tfoot><tr class="sum">${cols
    .map((c, j) =>
      j === 0
        ? `<td>Σ ${esc(String(opt.totLab || 'Total').replace('{n}', nLeaf.toLocaleString('en-US')))}</td>`
        : c.n
          ? `<td class="n b">${c.sumF ? c.sumF(tot[c.k], tot) : c.f ? c.f(tot[c.k], null) : fmt(tot[c.k])}</td>`
          : '<td></td>'
    )
    .join(
      ''
    )}</tr></tfoot></table></div>${nRows > 4000 ? '<p class="help">The first 4,000 rows – search or filter to see the rest.</p>' : ''}`;
}
// the filters of a tree table, for the Excel file name (Division M03 …)
function ttFltName(key) {
  const fl = TT.flt[key] || {},
    D = TT.src && TT.src[key];
  return (
    Object.keys(fl)
      .filter((k) => fl[k] && fl[k].size)
      .map(
        (k) =>
          ' ' +
          ((D && (D.cols.find((c) => c.k === k) || {}).l) || k) +
          ' ' +
          [...fl[k]]
            .slice(0, 2)
            .map((v) => String(v).split(' ')[0])
            .join('+') +
          (fl[k].size > 2 ? '+' + (fl[k].size - 2) : '')
      )
      .join('') + (TT.q[key] ? ' search ' + TT.q[key] : '')
  );
}
const ttTxt = (c, lf) => {
  const v = c.v(lf);
  return v === undefined || v === null || v === '' ? '(blank)' : c.n ? v : String(v);
};
// the ▾ popover: sort, clear, search, tick list, OK / Cancel (like Excel)
function ttPop(btn) {
  document.querySelectorAll('.ttpop').forEach((x) => x.remove());
  const [key, ck] = btn.dataset.ttf.split('\u0001'),
    D = TT.src && TT.src[key];
  if (!D) return;
  const c = D.cols.find((x) => x.k === ck),
    cnt = new Map();
  D.leaves.forEach((lf) => {
    const v = ttTxt(c, lf);
    cnt.set(v, (cnt.get(v) || 0) + 1);
  });
  const vals = [...cnt.entries()].sort((a, b) => (c.n ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0])))).slice(0, 500),
    cur = (TT.flt[key] || {})[ck],
    r = btn.getBoundingClientRect(),
    pop = document.createElement('div');
  pop.className = 'ttpop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Sort and filter ' + c.l);
  pop.style.left = Math.min(window.innerWidth - 290, Math.max(8, r.left - 230)) + 'px';
  pop.style.top = r.bottom + 4 + 'px';
  pop.innerHTML = `<button data-tps="1">↑ Sort ${c.n ? 'smallest → largest' : 'A → Z'}</button><button data-tps="-1">↓ Sort ${c.n ? 'largest → smallest' : 'Z → A'}</button><button data-tpc="1"${cur ? '' : ' disabled'}>✕ Clear filter</button><hr><input type="search" class="tpq" placeholder="Search" aria-label="Search the values"><div class="tpl"><label><input type="checkbox" data-tpall="1"${cur ? '' : ' checked'}> <b>(Select all)</b></label>${vals
    .map(
      ([v, n2]) =>
        `<label data-v="${esc(String(v).toLowerCase())}"><input type="checkbox" value="${esc(String(v))}"${!cur || cur.has(String(v)) || cur.has(v) ? ' checked' : ''}>${c.dc ? `<i class="dvd" style="background:${c.dc(v)}"></i>` : ''} <span dir="auto">${esc(c.n && typeof v === 'number' ? fmt(v) : String(v))}</span><s>${n2}</s></label>`
    )
    .join('')}</div><div class="tpb"><button data-tpx="1">Cancel</button><button class="pri" data-tpok="1">OK</button></div>`;
  document.body.appendChild(pop);
  TT.pop = { key, ck, pop, num: !!c.n };
  pop.querySelector('.tpq').focus();
}
document.addEventListener('input', (e) => {
  const q = e.target.closest('.ttpop .tpq');
  if (q) {
    const s = q.value.toLowerCase();
    q.closest('.ttpop')
      .querySelectorAll('.tpl label[data-v]')
      .forEach((l) => (l.style.display = !s || l.dataset.v.includes(s) ? '' : 'none'));
    return;
  }
  const t = e.target.closest('[data-ttq]');
  if (t) {
    TT.q[t.dataset.ttq] = t.value;
    clearTimeout(TT.qt);
    TT.qt = setTimeout(() => {
      const pos = t.selectionStart;
      renderStepPage();
      const n = document.querySelector(`[data-ttq="${CSS.escape(t.dataset.ttq)}"]`);
      if (n) {
        n.focus();
        n.setSelectionRange(pos, pos);
      }
    }, 250);
  }
});
document.addEventListener('change', (e) => {
  const a = e.target.closest('.ttpop [data-tpall]');
  if (a)
    a.closest('.ttpop')
      .querySelectorAll('.tpl label[data-v] input')
      .forEach((x) => {
        if (x.closest('label').style.display !== 'none') x.checked = a.checked;
      });
});
document.addEventListener(
  'click',
  (e) => {
    if (!SUI) return;
    // the role chip
    const rb = e.target.closest('[data-tmr]');
    if (rb) {
      e.stopPropagation();
      if (rb.dataset.tmr === '?') {
        TEAM.menu = !TEAM.menu;
        teamChip();
        const f = document.querySelector('.tmmenu [aria-checked=true]');
        if (f) f.focus();
      } else teamSetRole(rb.dataset.tmr);
      return;
    }
    if (TEAM.menu && !e.target.closest('#tmChip')) {
      TEAM.menu = false;
      teamChip();
    }
    // Project overall opens a part (its cycle, as its owner sees it) · back to the whole project
    const v = e.target.closest('[data-teamv]');
    if (v) {
      e.stopPropagation();
      TEAM.view = v.dataset.teamv;
      ST.tab = 'home';
      render();
      $('wrap').scrollTop = 0;
      return;
    }
    const g = e.target.closest('[data-tmgo]');
    if (g) {
      e.stopPropagation();
      const go = g.dataset.tmgo;
      CURMOD = modNow().k;
      modGo(go);
      return;
    }
    const ch = e.target.closest('[data-tmchk]');
    if (ch) {
      e.stopPropagation();
      const n = ch.dataset.tmchk;
      ST.team = ST.team || {};
      ST.team.chk = ST.team.chk || {};
      if (ST.team.chk[n] === ST.cut) delete ST.team.chk[n];
      else ST.team.chk[n] = ST.cut;
      logIt(n + ': ' + (ST.team.chk[n] ? 'checked' : 'check undone') + ' · ' + (TEAM_CHK[n] || ['', ''])[1], 1);
      teamSave();
      return;
    }
    const dn = e.target.closest('[data-tmdone]');
    if (dn) {
      e.stopPropagation();
      const p = teamPart();
      if (!p) return;
      ST.team = ST.team || {};
      ST.team.done = ST.team.done || {};
      if (dn.dataset.tmdone) {
        ST.team.done[p.n] = { cut: ST.cut, at: new Date().toISOString(), by: teamRoleName() };
        logIt(p.n + ' marked done for the cut', 1);
        toast('✓ ' + p.n + ' is done for this cut');
      } else {
        delete ST.team.done[p.n];
        logIt(p.n + ' reopened', 1);
      }
      teamSave();
      return;
    }
    // the tree tables
    const tg = e.target.closest('[data-ttt]');
    if (tg) {
      e.stopPropagation();
      const [key, id] = tg.dataset.ttt.split('\u0001'),
        o = ttOpen(key);
      o.has(id) ? o.delete(id) : o.add(id);
      renderStepPage();
      const b = document.querySelector(`[data-ttt="${CSS.escape(tg.dataset.ttt)}"]`);
      if (b) b.focus();
      return;
    }
    const ta = e.target.closest('[data-tta]');
    if (ta) {
      e.stopPropagation();
      const [key, on] = ta.dataset.tta.split('|'),
        D = TT.src && TT.src[key];
      TT.open[key] = new Set(on === '1' && D ? D.groups : []);
      renderStepPage();
      return;
    }
    const tx = e.target.closest('[data-ttqx], [data-ttca]');
    if (tx) {
      e.stopPropagation();
      const key = tx.dataset.ttqx || tx.dataset.ttca;
      TT.q[key] = '';
      if (tx.dataset.ttca) TT.flt[key] = {};
      renderStepPage();
      return;
    }
    const tc = e.target.closest('[data-ttc]');
    if (tc) {
      e.stopPropagation();
      const [key, k] = tc.dataset.ttc.split('\u0001');
      if (TT.flt[key]) delete TT.flt[key][k];
      renderStepPage();
      return;
    }
    const tf = e.target.closest('[data-ttf]');
    if (tf) {
      e.stopPropagation();
      ttPop(tf);
      return;
    }
    const pop = e.target.closest('.ttpop');
    if (pop && TT.pop) {
      e.stopPropagation();
      const { key, ck } = TT.pop,
        b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tps) TT.sort[key] = { k: ck, d: +b.dataset.tps };
      else if (b.dataset.tpc) {
        if (TT.flt[key]) delete TT.flt[key][ck];
      } else if (b.dataset.tpok) {
        const box = [...pop.querySelectorAll('.tpl label[data-v] input')],
          on = box.filter((x) => x.checked).map((x) => x.value);
        TT.flt[key] = TT.flt[key] || {};
        if (on.length === box.length) delete TT.flt[key][ck];
        else TT.flt[key][ck] = new Set(TT.pop.num ? on.map(Number) : on);
      } else if (!b.dataset.tpx) return;
      pop.remove();
      TT.pop = null;
      renderStepPage();
      return;
    }
    if (TT.pop && !e.target.closest('.ttpop')) {
      TT.pop.pop.remove();
      TT.pop = null;
    }
    const md = e.target.closest('[data-ttm]');
    if (md) {
      e.stopPropagation();
      const [k, v] = md.dataset.ttm.split('|');
      TT.mode[k] = v;
      renderStepPage();
    }
  },
  true
);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (TT.pop) {
    TT.pop.pop.remove();
    TT.pop = null;
  }
  if (TEAM.menu) {
    TEAM.menu = false;
    teamChip();
  }
});
function teamSave() {
  setDirty(1);
  asSoon();
  render();
}
const ttMode = (k, d) => TT.mode[k] || d;
const ttSeg = (k, opts, cur) =>
  `<span class="seg">${opts.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-ttm="${esc(k)}|${esc(v)}">${esc(l)}</button>`).join('')}</span>`;
// ===================================================================================== Unique list: every item once, in its hierarchy
function teamUlist() {
  const p = teamPart(),
    bks = BK.map((b, i) => i).filter((i) => teamBk(i) && BK[i].items.length),
    key = 'ul:' + (p ? p.n : 'all'),
    hasMat = bks.includes(MATI),
    divOf = (bi, it) => {
      const j = BK[bi].cols.indexOf('Division');
      return j >= 0 ? S[it.v[j]] : '';
    },
    gn = META.grpNames || {},
    nm = (c) => (gn[c] ? c + ' ' + gn[c] : c);
  let roots = [];
  const groups = [],
    leaves = [];
  bks.forEach((bi) => {
    const b = BK[bi],
      lv = b.cols.filter((c) => !/^(Description|Unit)$/.test(c)),
      lvl = lv.map((c) => b.cols.indexOf(c)),
      bn = { id: 'b' + bi, kids: [], lab: `<b>${esc(bkName(b.id))}</b>`, sortTxt: b.id, m: new Map() };
    groups.push(bn.id);
    roots.push(bn);
    b.items.forEach((it) => {
      const td = it.td || 0,
        q = it.q ? it.q.slice(0, NP - 1).reduce((s, x) => s + x, 0) : 0;
      if (Math.abs(td) < 0.005 && !it.n) return;
      let nd = bn,
        path = 'b' + bi;
      const vals = lvl.map((j) => S[it.v[j]] || '');
      // the last level is the item itself when it is its code (Material, Service …)
      const n0 = vals.length && vals[vals.length - 1] === it.k ? vals.length - 1 : vals.length;
      for (let x = 0; x < n0; x++) {
        const v = vals[x] || '(blank)';
        path += '\u0002' + v;
        let c = nd.m.get(v);
        if (!c) {
          const dv = bi === MATI ? (lv[x] === 'Division' ? v : x > 1 ? vals[1] : '') : '';
          c = { id: path, kids: [], m: new Map(), lab: `<b>${esc(bi === MATI ? nm(v) : v)}</b>`, sortTxt: v, c: dv ? teamDc(dv) : '' };
          nd.m.set(v, c);
          nd.kids.push(c);
          groups.push(path);
        }
        nd = c;
      }
      const dv = bi === MATI ? divOf(bi, it) : '',
        lf = { it, bi, td, q, unit: itemUnit(it), div: dv };
      leaves.push(lf);
      nd.kids.push({ id: path + '\u0002' + it.k, leaf: lf, lab: `<span class="lk">${esc(itemCode(it))}</span>`, c: dv ? teamDc(dv) : '' });
    });
  });
  // one unit under a group: its qty and rate; mixed units: the amount only
  const units = (nd) =>
    nd.leaf ? new Set([nd.leaf.unit]) : nd.kids.reduce((s, k) => (k.vis ? new Set([...s, ...units(k)]) : s), new Set());
  const cols = [
    {
      k: 'h',
      l: hasMat && bks.length === 1 ? 'Family › Division › Group › Material' : 'Bucket › group › item',
      v: (lf) => itemCode(lf.it),
    },
    { k: 'd', l: 'Description', v: (lf) => itemDesc(lf.it), cl: 'ds', dir: 1 },
    ...(hasMat
      ? [{ k: 'dv', l: 'Division', v: (lf) => (lf.div ? nm(lf.div) : ''), dc: (v) => teamDc(String(v).split(' ')[0]), gh: () => '' }]
      : []),
    {
      k: 'u',
      l: 'Unit',
      v: (lf) => lf.unit,
      h: (lf) => (lf.unit ? `<span class="tmu">${esc(lf.unit)}</span>` : ''),
      gh: (nd) => (nd.un ? `<span class="tmu">${esc(nd.un)}</span>` : '<span class="help">mixed</span>'),
    },
    { k: 'ln', l: 'Lines', n: 1, v: (lf) => lf.it.n || 0, f: (v) => (v ? v.toLocaleString('en-US') : '–') },
    {
      k: 'q',
      l: 'Qty',
      n: 1,
      v: (lf) => lf.q,
      f: (v, nd) => (nd && !nd.leaf && !nd.un ? '–' : v ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '–'),
      tf: 1,
      sumF: () => '',
    },
    {
      k: 'r',
      l: 'Rate',
      n: 1,
      v: (lf) => (lf.q ? lf.td / lf.q : 0),
      f: (v, nd) =>
        nd
          ? nd.leaf
            ? nd.leaf.q
              ? (nd.leaf.td / nd.leaf.q).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : '–'
            : nd.un && nd.s.q
              ? (nd.s.a / nd.s.q).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : '–'
          : '',
      tf: 1,
      sumF: () => '',
    },
    { k: 'a', l: 'Amount', n: 1, b: 1, v: (lf) => lf.td },
    {
      k: 'sh',
      l: 'Share',
      n: 1,
      v: (lf) => lf.td,
      f: (v) => (TT.ulTot ? ((100 * v) / TT.ulTot).toFixed(1) + '%' : ''),
      tf: 1,
    },
  ];
  TT.ulTot = leaves.reduce((s, lf) => s + lf.td, 0);
  TT.src = TT.src || {};
  TT.src[key] = { cols, leaves, groups };
  if (!TT.open[key]) TT.open[key] = new Set();
  if (roots.length === 1) roots = roots[0].kids; // one bucket: its hierarchy straight away
  return `<div class="stp tmrep">${ttRender(key, cols, roots, {
    totLab: 'Total · {n} items',
    groupAgg: (nd) => {
      const u = units(nd);
      nd.un = u.size === 1 ? [...u][0] : '';
    },
    tools: `<span class="help">rate = amount ÷ qty · qty and rate on a group only when its items share one unit</span>`,
  })}</div>`;
}
// ===================================================================================== WBS view: the cost by WBS element (CJI3), open a WBS to see its items
function teamWbs() {
  const p = teamPart(),
    key = 'wb:' + (p ? p.n : 'all'),
    mode = ttMode('wbm', 'q'), // q = qty · rate · amount · m = per month · c = cumulative
    withIt = ttMode('wbi', 'i') === 'i',
    wn = META.wbsNames || {},
    W = new Map(); // wbs › { a, q, mo[], items Map }
  for (let i = 0; i < N; i++) {
    if (!R.inc[i] || !teamBk(L.b[i])) continue;
    const w = S[L.wbs[i]] || '(no WBS)',
      e = W.get(w) || W.set(w, { a: 0, mo: new Float64Array(NP), it: new Map() }).get(w),
      a = R.amt[i],
      pp = R.per[i];
    e.a += a;
    e.mo[pp] += a;
    if (withIt) {
      const k = L.b[i] + '|' + L.it[i],
        x = e.it.get(k) || e.it.set(k, { b: L.b[i], ii: L.it[i], a: 0, q: 0, mo: new Float64Array(NP) }).get(k);
      x.a += a;
      x.q += L.qty[i];
      x.mo[pp] += a;
    }
  }
  // the months: up to the last one with cost (a month after the cut stays out)
  let hi = NP - 2;
  while (hi > 1 && ![...W.values()].some((e) => Math.abs(e.mo[hi]) >= 0.5)) hi--;
  const ms = PER.slice(1, hi + 1);
  // the WBS tree: a WBS's parent is the nearest code above it that CJI3 knows (R-SBAY.01-03-2-05 › R-SBAY.01-03 › R-SBAY.01 › R-SBAY)
  const known = new Set([...W.keys(), ...Object.keys(wn)]),
    up = (w) => {
      let q2 = w;
      for (;;) {
        const d = q2.lastIndexOf('-'),
          t = q2.lastIndexOf('.'),
          cut = Math.max(d > t ? d : -1, d > t ? -1 : t);
        if (cut <= 0) return null;
        q2 = q2.slice(0, cut);
        if (known.has(q2)) return q2;
      }
    },
    NODE = new Map(),
    node = (w) => NODE.get(w) || NODE.set(w, { id: w, w, kids: [], lab: `<b>${esc(w)}</b>`, sortTxt: w }).get(w),
    groups = [],
    leaves = [],
    gdiv = (bi, ii) => {
      const b = BK[bi],
        j = b.cols.indexOf('Division');
      return bi === MATI && j >= 0 ? S[b.items[ii].v[j]] : '';
    };
  // a WBS that has cost itself and WBS under it: its own row (amber) with its items
  const leafRows = (w, e, own) =>
    withIt
      ? [...e.it.values()].map((x) => {
          const it = BK[x.b].items[x.ii],
            dv = gdiv(x.b, x.ii),
            lf = { w, own, it, a: x.a, q: x.q, mo: x.mo, unit: itemUnit(it), name: itemDesc(it), div: dv };
          leaves.push(lf);
          return { id: w + '\u0001' + (own ? 'o' : '') + x.b + '|' + x.ii, leaf: lf, lab: '', c: dv ? teamDc(dv) : '' };
        })
      : [];
  for (const [w, e] of W) {
    let c = node(w),
      u = up(w);
    while (u) {
      const pn = node(u);
      if (!pn.kids.includes(c)) pn.kids.push(c);
      c = pn;
      u = up(u);
    }
  }
  for (const [w, e] of W) {
    const n = node(w);
    if (n.kids.length) {
      // cost on a WBS that has WBS under it: an amber row of its own
      const o = {
        id: w + '\u0001own',
        w,
        kids: leafRows(w, e, true),
        lab: `<b class="tmown">${esc(w)}</b>`,
        cls: 'own',
        sortTxt: w,
        ownE: e,
      };
      if (!withIt) {
        const lf = { w, own: true, it: null, a: e.a, q: 0, mo: e.mo, unit: '', name: wn[w] || '' };
        leaves.push(lf);
        o.leaf = lf;
        o.kids = null;
      } else groups.push(o.id);
      n.kids.unshift(o);
    } else if (withIt) n.kids.push(...leafRows(w, e, false));
    else {
      const lf = { w, it: null, a: e.a, q: 0, mo: e.mo, unit: '', name: wn[w] || '' };
      leaves.push(lf);
      n.leaf = lf;
    }
  }
  NODE.forEach((n) => {
    if (n.kids.length && !n.leaf) groups.push(n.id);
    else if (!n.leaf && !n.kids.length) n.kids = [];
  });
  const roots = [...NODE.values()].filter((n) => !up(n.w) && (n.leaf || n.kids.length));
  const per = (k) => ({
    k: 'm' + k,
    l: ms[k],
    n: 1,
    v: (lf) => (mode === 'c' ? lf.mo.slice(0, k + 2).reduce((s, x) => s + x, 0) : lf.mo[k + 1]),
  });
  const cols = [
    { k: 'w', l: 'WBS', v: (lf) => lf.w, w: 190 },
    ...(withIt
      ? [
          {
            k: 'it',
            l: 'Material',
            v: (lf) => (lf.it ? itemCode(lf.it) : ''),
            h: (lf) =>
              lf.it
                ? `<i class="dvd" style="background:${lf.div ? teamDc(lf.div) : '#94A3B8'}"></i><span class="lk">${esc(itemCode(lf.it))}</span>`
                : '',
            gh: (nd) => `<span class="help">${ttCount(nd)} items</span>`,
          },
        ]
      : []),
    {
      k: 'nm',
      l: withIt ? 'Name (CJI3) / Description' : 'Name (CJI3)',
      v: (lf) => lf.name,
      cl: 'ds',
      dir: 1,
      h: (lf) => esc(lf.name) + (lf.own && !lf.it ? ' <span class="tmp w">not on a lower WBS</span>' : ''),
      gh: (nd) => esc(wn[nd.w] || '') + (nd.cls === 'own' ? ' <span class="tmp w">not on a lower WBS</span>' : ''),
    },
    ...(mode === 'q'
      ? [
          ...(withIt
            ? [
                {
                  k: 'u',
                  l: 'Unit',
                  v: (lf) => lf.unit,
                  h: (lf) => (lf.unit ? `<span class="tmu">${esc(lf.unit)}</span>` : ''),
                  gh: () => '',
                },
                {
                  k: 'q',
                  l: 'Qty',
                  n: 1,
                  v: (lf) => lf.q,
                  f: (v, nd) => (nd && nd.leaf && v ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '–'),
                  tf: 1,
                  sumF: () => '',
                },
                {
                  k: 'r',
                  l: 'Rate',
                  n: 1,
                  v: (lf) => (lf.q ? lf.a / lf.q : 0),
                  f: (v, nd) =>
                    nd && nd.leaf && nd.leaf.q
                      ? (nd.leaf.a / nd.leaf.q).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      : '–',
                  tf: 1,
                  sumF: () => '',
                },
              ]
            : []),
          { k: 'a', l: 'Amount', n: 1, b: 1, v: (lf) => lf.a },
          {
            k: 'sh',
            l: 'Share',
            n: 1,
            v: (lf) => lf.a,
            f: (v) => (TT.wbTot ? ((100 * v) / TT.wbTot).toFixed(1) + '%' : ''),
            tf: 1,
          },
        ]
      : [...ms.map((m, k) => per(k)), { k: 'a', l: 'To date', n: 1, b: 1, v: (lf) => lf.a }]),
  ];
  TT.wbTot = leaves.reduce((s, lf) => s + lf.a, 0);
  TT.src = TT.src || {};
  TT.src[key] = { cols, leaves, groups };
  if (!TT.open[key]) TT.open[key] = new Set(roots.map((r) => r.id));
  return `<div class="stp tmrep">${ttRender(key, cols, roots, {
    flat: true,
    totLab: 'Total · ' + W.size + ' WBS',
    tools:
      ttSeg(
        'wbi',
        [
          ['i', 'WBS › ' + (p && p.n !== 'Materials' ? 'Item' : 'Material')],
          ['w', 'WBS only'],
        ],
        withIt ? 'i' : 'w'
      ) +
      ttSeg(
        'wbm',
        [
          ['q', withIt ? 'Qty · Rate · Amount' : 'Amount'],
          ['m', 'Per month'],
          ['c', 'Cumulative'],
        ],
        mode
      ),
  })}</div>`;
}
const ttCount = (nd) => {
  let n = 0;
  const go = (x) => (x.leaf ? x.vis && n++ : (x.kids || []).forEach(go));
  go(nd);
  return n.toLocaleString('en-US');
};
// the team pages, drawn into the steps page
function teamPage() {
  return ST.tab === 'home'
    ? teamHome()
    : ST.tab === 'ulist'
      ? teamUlist()
      : ST.tab === 'wbsv'
        ? teamWbs()
        : ST.tab === 'pdone'
          ? teamDone()
          : teamLog();
}
function teamCss() {
  const st = document.createElement('style');
  st.textContent =
    CALM_CSS +
    HOME_CSS +
    `body.team #mods,body.team #mcs,body.team #bExport{display:none!important}body.team #nav{display:block!important}body.team{--nw:232px}body.team.navfold{--nw:76px}body.team #mainrow,body.team #sbar{margin-left:var(--nw)!important}
body.team #nav .tmsub .tx{padding-left:18px;font-size:12.5px;opacity:.85}body.team #nav .tmsub .ni{opacity:.5}body.team #nav .tmback{color:#1D4ED8;font-weight:700}body.team #nav .tmlab{cursor:default;opacity:.9}body.team #nav .tmoff{opacity:.5}.tmdot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:0}
body.team.tmnotabs .dtabs{display:none!important}
.tmchip{position:relative;margin-left:6px}.tmb{display:flex;align-items:center;gap:7px;background:#fff;color:#14254A;border:0;border-radius:18px;padding:5px 12px 5px 8px;font:inherit;cursor:pointer;min-height:32px}.tmb b{font-size:13.5px}.tmv{font-weight:800;font-size:13.5px;color:#1D4ED8;white-space:nowrap}.tmb small{color:#6B7280;font-size:12px}.tmi{font-size:17px;line-height:1}
.tmmenu{position:absolute;top:40px;left:0;z-index:90;background:#fff;color:#1F2937;border:1px solid #CBD5E1;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.25);width:330px;padding:6px}.tmh{font-size:11px;font-weight:800;color:#6B7280;letter-spacing:.06em;padding:6px 10px}.tmmenu button,header.top .tmmenu button{color:#1F2937;display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;border-left:4px solid var(--c,#14254A)!important;border-radius:6px;padding:8px 10px;font:inherit;cursor:pointer;margin:2px 0}.tmmenu button:hover,.tmmenu button:focus,header.top .tmmenu button:hover{background:#F1F5F9;border-color:transparent;border-left-color:var(--c,#14254A)}.tmmenu button small{display:block;color:#6B7280;font-size:11.5px}.tmmenu button b{margin-left:auto;color:#16A34A}.tmf{font-size:11.5px;color:#6B7280;padding:6px 10px;border-top:1px solid #E5E7EB;margin-top:4px}
.tmhome .tmcyc{display:flex;align-items:stretch;gap:0;flex-wrap:nowrap}.tmst{background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;min-width:120px;display:flex;flex-direction:column;gap:3px;text-align:left;font:inherit;color:inherit;cursor:pointer}.tmst small{font-size:10.5px;font-weight:800;color:#6B7280;letter-spacing:.05em}.tmst b{font-size:14px}.tmst span{color:#6B7280;font-size:12.5px}.tmst .tmp{align-self:flex-start;color:inherit}
.tmst.done{border-color:#BBF7D0;background:#F0FDF4}.tmst.now{border:2px solid #2563EB;background:#EEF4FF}.tmst.next{opacity:.8}.tmst.big{flex:1;min-width:430px;cursor:default}.tmar{display:flex;align-items:center;color:#94A3B8;font-size:20px;padding:0 5px;font-style:normal}
.tmlane{display:grid;grid-template-columns:130px repeat(4,1fr);gap:4px;align-items:center;font-size:12px;margin:2px 0}.tmlane.h span{text-align:center;color:#6B7280;font-size:11px}.tmlane .c{border-radius:5px;padding:2px 5px;text-align:center;background:#EEF2F7;color:#6B7280}.tmlane .c.d{background:#DCFCE7;color:#166534}.tmlane .c.w{background:#FEF3C7;color:#92400E;font-weight:700}.tmlane .c.b{background:#DBEAFE;color:#1D4ED8;font-weight:700}.tmln{background:none;border:0;font:700 12.5px inherit;text-align:left;cursor:pointer;padding:2px 0;color:#1F2937;min-height:24px}.tmln:hover{text-decoration:underline}
.tmloop{margin:6px 60px 0 60px;border:2px dashed #CBD5E1;border-top:0;border-radius:0 0 14px 14px;height:18px;position:relative}.tmloop span{position:absolute;left:50%;transform:translateX(-50%);bottom:-10px;background:#F3F5F9;padding:0 8px;color:#6B7280;font-size:12px;font-weight:700;white-space:nowrap}
.tmcards{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:14px;margin-top:24px}.tmdone .tmcards{margin-top:0}.tmcard{background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px}.tmcard h3{margin:0 0 6px;font-size:14.5px}
.tmt{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:13px}.tmt td,.tmt th{padding:7px 8px;border-bottom:1px solid #EEF2F7;text-align:left}.tmt th{font-size:11.5px;color:#6B7280}.tmt .n{text-align:right;white-space:nowrap}.tmt .stpgo{white-space:nowrap}.tmt tr.tt td{font-weight:800;border-top:2px solid #94A3B8}.tmt td.ok{color:#16A34A;font-weight:800}.tmt td.bad{color:#B45309;font-weight:800}
.tmp{display:inline-block;border-radius:10px;padding:1px 8px;font-size:11.5px;font-weight:800;white-space:nowrap}.tmp.g{background:#E7F5EC;color:#2e7d32}.tmp.w{background:#FEF3C7;color:#92400E}.tmp.b{background:#DBEAFE;color:#1D4ED8}.tmp.r{background:#FDE8E8;color:#b42318}.tmp.x{background:#EEF2F7;color:#6B7280}
.tmdo{display:flex;gap:10px;align-items:center;margin-top:14px}.tmdo .pri{background:#2563EB;color:#fff;border:0;border-radius:7px;padding:9px 16px;font:700 13.5px inherit;cursor:pointer}.tmdo .pri:disabled{opacity:.45;cursor:default}.tmdo .stpok{margin:0}.tmwords{margin-top:14px}.tmwords summary{cursor:pointer;min-height:28px}.tmwords dl{display:grid;grid-template-columns:170px 1fr;gap:6px 14px;margin:10px 0 0;font-size:13px}.tmwords dt{font-weight:700}.tmwords dd{margin:0;color:#4B5563}.tmul{margin:4px 0 0;padding-left:18px;line-height:1.7}
.tmrep{padding-top:10px}.ttbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}.ttbar .sp{flex:1}.ttbar .seg{display:inline-flex;border:1px solid #CBD5E1;border-radius:6px;overflow:hidden;flex:none}.ttbar .seg button{border:0;border-right:1px solid #E5E7EB;background:#fff;padding:5px 10px;font:600 12.5px inherit;cursor:pointer;min-height:30px;white-space:nowrap;display:inline-flex;align-items:center;gap:5px}.ttbar .seg button:last-child{border-right:0}.ttbar .seg button.on{background:#14254A;color:#fff}.ttq{border:1px solid #CBD5E1;border-radius:6px;padding:5px 9px;font:inherit;min-width:180px;min-height:30px}
.ttchip{background:#DBEAFE;color:#1D4ED8;border:0;border-radius:12px;padding:4px 10px;font:700 12px inherit;cursor:pointer;min-height:26px}
.ttxb{display:flex;justify-content:flex-end;margin:-38px 0 8px auto;width:max-content;position:relative}.ttbar{padding-right:170px;flex-wrap:nowrap}.ttbar .ttchip{flex:none}
.tg{display:inline-grid;place-items:center;width:13px;height:13px;border:1px solid #CBD5E1;border-radius:2px;background:#fff;font:700 10px/1 system-ui;color:#64748B;margin-right:6px;padding:0;vertical-align:-1px;cursor:pointer;font-style:normal}button.tg{min-height:0}
.dvd{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:0}
.ttw{overflow-x:auto;max-width:100%}table.tt{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:13px;background:#fff;border:1px solid #E2E8F0;border-radius:8px;table-layout:auto}
table.tt th{position:sticky;top:0;z-index:2;background:#F8FAFC;font-size:12px;color:#4B5563;text-align:left;padding:8px 8px;border-bottom:1px solid #E2E8F0;white-space:nowrap}table.tt th.n{text-align:right}
table.tt td{padding:6px 8px;border-bottom:1px solid #EEF2F7;white-space:nowrap}table.tt td.n{text-align:right}table.tt td.b{font-weight:700}
table.tt td.ds{max-width:300px;overflow:hidden;text-overflow:ellipsis}table.tt tr.gp td{font-weight:600}table.tt tr.l0 td{background:#E8EEF8}table.tt tr.l1 td{background:#F1F5FB}table.tt tr.l2 td{background:#F8FAFD}table.tt tr.own td{background:#FFFBEB}.tmown{color:#B45309}
table.tt tfoot td{background:#F1F5F9;font-weight:800;border-top:2px solid #94A3B8}
.ttf{border:1px solid #CBD5E1;background:#fff;border-radius:3px;font-size:9px;width:17px;height:17px;padding:0;margin-left:5px;color:#475569;cursor:pointer;vertical-align:middle}.ttf.on{background:#2563EB;border-color:#2563EB;color:#fff}
.tmu{background:#EEF2F7;border-radius:4px;padding:0 5px;font-weight:700;font-size:11px;color:#475569}
.ttpop{position:fixed;z-index:120;background:#fff;border:1px solid #CBD5E1;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.22);width:280px;padding:8px;font-size:13px}.ttpop>button{display:block;width:100%;text-align:left;background:none;border:0;padding:6px;border-radius:5px;font:inherit;cursor:pointer}.ttpop>button:hover{background:#F1F5F9}.ttpop>button:disabled{color:#94A3B8;cursor:default}.ttpop hr{border:0;border-top:1px solid #E5E7EB;margin:4px 0}.tpq{width:100%;border:1px solid #CBD5E1;border-radius:6px;padding:5px 8px;font:inherit}
.tpl{border:1px solid #E2E8F0;border-radius:6px;max-height:260px;overflow:auto;margin:6px 0;padding:3px 0}.tpl label{display:flex;gap:6px;align-items:center;padding:3px 8px;cursor:pointer}.tpl label s{margin-left:auto;color:#94A3B8;text-decoration:none;font-size:12px}.tpb{display:flex;gap:6px;justify-content:flex-end}.tpb button{border:1px solid #CBD5E1;background:#fff;border-radius:6px;padding:5px 14px;font:600 13px inherit;cursor:pointer}.tpb .pri{background:#2563EB;border-color:#2563EB;color:#fff}`;
  document.head.appendChild(st);
}
