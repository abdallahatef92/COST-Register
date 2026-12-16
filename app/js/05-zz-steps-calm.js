// ---- Steps preview · calm design (owner, 15 Dec 2026): "I don't know where I am" + "the screen is crowded".
// One place says where you are – the left menu (the step you are on filled, done steps ✓, a progress bar); the page
// says it once more in one small line (Materials › Step 3 of 5). The same step list feeds the menu, the home and the line.

// the steps of a part's cycle, each with its state: done · off (nothing to do in this project) · open
function calmSteps(p) {
  const a = teamAdj(p),
    ao = teamAdjOpen(p),
    l = teamLeft(p),
    ck = TEAM_CHK[p.n],
    s = teamState(p),
    bks = teamBks(p),
    chk = modBadge('sec:chk'),
    filesOk = !!(chk && chk[1] === 'ok'),
    short = (v) => (v > 999 ? Math.round(v / 100) / 10 + 'k' : String(v)),
    st = [
      {
        k: 'files',
        go: 'files',
        l: 'Files',
        done: filesOk,
        cnt: filesOk ? '' : 'wait',
        d: (TEAM_FILES[p.n] || []).length ? TEAM_FILES[p.n].map((f) => f[1]).join(' · ') + ' + CJI3' : 'CJI3 – from Project overall',
        next: 'the SAP files for this cut are not all read yet',
        on: () => modNow().k === 'data' && !['split', 'uml', 'cmp', 'xport'].includes(ST.tab) && !TEAM_PG.includes(ST.tab), // every Files tab
      },
      {
        k: 'adj',
        go: a[0],
        l: 'Adjust',
        off: !a.length && 'Nothing to adjust in ' + p.n,
        done: !ao,
        cnt: ao ? ao + ' left' : '',
        d: a.length
          ? a.map((go) => (modItems(MODS.find((m) => m.k === 'adj')).find(([g]) => g === go) || [, go])[1]).join(' · ')
          : 'nothing to adjust',
        next: plural(ao, 'decision') + ' wait' + (ao === 1 ? 's' : '') + ' for you',
        on: () => modNow().k === 'adj' && !TEAM_PG.includes(ST.tab), // every Adjust page of the part
      },
      {
        k: 'cod',
        go: bks.length ? 'bk:' + (bks.find((i) => (leftStats().bk[i] || {}).n) ?? bks[0]) : '',
        l: 'Code',
        off: !bks.length && 'No ' + p.n + ' lines in CJI3 – nothing to code',
        done: !l,
        cnt: l ? short(l) : '',
        d: l ? plural(l, 'item') + ' to code' : 'every item coded',
        next: plural(l, 'item') + ' to code, biggest first',
        on: () => (['cod', 'lines'].includes(ST.tab) && teamBk(ST.bk)) || stpLook(),
      },
      ...(ck
        ? [
            {
              k: 'chk',
              go: ck[0],
              l: ck[1],
              done: teamChecked(p),
              cnt: teamChecked(p) ? '' : 'look',
              d: teamChecked(p) ? 'looked at' : 'to look',
              next: ck[2],
              on: () => modIs(ck[0]),
            },
          ]
        : []),
      {
        k: 'done',
        go: 'pdone',
        l: 'Done',
        done: s === 'done',
        cnt: s === 'ready' ? 'ready' : '',
        d: s === 'done' ? 'closed for the cut' : s === 'ready' ? 'ready to mark' : 'opens at 0 left',
        next: 'mark ' + p.n + ' done for this cut',
        on: () => ['pdone', 'cmp'].includes(ST.tab),
      },
    ];
  st.forEach((x, i) => (x.i = i + 1));
  const nx = st.find((x) => !x.off && !x.done); // the step to do next
  if (nx) nx.now = true;
  return st;
}
// the Project overall cycle (owner, 16 Dec 2026 – the register goes in at 1 and comes out at 7): Upload · CJI3 summary · Split &
// buckets · Adjust · Code (optional) · Reports · Download register. The pages behind each step are today's, only their place moved.
// The parts keep their own 5 steps (calmSteps). Each step: d = what it is, s = its state on Home (c: g ok · w open · r to code/error).
const CALM_S2 = ['csum', 'dcov', 'chk', 'sub:bridge']; // CJI3 summary: its own page first, then CJI3 coverage, Checks and Bridge to CJI3
const calmShort = (v) => (v > 999 ? Math.round(v / 100) / 10 + 'k' : String(v));
const calmS2On = () => CALM_S2.some((go) => modIs(go));
// the Files tabs of the step on screen (Project overall): CJI3 summary keeps its 4, Upload the rest (parts: every tab, as today –
// the CJI3 summary is Project overall's step)
const calmDataTabs = (its) =>
  !SUI ? its : teamPart() ? its.filter(([go]) => go !== 'csum') : its.filter(([go]) => CALM_S2.includes(go) === calmS2On());
function calmAllSteps() {
  const chk = modBadge('sec:chk'),
    um = mapUnmapped(),
    ad = stepTasks('adj').filter((x) => !x.ok && !x.info),
    ls = leftStats(),
    xp = jobExported(),
    tie = Math.abs(R.diff) < 0.01,
    fl = ((META.dlog || {}).files || []).filter((f) => f.used),
    prev = fl.some((f) => f.src === 'prev'),
    nf = fl.filter((f) => f.src !== 'prev' && f.src !== 'cji3').length,
    nb = BK.filter((b, i) => stpPart(i) >= 0).length,
    st = [
      {
        k: 'up',
        go: 'files',
        l: 'Upload',
        done: !!(chk && chk[1] === 'ok'),
        cnt: chk && chk[1] !== 'ok' ? chk[0] : '',
        d: (prev ? 'register + ' : '') + 'CJI3 + ' + plural(nf, 'file'),
        s: chk && chk[1] === 'ok' ? ['g', 'all read ✓'] : ['w', (chk && chk[2]) || 'files missing'],
        next: 'read the register and this month’s SAP files',
        on: () => modNow().k === 'data' && !calmS2On() && !['split', 'uml', 'xport'].includes(ST.tab) && !TEAM_PG.includes(ST.tab),
      },
      {
        k: 'cj',
        go: 'csum',
        l: 'CJI3 summary',
        done: tie,
        cnt: tie ? '' : '!',
        cc: 'bad',
        d: 'CJI3 ' + fmt(META.cost),
        s: tie ? ['g', 'ties 0.00 ✓'] : ['r', 'difference ' + fmt2(R.diff)],
        next: 'the register must tie to CJI3',
        on: calmS2On,
      },
      {
        k: 'split',
        go: 'split',
        l: 'Split & buckets',
        done: !um,
        cnt: um ? calmShort(um) : '',
        cc: 'bad',
        d: STP_PARTS.length + ' parts · ' + plural(nb, 'bucket'),
        s: um ? ['r', um.toLocaleString('en-US') + ' unmapped'] : ['g', '0 unmapped'],
        next: plural(um, 'CJI3 line') + ' without a bucket',
        on: () => ['split', 'uml', 'rules'].includes(ST.tab),
      },
      {
        k: 'adj',
        go: 'adjo',
        l: 'Adjust',
        done: !ad.length,
        cnt: ad.length ? ad.length + ' left' : '',
        d:
          modItems(MODS.find((m) => m.k === 'adj'))
            .filter(([go]) => !['adjo', 'adjl'].includes(go))
            .map(([, l]) => STP_TABN[l] || l)
            .join(' · ') || 'nothing to decide',
        s: ad.length ? ['w', ad.length + ' to decide'] : ['g', 'all decided ✓'],
        next: plural(ad.length, 'decision') + ' wait' + (ad.length === 1 ? 's' : '') + ' for you',
        on: () => modNow().k === 'adj' && !TEAM_PG.includes(ST.tab),
      },
      {
        k: 'cod',
        go: stpFirstBk(),
        l: 'Code',
        opt: 'optional',
        done: !ls.n,
        cnt: ls.n ? calmShort(ls.n) : '',
        cc: 'bad',
        d: 'optional · biggest first',
        s: ls.n ? ['r', plural(ls.n, 'item') + ' to code'] : ['g', 'every item coded ✓'],
        next: plural(ls.n, 'item') + ' to code, biggest first',
        on: () => modNow().k === 'cod' && !TEAM_PG.includes(ST.tab),
      },
      {
        k: 'rep',
        go: 'sum',
        l: 'Reports',
        done: xp, // the reports go out in the downloaded register
        d: '6 groups',
        s: ['x', 'Overview › Forecast'],
        next: 'look at the reports of the month',
        on: () => (modNow().k === 'act' && !TEAM_PG.includes(ST.tab)) || ['ulist', 'wbsv'].includes(ST.tab),
      },
      {
        k: 'xport',
        go: 'xport',
        l: 'Download register',
        done: xp,
        d: R.repLab + ' · one Excel file',
        s: xp ? ['g', 'downloaded ✓'] : ['x', 'after Adjust'],
        next: 'download the register of ' + R.repLab,
        on: () => ST.tab === 'xport',
      },
    ];
  st.forEach((x, i) => (x.i = i + 1));
  const nx = st.find((x) => !x.done && !x.opt); // Code is optional: the next step skips it
  if (nx) nx.now = true;
  return st;
}
// the cycle block of the left menu: "Cycle · 1 of 5 done", a bar, one row per step (✓ done · the one you are on filled)
function calmNavCycle(st, title, subs) {
  const nd = st.filter((x) => x.done || x.off).length,
    row = (x) => {
      const on = x.on(),
        cls = `nlk cst${on ? ' on' : ''}${x.done ? ' dn' : ''}${x.now ? ' nw' : ''}${x.off ? ' tmoff' : ''}`,
        dot = `<span class="ni cd" aria-hidden="true">${x.done ? '✓' : x.off ? '–' : x.i}</span>`,
        tip = x.off || (x.done ? x.l + ' – done' : x.now ? x.l + ' – the next step' : x.l),
        b = x.cnt ? `<span class="nst"><b class="${x.done ? 'ok' : x.cc || 'w'}">${esc(x.cnt)}</b></span>` : '',
        tx = `<span class="tx">${esc(x.l)}${x.opt ? ` <small class="copt">${esc(x.opt)}</small>` : ''}</span>`;
      return (
        (x.off || x.lab
          ? `<div class="${cls} tmlab" title="${esc(tip)}">${dot}${tx}${b}</div>`
          : `<button class="${cls}" data-mgo="${esc(x.go)}" title="${esc(tip)}"${on ? ' aria-current="step"' : ''}>${dot}${tx}${b}</button>`) +
        ((subs && subs[x.k]) || '')
      );
    };
  return `<div class="ng cng">${esc(title)} · ${nd} of ${st.length} done</div><div class="cprog" role="progressbar" aria-valuemin="0" aria-valuemax="${st.length}" aria-valuenow="${nd}" aria-label="${esc(title)} progress"><i style="width:${(100 * nd) / st.length}%"></i></div>${st.map(row).join('')}`;
}
// the page header (one line above the title says where you are; the title is short; the figures sit next to it)
function calmHead(stt, fig) {
  const p = teamPart(),
    st = p ? calmSteps(p) : calmAllSteps(),
    cur = st.find((x) => x.on()),
    parts = String(stt[0] || '')
      .split(' · ')
      .filter((x) => x && x !== (p ? p.n : 'Project'))
      .filter((x, i, a) => !(a[i + 1] && a[i + 1].includes(x))); // "Export · Export to Excel" reads "Export to Excel"
  let crumb = '',
    title = parts.join(' · ');
  if (ST.tab === 'home') {
    const cd = new Date(String(ST.cut) + 'T00:00:00');
    crumb = isNaN(cd) ? '' : ' · cut ' + dLong(String(ST.cut));
    title = p ? 'Your cycle' : 'Home';
  } else if (cur) {
    crumb = ` › Step ${cur.i} of ${st.length}`;
    if (cur.k === 'cod') {
      title = stpLook() ? parts.slice(1).join(' · ') || 'Code' : 'Code';
      if (stpLook()) crumb += ' › Code';
    } else
      title =
        ST.tab === 'cmp'
          ? 'Excel vs tool'
          : !p
            ? cur.l + (parts.length > 1 && parts[parts.length - 1] !== cur.l ? ' · ' + parts[parts.length - 1] : '')
            : parts.join(' · ') || cur.l; // Project overall: the menu's name for the step
  } else if (parts[0] === 'Reports') {
    crumb = ' › Reports';
    title = parts.slice(1).join(' · ');
  } else if (ST.tab === 'plog') crumb = ' › History';
  else if (!p && ['pkl', 'rlist', 'cmp'].includes(ST.tab)) {
    crumb = ' › Set-up';
    title = parts[parts.length - 1];
  }
  // design A (owner, 16 Dec 2026): the title and its figures sit in the navy top bar, after the part – no "Step 3 of 5"
  // (the left menu shows the step); a report or History keeps one small word before the title
  const pre = crumb.startsWith(' › Step') || ST.tab === 'home' ? '' : crumb.replace(/^ › /, '');
  return `<span class="slash" aria-hidden="true">/</span><div class="r1">${pre ? `<small class="pre">${esc(pre)}</small>` : ''}<h2 title="${esc(stt[1] || '')}">${esc(title)}</h2>${fig ? `<div class="kp">${fig}</div>` : ''}</div>`;
}
// the coding desk's tick box (owner, calm design): instead of To code / Coded / All – one box and how far you are
function stpHide(ln, cur, cm) {
  const tot = cm.todo + cm.coded,
    on = cur === 'todo',
    w = (ln ? 'line' : 'item') + (cm.todo + cm.coded === 1 ? '' : 's'),
    p = tot ? (100 * cm.coded) / tot : 100,
    nf = (v) => v.toLocaleString('en-US');
  return `<button class="stphide${on ? ' on' : ''}" data-cm="${on ? 'all' : 'todo'}" role="checkbox" aria-checked="${on}" title="${on ? 'Ticked: only what is left to code – untick to see every ' + (ln ? 'line' : 'item') : 'Tick to see only what is left to code'}"><i aria-hidden="true">${on ? '✓' : ''}</i>Hide coded ${ln ? 'lines' : 'items'}</button><span class="stpprog" role="progressbar" aria-label="Coded" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(p)}" title="${p.toFixed(1)}% coded"><i style="width:${p}%"></i></span><span class="stpprt"><b>${nf(cm.coded)}</b> of ${nf(tot)} ${w} coded · ${cm.todo ? `<b class="o">${nf(cm.todo)} to code</b>` : '<b class="g">all coded ✓</b>'}</span>`;
}
// the part's home (owner, calm design): one card says the next step, a line of steps, the biggest items left, who changed what
function calmPartHome(p) {
  const st = calmSteps(p),
    nx = st.find((x) => x.now),
    after = nx ? st.slice(nx.i).find((x) => !x.off && !x.done) : null,
    bks = teamBks(p),
    s = teamState(p),
    x = stpParts().P.find((y) => y.n === p.n) || { cj: 0, td: 0 },
    tdTot = bks.reduce((s2, bi) => s2 + BK[bi].items.reduce((t, it) => t + (it.td || 0), 0), 0),
    todo = bks
      .flatMap((bi) => BK[bi].items.filter((it) => it.inc !== 'No' && statusOf(it) !== 'Coded').map((it) => [bi, it]))
      .sort((u, v) => Math.abs(v[1].td || 0) - Math.abs(u[1].td || 0)),
    top = todo.slice(0, 5),
    topSum = todo.slice(0, 20).reduce((t, [, it]) => t + Math.abs(it.td || 0), 0),
    allSum = todo.reduce((t, [, it]) => t + Math.abs(it.td || 0), 0),
    others = ST.log
      .filter((y) => teamOther(y, p))
      .slice(-3)
      .reverse(),
    tie = Math.abs(tdTot - x.cj) < 0.5;
  const card = nx
    ? `<div class="cnext"><div><div class="k">NEXT STEP</div><div class="t">${'①②③④⑤'[nx.i - 1]} ${esc(nx.l)} – ${esc(nx.next)}</div>${after ? `<div class="s">Then ${'①②③④⑤'[after.i - 1]} ${esc(after.l)}: ${esc(after.d)}</div>` : ''}</div>${nx.go ? `<button class="cgo" data-mgo="${esc(nx.go)}">Open ${esc(nx.l)} ›</button>` : ''}</div>`
    : `<div class="cnext dn"><div><div class="k">ALL DONE</div><div class="t">${esc(p.n)} is closed for this cut ✓</div><div class="s">The next cut starts with the new CJI3 – your codes carry over.</div></div><button class="cgo" data-mgo="ulist">Open the reports ›</button></div>`;
  const rail = `<div class="crail">${st
    .map(
      (y) =>
        `<button class="crs${y.done ? ' dn' : ''}${y.now ? ' nw' : ''}${y.off ? ' off' : ''}" ${y.off ? 'disabled' : `data-mgo="${esc(y.go)}"`} title="${esc(y.off || y.l)}"><span class="d" aria-hidden="true">${y.done ? '✓' : y.off ? '–' : y.i}</span><span><b>${esc(y.l)}</b><small>${esc(y.off ? '–' : y.d)}</small></span></button>`
    )
    .join('<i class="cln" aria-hidden="true"></i>')}</div>`;
  const big = top.length
    ? `<table class="tmt">${top
        .map(
          ([bi, it]) =>
            `<tr><td><b>${esc(itemCode(it))}</b> <span class="help" dir="auto">${esc(itemDesc(it))}</span></td><td class="n">${fmt(it.td || 0)}</td><td class="n"><button class="stpgo" data-mgo="bk:${bi}">Code ›</button></td></tr>`
        )
        .join('')}</table>`
    : `<p class="help">Every item of ${esc(p.n)} has its codes. ${s === 'done' ? 'Your part is done ✓' : 'Open Done to close your part.'}</p>`;
  return `<div class="stp tmhome calm">${card}${rail}
<div class="tmcards">
<div class="tmcard"><h3>${top.length ? 'Biggest items to code' : 'Nothing left to code'}${top.length ? ` <span class="help">top ${top.length} of ${todo.length.toLocaleString('en-US')}${todo.length > 20 ? ` · ${allSum ? Math.round((100 * topSum) / allSum) : 0}% of the amount is in the top 20` : ''}</span>` : ''}</h3>${big}</div>
<div class="tmcard"><h3>Changes by others</h3>${others.length ? `<table class="tmt">${others.map((y) => `<tr><td>${TEAM_IC[y.role === 'Project overall' ? 'all' : y.role] || '·'} ${esc(y.role)}</td><td dir="auto">${esc(y.label)}</td><td class="help">${esc(new Date(y.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td></tr>`).join('')}</table><button class="stpgo" data-mgo="plog">See all ›</button>` : `<p class="help">No one else changed ${esc(p.n)}.</p>`}
<h3 style="margin-top:14px">Ties to CJI3</h3><p class="${tie ? 'cok' : 'cbad'}">${fmt(tdTot)} ${tie ? '= CJI3 ✓' : '· CJI3 ' + fmt(x.cj) + ' · ' + fmt(tdTot - x.cj) + ' added in Adjust'}</p></div>
</div>${TEAM_WORDS}</div>`;
}
const CALM_CSS = `
body.team header.top{height:48px}body.team header.top .stpprev{opacity:.75}
body.team header.top label.cut{order:20;margin-left:14px;background:none!important;border:0!important;box-shadow:none!important;color:#fff}body.team header.top label.cut small{display:none}body.team header.top label.cut #cut{color:#FFD56B;font-weight:700;font-size:13.5px;background:transparent;border:0}body.team header.top label.cut #cut{color-scheme:light}body.team header.top label.cut #cut option{color:#1B2A41;background:#fff;font-weight:500}body.team header.top label.cut #cut option:checked{background:#E0E7FF;color:#1F3864;font-weight:700}body.team header.top label.cut span::before{content:'Cut ';color:#fff;opacity:.85;font-size:12.5px}
body.team header.top #hasv{order:19;margin-left:auto}body.team header.top #hasv a.asv{background:none!important;border:0!important;box-shadow:none!important;color:#FFB4A8!important;font-size:12.5px;padding:0 4px;min-height:0}body.team header.top #hasv a.asv>:not(.ash){display:none!important}body.team header.top #hasv a.asv::before,body.team header.top #hasv a.asv::after{content:none!important;display:none!important}
body.team header.top #hHelp{order:21;margin-left:12px}body.team header.top #hSet{order:22}
body.team #nleg{display:none!important}
body.team #nav .cng{display:flex;justify-content:space-between}body.team #nav .cprog{height:5px;background:#E8ECF2;border-radius:3px;margin:2px 10px 6px;overflow:hidden}body.team #nav .cprog i{display:block;height:100%;background:#2F6B3A;border-radius:3px}
body.team #nav .cst .cd{width:20px;height:20px;border-radius:50%;border:1.5px solid #C3CAD6;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#6B7280;flex:none;line-height:1}
body.team #nav .cst.dn .cd{background:#2F6B3A;border-color:#2F6B3A;color:#fff}body.team #nav .cst.nw .cd{border-color:#2563EB;color:#2563EB}
body.team #nav .nlk.on{background:#1F3864!important;color:#fff!important;font-weight:700}body.team #nav .nlk.on .tx{color:#fff}body.team #nav .nlk.on .ni{color:#fff;opacity:1}body.team #nav .nlk.on .cd{background:#fff;border-color:#fff;color:#1F3864}body.team #nav .nlk.on .nst b{background:transparent;color:#FFD56B}
body.team #cmdbar #bFocus{font-size:0;width:32px;padding:0}body.team #cmdbar #bFocus::before{content:'⤢';font-size:15px}
body.team #cmdNav button.nx{background:#2563EB;border-color:#2563EB;color:#fff}
/* design A (owner, 16 Dec 2026) – skills: interface-design (dammyjay93) + better-ui (jakubkrehel): navy top bar only, white menu, thin soft lines */
body.team header.top{background:#1F3864;height:52px}
body.team header.top .tmb{background:rgba(255,255,255,.09);color:#fff;border-radius:8px;min-height:34px}body.team header.top .tmb b,body.team header.top .tmv{color:#fff}body.team header.top .tmb small{display:none}
body.team header.top #phd{display:flex;align-items:center;gap:12px;margin:0 0 0 4px;padding:0;min-width:0;background:none;border:0;color:#fff}
body.team header.top #phd .slash{color:#5B74A3;font-size:20px;font-weight:300}
body.team header.top #phd .r1{display:flex;align-items:center;gap:22px;flex-wrap:nowrap;min-width:0}
body.team header.top #phd .pre{color:#A9B8D3;font-size:12px;margin-right:-12px;white-space:nowrap}
body.team header.top #phd h2{font-size:19px;font-weight:700;color:#fff;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px}
body.team header.top #phd .kp{display:flex;gap:22px;margin:0;padding:0}body.team header.top #phd .kp div{display:flex;flex-direction:column;gap:0;white-space:nowrap}
body.team header.top #phd .kp div span{font-size:10px;line-height:1.2;color:#A9B8D3;text-transform:uppercase;letter-spacing:.05em}
body.team header.top #phd .kp b{font-size:15px;line-height:1.25;color:#fff}body.team header.top #phd .kp b.w{color:#FCA5A5}body.team header.top #phd .kp b.g{color:#86EFAC}body.team header.top #phd .kp b.r{color:#FCA5A5}
body.team header.top #phd .chkwhy,body.team header.top #phd>:not(.slash):not(.r1){display:none}
body.team #phrow{min-height:0;padding:6px 18px 0;border:0;background:none}body.team #phrow #cmdbar{margin-left:auto;width:auto;padding:0;border:0;background:none}
body.team #mainrow{position:relative}body.team.hasway #phrow{position:absolute;right:0;top:0;z-index:6;padding-top:6px}
body.team.hasway .cway{padding-right:330px;min-height:44px;flex-wrap:nowrap}
body.team #cmdNav button.nx{background:#1F3864;border-color:#1F3864;color:#fff}body.team #cmdNav button:not(.nx){background:none;border-color:transparent;color:#1F3864;font-weight:600}
body.team #nav{background:#fff;border-right:1px solid #E5E7EB}
body.team #nav .nlk.on{background:#EEF2FF!important;color:#1F3864!important;font-weight:700}body.team #nav .nlk.on .tx,body.team #nav .nlk.on .ni{color:#1F3864}body.team #nav .nlk.on .cd{background:#1F3864;border-color:#1F3864;color:#fff}body.team #nav .nlk.on .nst b{background:#E0E7FF;color:#1F3864}
body.team #nav .cst.dn .cd{background:#16A34A;border-color:#16A34A}body.team #nav .cprog i{background:#16A34A}body.team #nav .cprog{background:#E5E7EB}
.cway .lbl{color:#6B7280}.cway .stabs{border:1px solid #E5E7EB;border-radius:8px}.cway .stab{display:inline-flex;align-items:center;gap:7px;color:#374151;font-weight:500;border-right:1px solid #E5E7EB!important}
.cway .stab::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--wc,#9CA3AF);flex:none}.cway .stab[disabled]::before{opacity:.45}
body.team .cway .stab.on{background:#F0FDF4!important;color:#14532D!important;font-weight:650;box-shadow:inset 0 -2px 0 var(--wc,#16A34A)}body.team .cway .stab.on b{color:#16A34A}
body.team .cway .clk{display:none}body.team.hasway .chint{margin:-2px 18px 2px 60px}
#fstrip,.fstrip{display:flex;align-items:center;gap:10px;padding:6px 12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;margin:0 0 6px;color:#7F1D1D;font-size:12.5px;min-height:38px}#fstrip[hidden],.fstrip[hidden]{display:none}
:is(#fstrip,.fstrip) .ft{color:#DC2626;font-size:14px}:is(#fstrip,.fstrip) .fl{color:#DC2626}:is(#fstrip,.fstrip) .fm{white-space:nowrap}:is(#fstrip,.fstrip) .sp{flex:1}
:is(#fstrip,.fstrip) .fch{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid #FCA5A5;border-radius:14px;padding:2px 4px 2px 10px;color:#991B1B;font-weight:600;max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
:is(#fstrip,.fstrip) .fch button{border:0;background:none;color:#DC2626;cursor:pointer;font-size:11px;min-width:22px;min-height:22px;border-radius:50%;padding:0}:is(#fstrip,.fstrip) .fch button:hover{background:#FEE2E2}
:is(#fstrip,.fstrip) .fmore{color:#991B1B;text-decoration:underline dotted;cursor:help;white-space:nowrap}
:is(#fstrip,.fstrip) .fclr{background:#DC2626;color:#fff;border:0;border-radius:7px;padding:6px 12px;font:700 12.5px inherit;cursor:pointer;white-space:nowrap;min-height:30px}:is(#fstrip,.fstrip) .fclr:hover{background:#B91C1C}
body.team #tools .rr2{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;row-gap:6px}body.team #tools .rr2 .rgt{display:contents}body.team #tools .rr2 #q{order:-2;width:220px;margin:0}body.team #tools .rr2 .rgt>:not(#q){order:5}body.team #tools .rr2 #cnt{margin-left:auto}body.team #tools .rr2 .stdxi{order:6}
body.team #bClr{display:none!important}body.team #mr .pkt #mrQ{order:-1;width:220px}body.team #mr .fstrip{margin:0 12px 6px}body.team #tools>#q{order:-1;width:230px;max-width:230px!important;margin-right:6px}
body.team #th th.fon{color:#DC2626;box-shadow:inset 0 -2px 0 #DC2626}body.team #th th.fon .fb,body.team #th .fb.act{color:#fff!important;background:#DC2626!important;border-color:#DC2626!important}.ttf.on{background:#DC2626!important;border-color:#DC2626!important}
body.team #th th{background:#F3F5F8;border-right:1px solid #E6E9EF;border-bottom:1px solid #E3E7ED;color:#4B5563}body.team #tb td{border-bottom:1px solid #EDF0F4;border-right:1px solid #F1F3F6}
.stphb{display:none!important}
.cway{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 18px 0}.cway .lbl{color:#6B7280;font-size:12px}.cway .stabs{border:1px solid #C9D1DE;border-radius:8px;overflow:hidden;background:#fff;gap:0;padding:0;margin:0}.cway .stab{border:0!important;border-right:1px solid #E3E7EE!important;border-radius:0!important;margin:0!important;padding:6px 13px!important;font-weight:600;background:#fff}.cway .stab:last-child{border-right:0!important}.cway .stab.on{background:#1F3864!important;color:#fff!important}.cway .stab b{background:none!important;color:#9CA3AF;margin-left:5px;padding:0}.cway .stab.on b{color:#FFD56B}.cway .stab[disabled]{color:#9CA3AF;background:#F8FAFC}
.cway .sp{flex:1}.cway .clk{background:none;border:0;color:#2563EB;font:600 12.5px inherit;cursor:pointer;padding:4px;min-height:28px}.cway .clk:hover{text-decoration:underline}.cway .clk.on{color:#1F3864;text-decoration:underline}
.chint{color:#6B7280;font-size:12px;margin:4px 18px 4px 52px;flex-basis:100%}body.team #stpw{flex-wrap:wrap}.chint b{color:#1D2433}
#tools .stphide{display:inline-flex;align-items:center;gap:7px;background:none;border:0;font:600 12.5px inherit;color:#1D2433;cursor:pointer;padding:4px 2px;min-height:30px}#tools .stphide i{width:16px;height:16px;border-radius:4px;border:1.5px solid #8B95A5;background:#fff;color:#fff;font-size:10px;font-style:normal;display:inline-flex;align-items:center;justify-content:center}#tools .stphide.on i{background:#1F3864;border-color:#1F3864}
#tools .stpprog{width:130px;height:9px;border-radius:5px;background:#F6D7A7;overflow:hidden;display:inline-block}#tools .stpprog i{display:block;height:100%;background:#2F6B3A}#tools .stpprt{font-size:12px;color:#4B5563;white-space:nowrap}#tools .stpprt b{color:#1D2433}#tools .stpprt b.o{color:#B45309}#tools .stpprt b.g{color:#2F6B3A}
body.team #tools b.tt,body.team #tools .help.ts{display:none}body.team #pg-tbl.codm #tools{flex-wrap:nowrap}body.team #pg-tbl.codm #tools .sgrp{font-size:0}body.team #pg-tbl.codm #tools .sgrp select{font-size:12.5px}body.team #pg-tbl.codm #tools #bFit{font-size:0;min-width:32px}body.team #pg-tbl.codm #tools #bFit::before{content:'↔';font-size:14px}body.team #pg-tbl.codm #tools #q{max-width:230px}
body.team #pg-tbl.codm #tools .stdchip,body.team #pg-tbl.codm #cnt{display:none!important}
body.team tr.it.cdok td{background:#F7FBF5}body.team tr.it.cdhd td{background:#FDF2F8}
.calm .cnext{background:#fff;border:1px solid #DDE2EA;border-left:5px solid #2563EB;border-radius:12px;padding:16px 22px;display:flex;align-items:center;justify-content:space-between;gap:16px}.calm .cnext.dn{border-left-color:#2F6B3A}.calm .cnext .k{font-size:10.5px;font-weight:800;color:#2563EB;letter-spacing:.07em}.calm .cnext.dn .k{color:#2F6B3A}.calm .cnext .t{font-size:18px;font-weight:700;margin:3px 0}.calm .cnext .s{color:#6B7280}
.calm .cgo{background:#2563EB;color:#fff;border:0;border-radius:8px;padding:10px 18px;font:700 14px inherit;cursor:pointer;white-space:nowrap}
.calm .crail{display:flex;align-items:center;margin:20px 4px 16px}.calm .cln{flex:1;height:2px;background:#DDE2EA;margin:0 10px;min-width:12px}
.calm .crs{display:flex;align-items:center;gap:8px;background:none;border:0;font:inherit;color:inherit;cursor:pointer;text-align:left;padding:2px}.calm .crs .d{width:26px;height:26px;border-radius:50%;border:2px solid #C3CAD6;display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:#6B7280;font-size:12px;flex:none}.calm .crs b{display:block;font-size:13px}.calm .crs small{display:block;color:#6B7280;font-size:11.5px;white-space:nowrap}
.calm .crs.dn .d{background:#2F6B3A;border-color:#2F6B3A;color:#fff}.calm .crs.nw .d{border-color:#2563EB;color:#2563EB;box-shadow:0 0 0 4px rgba(37,99,235,.13)}.calm .crs.nw b{color:#2563EB}.calm .crs.off{opacity:.5;cursor:default}
.calm .tmcards{margin-top:0;grid-template-columns:minmax(0,2fr) minmax(0,1fr)}.calm .cok{color:#2F6B3A;font-weight:700}.calm .cbad{color:#B45309;font-weight:700}
@media (max-width:1500px){body.team header.top #phd .r1{gap:14px}body.team header.top #phd .kp{gap:14px}body.team header.top #phd h2{font-size:17px}body.team header.top #phd .kp b{font-size:14px}}
@media (max-width:1280px){body.team #pg-tbl.codm #tools{flex-wrap:wrap}}@media (max-width:1180px){.calm .crs small{display:none}body.team #phd .kp{gap:12px}}
`;
