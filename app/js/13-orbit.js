// =====================================================================================  Cost Register, Split › Orbit view
// The same figures as the Split table, as a picture you can turn in 3D (owner, 27 Dec 2026). It works like a pivot: the
// cost in the middle, split by file, supplier, material group, material, GL, document type, WBS, month or indirect code;
// click a circle to go inside it and split that by any of the others, in any order. Drawn on a canvas, offline, no library.
const ORB = {
  view: 'table',
  f: '',
  by: 'file',
  then: 'auto',
  path: [],
  month: false,
  page: 0,
  all: false,
  q: '',
  cmp: false,
  sel: [],
  // the camera
  rx: 0.18,
  ry: -0.2,
  z: 1,
  dx: 0,
  dy: 0,
  move: false,
  spin: false,
  full: false,
  // what the last drawing needs
  lines: [],
  cur: null,
  scene: null,
};
const ORB_COL = { material: '#4F8BE0', subs: '#D9650F', ga: '#2FA897', orders: '#E6C229', assets: '#93A3BC', none: '#E07A78' };
const ORB_CAT = {
  file: '#93A3BC',
  sup: '#F2A15C',
  group: '#86B6F7',
  item: '#4F8BE0',
  gl: '#9DB4E8',
  type: '#8C9BC4',
  wbs: '#C79A6E',
  month: '#E46A9B',
  ind: '#6FD3C1',
};
const ORB_ITEM = { material: 'Material', ga: 'Item', orders: 'Order', assets: 'Asset', none: 'Item' };
// how a file splits when you open it
const ORB_IN = { material: 'group', subs: 'sup', ga: 'gl', orders: 'item', assets: 'gl', none: 'gl' };
const ORB_NONE = '\u0001'; // the key of “this line has no value for the split”
const ORB_LEVELS = ['group', 'wbs', 'ind']; // splits with levels under levels
const ORB_DT = {
  SC: 'subcontractor invoice',
  WA: 'goods issue',
  KR: 'vendor invoice',
  KA: 'vendor document',
  RE: 'invoice receipt',
  WE: 'goods receipt',
  SA: 'GL posting',
  AF: 'depreciation',
  RV: 'client invoice',
  ZY: 'accrual reversal',
  UE: 'opening balance',
  ZB: 'opening balance',
  MD: 'opening balance',
  HT: 'opening balance',
};
const orbM = (v) =>
  Math.abs(v) >= 1e6
    ? (v / 1e6).toFixed(1) + 'M'
    : Math.abs(v) >= 1e3
      ? Math.round(v / 1e3).toLocaleString('en-US') + 'K'
      : String(Math.round(v));
const orbCut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const orbRank = (m) => [...m.values()].filter((e) => Math.abs(e.a) >= 0.5).sort((x, y) => Math.abs(y.a) - Math.abs(x.a));

// the group a material sits in: its division, then its level-3 group of the Resource List
function orbGroups(it) {
  const g = String(it.grp || ''),
    tail = g ? grpTail(g) : '',
    div = !tail || /no SAP division/.test(tail) ? famOf(g).replace(/^\w+ · /, '') || '(no group)' : tcase(tail.trim()),
    l3 = rlL3(it.vals[2]);
  // a material with no SAP group sits straight under its division – no empty level to click through
  return l3
    ? [
        [g, div],
        [l3, tcase((META.grpNames || {})[l3] || l3)],
      ]
    : [[g, div]];
}

// the cut month's part of some lines
const orbMo = (idx) => idx.reduce((s, i) => s + (R.per[i] === R.rep ? R.amt[i] : 0), 0);

// a WBS element as its levels: R-X.01-03-2 → 01 › 01-03 › 01-03-2 (the project element itself is not a level)
const ORB_W = new Map();
function orbWbs(code) {
  let c = ORB_W.get(code);
  if (c) return c;
  const dot = code.indexOf('.'),
    name = (w, short) => (META.wbsNames && META.wbsNames[w] ? short + ' · ' + META.wbsNames[w] : short);
  if (dot < 0) c = [[code, code ? name(code, code) : '(no WBS)']];
  else {
    const root = code.slice(0, dot),
      parts = code.slice(dot + 1).split(/([.-])/);
    let w = root + '.' + parts[0];
    c = [[w, name(w, parts[0])]];
    for (let j = 1; j + 1 < parts.length; j += 2) {
      w += parts[j] + parts[j + 1];
      c.push([w, name(w, w.slice(root.length + 1))]);
    }
  }
  ORB_W.set(code, c);
  return c;
}
// the indirect code of a line: what the item is coded with, else the list of the Indirect page (by charge type or GL)
function orbInd(i, c) {
  if (!IND_BK.includes(c.b.id)) return [['direct', 'Direct cost (not indirect)']];
  const known = (x) => x && (PS_NAMES[x] || psCfg().indirect.some((g) => g.c.includes(x)));
  let ce = c.it && known(c.it.ce) ? c.it.ce : '';
  if (!ce) {
    const k = indKey(i);
    ce = k === '30103100' && c.it ? eqCode(itemDesc(c.it) + ' ' + itemCode(c.it)) : indMap().get(k) || '';
  }
  if (!ce) return [['nocode', 'Indirect, no code yet']];
  const head = psCfg().indirect.find((g) => g.c.includes(ce));
  return [
    ['h:' + (head ? head.n : ''), head ? tcase(head.n) : 'Other indirect'],
    [ce, PS_NAMES[ce] ? ce + ' · ' + PS_NAMES[ce] : ce],
  ];
}
// the ways to split: each line → its levels, [[key, name], …]
const ORB_DIM = {
  file: { name: 'File', of: (i, c) => [[c.f.id, c.f.name]] },
  sup: {
    name: 'Supplier',
    of: (i, c) => {
      const s = (L.sup && S[L.sup[i]]) || c.poSup.get(S[L.po[i]]) || '';
      if (s) return [[s, s]];
      return c.f.id === 'subs' ? [['?', 'Supplier not named']] : [[ORB_NONE, 'No supplier in CJI3']];
    },
  },
  group: {
    name: 'Material group',
    of: (i, c) => (c.it && c.f.id === 'material' ? orbGroups(c.it) : [[ORB_NONE, 'No material (other files)']]),
  },
  // materials; inside G&A, Orders or Assets their own items
  item: {
    name: 'Material',
    of: (i, c, f) =>
      c.it && c.f.id === (f || 'material')
        ? [[c.b.id + ':' + L.it[i], itemDesc(c.it) || itemCode(c.it) || '(no name)']]
        : [[ORB_NONE, 'No ' + (ORB_ITEM[f] || 'Material').toLowerCase() + ' (other files)']],
  },
  gl: {
    name: 'GL',
    of: (i) => {
      const g = S[L.ce[i]] || '';
      return [[g, S[L.cen[i]] || g || '(no GL)']];
    },
  },
  type: {
    name: 'Document type',
    of: (i) => {
      const t = S[L.ty[i]] || '',
        none = !t || t === '(blank)';
      return [[t, none ? 'No document type' : t + (ORB_DT[t] ? ' · ' + ORB_DT[t] : '')]];
    },
  },
  wbs: { name: 'WBS', of: (i) => orbWbs(S[L.wbs[i]] || '') },
  month: { name: 'Month', of: (i) => [[R.per[i], PER[R.per[i]]]] },
  ind: { name: 'Indirect', of: orbInd },
};
// every counted line (or only the cut month's), with what its splits need
// everything: whatever the Orbit's own “This month” switch says
function orbLines(everything) {
  const fileOf = mcFileOf(),
    none = { id: 'none', name: 'No file yet' },
    poSup = new Map(),
    out = [];
  for (let i = 0; i < N; i++) if (L.sup && S[L.sup[i]] && S[L.po[i]]) poSup.set(S[L.po[i]], S[L.sup[i]]);
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i) || (!everything && ORB.month && R.per[i] !== R.rep)) continue;
    const b = BK[L.b[i]];
    out.push({ i, c: { b, it: b.items[L.it[i]], f: fileOf.get(b.id) || none, poSup } });
  }
  return out;
}
// one level of a split for one line
const orbAt = (x, dim, level, fid) =>
  ORB_DIM[dim].of(x.i, x.c, fid)[level] || [ORB_NONE + 'here', dim === 'wbs' ? '(on this element itself)' : '(no further level)'];
function orbGroup(lines, dim, level, fid) {
  const m = new Map();
  for (const x of lines) {
    const [k, name] = orbAt(x, dim, level, fid);
    let e = m.get(k);
    if (!e) m.set(k, (e = { k, name, a: 0, idx: [], files: new Map() }));
    e.a += R.amt[x.i];
    e.idx.push(x.i);
    e.files.set(x.c.f.id, (e.files.get(x.c.f.id) || 0) + Math.abs(R.amt[x.i]));
  }
  return m;
}
// the level a split is at, after what has been opened
const orbLevel = (dim) => ORB.path.reduce((m, p) => (p.d === dim ? Math.max(m, p.l + 1) : m), 0);
const orbIn = (lines, p) => lines.filter((x) => orbAt(x, p.d, p.l, p.f)[0] === p.k);
// what is left after the file picked and what was opened
function orbScope() {
  const all = orbLines();
  let lines = ORB.f ? all.filter((x) => x.c.f.id === ORB.f) : all;
  for (const p of ORB.path) lines = orbIn(lines, p);
  return { lines, fid: ORB.f || (ORB.path.find((p) => p.d === 'file') || {}).k || '' };
}
// the splits that say something here: every one not used up yet
const orbDims = (lines, fid) =>
  ['file', 'sup', 'group', 'item', 'gl', 'type', 'wbs', 'month', 'ind'].filter((d) => {
    const level = orbLevel(d);
    if ((d === 'file' && fid) || (d === 'item' && fid === 'subs') || (level && !ORB_LEVELS.includes(d))) return false;
    return lines.some((x) => {
      const v = ORB_DIM[d].of(x.i, x.c, fid)[level];
      return v && !String(v[0]).startsWith(ORB_NONE);
    });
  });
const orbDimName = (d, fid) =>
  d === 'item'
    ? ORB_ITEM[fid] || 'Material'
    : orbLevel(d) && d === 'group'
      ? 'Material sub-group'
      : orbLevel(d) && d === 'ind'
        ? 'Indirect code'
        : ORB_DIM[d].name;
// after going inside a value: the split that says most about it
function orbNext(d) {
  const { lines, fid } = orbScope(),
    dims = orbDims(lines, fid),
    want = {
      file: [ORB_IN[fid], 'gl'],
      month: [fid ? ORB_IN[fid] : 'file', 'gl'],
      sup: ['month', 'gl'],
      group: ['group', 'item', 'month'],
      item: ['month', 'wbs'],
      gl: ['month', 'sup'],
      type: ['gl', 'month'],
      wbs: ['wbs', 'gl', 'month'],
      ind: ['ind', 'gl', 'month'],
    }[d];
  const many = (x) => orbGroup(lines, x, orbLevel(x), fid).size > 1;
  return (
    want.find((x) => dims.includes(x) && many(x)) ||
    ['month', 'gl', 'sup', 'wbs'].find((x) => dims.includes(x) && many(x)) ||
    dims[0] ||
    'gl'
  );
}

// shades of a file's colour for what sits under it: the biggest keeps the colour, the next ones step lighter and turn a little
const orbHsl = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo,
    l = (hi + lo) / 2,
    h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
};
const orbHex = (h, s, l) => {
  const f = (n) => {
    const k = (n + h / 30) % 12,
      v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
};
function orbShade(hex, k, n) {
  const [h, s, l] = orbHsl(hex),
    turn = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4; // ±20° at most: a blue never drifts into violet
  return orbHex((h + turn + 360) % 360, s, Math.min(0.82, l - 0.06 + (n > 1 ? (0.24 * k) / (n - 1) : 0)));
}
// an element of ORB.lines: what a click opens
const orbOpen = (title, idx) => ORB.lines.push({ title, idx }) - 1;

// ---------------------------------------------------------------- what is on the screen
// the middle and its values
function orbModel() {
  const { lines, fid } = orbScope(),
    dims = orbDims(lines, fid);
  if (!dims.includes(ORB.by)) ORB.by = dims[0] || 'file';
  const by = ORB.by,
    m = orbGroup(lines, by, orbLevel(by), fid),
    list = by === 'month' ? [...m.values()].filter((e) => Math.abs(e.a) >= 0.5).sort((x, y) => x.k - y.k) : orbRank(m),
    idx = lines.map((x) => x.i),
    files = [...Engine.FILES, { id: 'none', name: 'No file yet' }],
    seen = {};
  // the overview lists all five files, also one with no cost, like the table
  if (by === 'file' && !ORB.f && !ORB.path.length)
    for (const f of Engine.FILES)
      if (!list.some((e) => e.k === f.id)) list.push({ k: f.id, name: f.name, a: 0, idx: [], files: new Map() });
  // the colour says which file a value sits in; spread over several, what kind of value it is
  list.forEach((e, k) => {
    const [id, v] = [...e.files].sort((x, y) => y[1] - x[1])[0] || ['', 0],
      one = fid || (v >= 0.8 * [...e.files.values()].reduce((s, x) => s + x, 0) ? id : '');
    if (by === 'file') e.col = ORB_COL[e.k];
    else if (String(e.k).startsWith(ORB_NONE)) e.col = '#7C879F';
    else if (by === 'month') e.col = ORB_CAT.month;
    else if (one && ORB_COL[one]) {
      seen[one] = (seen[one] || 0) + 1;
      e.col = orbShade(ORB_COL[one], fid ? Math.min(k, 9) : seen[one] - 1, Math.min(list.length, 8));
    } else e.col = ORB_CAT[by];
  });
  const crumbs = [
    ...(ORB.f ? [{ name: files.find((f) => f.id === ORB.f)?.name || ORB.f, k: -1 }] : []),
    ...ORB.path.map((p, k) => ({ name: p.n, dim: p.d, k })),
  ];
  return {
    by,
    fid,
    dims,
    list,
    idx,
    files,
    crumbs,
    title: crumbs.length ? crumbs.map((c) => c.name).join(' › ') : META.project,
    name: crumbs.length ? crumbs[crumbs.length - 1].name : META.project,
    total: idx.reduce((s, i) => s + R.amt[i], 0),
    c: new Map(lines.map((x) => [x.i, x.c])),
    top: !ORB.f && !ORB.path.length,
  };
}
// the values the search box leaves
const orbShown = (m) => {
  const q = ORB.q.trim().toLowerCase();
  return q ? m.list.filter((e) => e.name.toLowerCase().includes(q)) : m.list;
};
// the split drawn as small circles around each value
function orbThen(m) {
  if (ORB.then === 'none') return '';
  const d =
    ORB.then === 'auto'
      ? { file: 'gl', sup: 'month', group: 'item', item: 'month', gl: 'month', type: 'gl', wbs: 'gl', month: 'file', ind: 'gl' }[m.by]
      : ORB.then;
  return d !== m.by && m.dims.includes(d) ? d : '';
}
const orbRow = (attr, name, amt, col, cls, idx) =>
  `<button class="orbrow ${cls || ''}" ${attr} title="${esc(name)}">${col ? `<i style="background:${col}"></i>` : ''}<span dir="auto">${esc(name)}</span>${ORB.month || !idx ? '' : `<em>${esc(money(orbMo(idx)))}</em>`}<b>${esc(money(amt))}</b></button>`;
function orbListHtml(m) {
  const shown = orbShown(m),
    oneMonth = ORB.path.some((p) => p.d === 'month') || ORB.month || m.by === 'month';
  if (!shown.length)
    return `<p>${ORB.q ? 'Nothing with that name here.' : 'No cost here' + (ORB.month ? ' in ' + esc(R.repLab) : '') + '.'}</p>`;
  const rows = shown.slice(0, 300).map((e) => {
    const i = m.list.indexOf(e),
      on = ORB.cmp && ORB.sel.includes(e.k);
    let out = orbRow(
      ORB.cmp ? `data-orbc="${i}" aria-pressed="${on}"` : `data-orbg="${i}"`,
      e.name,
      e.a,
      e.col,
      (ORB.cmp ? '' : 'go') + (m.by === 'file' && m.top ? ' h' : '') + (on ? ' on' : ''),
      oneMonth ? null : e.idx
    );
    // the overview also says each file's biggest GLs
    if (m.by === 'file' && m.top && !ORB.cmp)
      out += orbRank(
        orbGroup(
          e.idx.map((i) => ({ i, c: m.c.get(i) })),
          'gl',
          0
        )
      )
        .slice(0, 3)
        .map((g, k) =>
          orbRow(
            `data-orbl="${orbOpen(e.name + ' › ' + g.name, g.idx)}"`,
            g.name,
            g.a,
            orbShade(e.col, k + 1, 4),
            'sub',
            oneMonth ? null : g.idx
          )
        )
        .join('');
    return out;
  });
  return (
    rows.join('') +
    (shown.length > 300 ? `<p>+ ${(shown.length - 300).toLocaleString('en-US')} smaller ones – type a name to find one</p>` : '')
  );
}
// cost by month of what is in the middle: press a month to go inside it
function orbBars(m) {
  if (ORB.month || ORB.path.some((p) => p.d === 'month')) return '';
  const t = new Map();
  for (const i of m.idx) t.set(R.per[i], (t.get(R.per[i]) || 0) + R.amt[i]);
  const ks = [...t.keys()].sort((a, b) => a - b).slice(-14),
    mx = Math.max(1, ...ks.map((k) => Math.abs(t.get(k))));
  if (ks.length < 2) return '';
  return `<div class="orbbars" role="group" aria-label="Cost by month">${ks
    .map(
      (k) =>
        `<button data-orbmo="${k}" title="${esc(PER[k])} · ${esc(money(t.get(k)))}" aria-label="${esc(PER[k])}, ${esc(money(t.get(k)))}"><i class="${t.get(k) < 0 ? 'neg' : ''}" style="height:${Math.max(3, Math.round((44 * Math.abs(t.get(k))) / mx))}px"></i><span>${esc(String(PER[k]).slice(0, 3))}</span></button>`
    )
    .join('')}</div>`;
}
// the values picked, month by month
function orbCompare(m) {
  if (!ORB.cmp) return '';
  const sel = ORB.sel.map((k) => m.list.find((e) => e.k === k)).filter(Boolean);
  if (!sel.length) return '<p class="orbhint">Press up to 4 circles or rows to compare them month by month.</p>';
  const by = sel.map((e) => {
      const t = new Map();
      for (const i of e.idx) t.set(R.per[i], (t.get(R.per[i]) || 0) + R.amt[i]);
      return t;
    }),
    ks = [...new Set(by.flatMap((t) => [...t.keys()]))].sort((a, b) => a - b);
  return `<div class="orbcmpbox"><table class="orbcmp"><tr><th>Month</th>${sel.map((e) => `<th title="${esc(e.name)}"><i style="background:${e.col}"></i><span dir="auto">${esc(orbCut(e.name, 16))}</span></th>`).join('')}</tr>${ks
    .map((k) => `<tr><td>${esc(PER[k])}</td>${by.map((t) => `<td>${esc(money(t.get(k) || 0))}</td>`).join('')}</tr>`)
    .join('')}<tr class="tot"><td>Total</td>${sel.map((e) => `<td>${esc(money(e.a))}</td>`).join('')}</tr></table></div>`;
}
function orbSide(m) {
  const stat = (v, l) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`,
    name = orbDimName(m.by, m.fid),
    word = /^(GL|WBS)$/.test(name) ? name : name.toLowerCase(),
    oneMonth = ORB.path.some((p) => p.d === 'month') || ORB.month || m.by === 'month',
    diff = Math.abs(R.diff) < 0.01 ? 'CJI3 difference 0 ✓' : 'CJI3 difference ' + fmt2(R.diff);
  return `<div class="orbstats">${stat(orbM(m.total), ORB.month ? R.repLab : 'to date')}${ORB.month ? '' : stat(orbM(orbMo(m.idx)), R.repLab)}${stat(m.idx.length.toLocaleString('en-US'), 'CJI3 lines')}${stat(m.list.length.toLocaleString('en-US'), 'values')}</div>
  ${m.top && !ORB.month ? `<p class="orbdiff">${esc(diff)}</p>` : ''}${orbBars(m)}${orbCompare(m)}
  <input type="search" class="orbq" placeholder="Find a ${esc(word)}…" aria-label="Find a ${esc(word)}" value="${esc(ORB.q)}">
  <h3>By ${esc(word)}${m.by === 'month' ? '' : ' · ranked by cost'}</h3>${oneMonth ? '' : `<div class="orbcols"><span></span><em>${esc(R.repLab)}</em><b>To date</b></div>`}
  <div class="orblist">${orbListHtml(m)}</div>`;
}

function orbSwitch() {
  const b = (v, l) => `<button data-orbv="${v}" class="${ORB.view === v ? 'on' : ''}" aria-pressed="${ORB.view === v}">${l}</button>`;
  return `<div class="orbsw" role="group" aria-label="View of the split">${b('table', 'Table')}${b('orbit', 'Orbit')}${b('insights', 'Insights')}</div>`;
}
const orbHead = (sub) => `<div class="cr-title orbhead"><h2>Split</h2>${orbSwitch()}${sub ? `<p>${sub}</p>` : ''}</div>`;
function orbHtml() {
  ORB.lines = [];
  const m = (ORB.cur = orbModel());
  const chip = (id, name, col) =>
      `<button data-orbf="${id}" class="orbchip ${ORB.f === id ? 'on' : ''}" aria-pressed="${ORB.f === id}"><i style="background:${col}"></i>${esc(name)}</button>`,
    opt = (attr, on, l) => `<button ${attr} class="${on ? 'on' : ''}" aria-pressed="${on}">${esc(l)}</button>`,
    tool = (t, label, icon, on) =>
      `<button data-orbt="${t}" class="${on ? 'on' : ''}" title="${label}" aria-label="${label}"${on === undefined ? '' : ` aria-pressed="${!!on}"`}>${icon}</button>`;
  const splits = `<div class="orbsplit"><span class="lbl">Split by</span><span class="orbby" role="group" aria-label="Split by">${m.dims
    .map((d) => opt(`data-orbby="${d}"`, ORB.by === d, orbDimName(d, m.fid)))
    .join('')}</span><span class="sp"></span>${opt('data-orbk="1"', ORB.cmp, '⇄ Compare').replace('class="', 'class="orbcmpbtn ')}</div>`;
  // where you are: a step back, or ✕ to drop one level and keep the others
  const path = `<nav class="orbpath" aria-label="Where you are"><button data-orbup="-2" ${m.crumbs.length ? '' : 'disabled'}>All</button>${m.crumbs
    .map(
      (c) =>
        `<em>›</em><span class="crumb"><button data-orbup="${c.k}" title="Back to here">${esc(c.name)}</button><button class="orbdrop" data-orbx="${c.k}" aria-label="Remove ${esc(c.name)}" title="Remove this level, keep the others">✕</button></span>`
    )
    .join(
      ''
    )}<button class="orbseelines" data-orbl="${orbOpen(m.title, m.idx)}">≡ See the ${m.idx.length.toLocaleString('en-US')} lines</button></nav>`;
  const thens = m.dims.filter((d) => d !== m.by),
    then = orbThen(m);
  queueMicrotask(orbMount);
  return `<div class="orb${ORB.full ? ' full' : ''}">
  <div class="orbtop">${chip('', 'All', '#fff')}${m.files
    .filter((f) => f.id !== 'none' || ORB.f === 'none')
    .map((f) => chip(f.id, f.name, ORB_COL[f.id]))
    .join(
      ''
    )}<span class="sp"></span><span class="orbby" role="group" aria-label="Period">${opt('data-orbm=""', !ORB.month, 'To date')}${opt('data-orbm="1"', ORB.month, 'This month · ' + R.repLab)}</span></div>
  ${splits}${path}
  <div class="orbmain">
    <div class="orbstage">
      <canvas class="orbsky" tabindex="0" role="img" aria-label="${esc(m.name)}, ${esc(money(m.total))}, split by ${esc(orbDimName(m.by, m.fid))}. Arrow keys turn it, plus and minus zoom, Enter opens the lines; every value is also in the list beside it."></canvas>
      <div class="orbtools" role="group" aria-label="Move the picture">${tool('move', 'Move instead of turning', '✥', ORB.move)}${tool('in', 'Zoom in', '+')}<small class="orbpct">${Math.round(ORB.z * 100)}%</small>${tool('out', 'Zoom out', '−')}${tool('reset', 'Put it back', '⌖')}${tool('spin', 'Turn by itself', '↻', ORB.spin)}${tool('full', ORB.full ? 'Leave full screen' : 'Full screen', ORB.full ? '🗗' : '⛶', ORB.full)}</div>
      <label class="orbthenbox">Small circles<select class="orbthen"><option value="auto" ${ORB.then === 'auto' ? 'selected' : ''}>Automatic${ORB.then === 'auto' && then ? ' · ' + esc(orbDimName(then, m.fid)) : ''}</option><option value="none" ${ORB.then === 'none' ? 'selected' : ''}>None</option>${thens.map((d) => `<option value="${d}" ${ORB.then === d ? 'selected' : ''}>${esc(orbDimName(d, m.fid))}</option>`).join('')}</select></label>
      <div class="orbpager"></div>
      <div class="orbtip" hidden></div>
    </div>
    <div class="orbside">${orbSide(m)}</div>
  </div>
  <p class="orbnote">Drag to turn it · Shift-drag or ✥ to move · wheel to zoom · click a circle to go inside it, the middle for its CJI3 lines. Bigger circle = more cost · dashed circle = a negative amount.</p>
</div>`;
}
// the side panel and the picture again, without losing the place
function orbRefresh(side) {
  const box = document.querySelector('#rul .orb');
  if (!box) return;
  ORB.lines = [];
  const m = ORB.cur;
  // the “See the lines” button keeps its own entry
  box.querySelector('.orbseelines').dataset.orbl = orbOpen(m.title, m.idx);
  if (side) box.querySelector('.orbside').innerHTML = orbSide(m);
  else box.querySelector('.orblist').innerHTML = orbListHtml(m);
  orbBuild();
}

// ---------------------------------------------------------------- the picture
// where everything sits, in three dimensions
function orbBuild() {
  const s = ORB.scene,
    m = ORB.cur;
  if (!s || !m) return;
  const shown = orbShown(m).filter((e) => e.idx.length),
    month = m.by === 'month',
    then = orbThen(m),
    per = ORB.all ? Math.max(1, shown.length) : month ? 36 : then ? 10 : 18,
    pages = Math.max(1, Math.ceil(shown.length / per));
  if (ORB.page >= pages) ORB.page = 0;
  // months: the latest on the first page
  const page =
      month && !ORB.all
        ? shown.slice(Math.max(0, shown.length - per * (ORB.page + 1)), shown.length - per * ORB.page)
        : shown.slice(ORB.page * per, (ORB.page + 1) * per),
    n = page.length,
    mx = Math.max(1, ...page.map((e) => Math.abs(e.a))),
    moons = then && !ORB.all,
    inner = !moons && !month && !ORB.all && n > 9 ? Math.floor(n * 0.34) : 0,
    nodes = [],
    links = [],
    small = ORB.all && n > 140 ? 0.4 : ORB.all && n > 40 ? 0.62 : 1;
  page.forEach((e, i) => {
    let ang, rad;
    let dep = Math.sin((i + 1) * 2.3) * 0.17;
    if (ORB.all && n > 24) {
      ang = i * 2.39996;
      rad = 0.3 + 0.75 * Math.sqrt(i / n);
    } else {
      const inside = i < inner,
        ring = inside ? inner : n - inner;
      ang = -Math.PI / 2 + (2 * Math.PI * (inside ? i : i - inner)) / ring + (inside ? Math.PI / ring : 0);
      rad = moons ? 0.64 : inside ? 0.55 : 0.93;
      if (month) dep *= 0.5;
    }
    const at = nodes.push({
      kind: 'item',
      e,
      x: Math.cos(ang) * rad,
      y: Math.sin(ang) * rad,
      z: dep,
      r: (7 + 19 * Math.sqrt(Math.abs(e.a) / mx)) * small,
      col: e.col,
      name: e.name,
      a: e.a,
      rank: Math.abs(e.a),
    });
    // push gives the length: the circle's number once the middle is in front
    links.push({ a: 0, b: at, col: e.col, w: Math.abs(e.a) / (Math.abs(m.total) || 1) });
    if (!moons) return;
    const level = orbLevel(then),
      kids = orbRank(
        orbGroup(
          e.idx.map((i) => ({ i, c: m.c.get(i) })),
          then,
          level,
          m.fid
        )
      )
        .filter((k) => !String(k.k).startsWith(ORB_NONE))
        .slice(0, n > 6 ? 3 : 4),
      top = Math.max(1, ...kids.map((k) => Math.abs(k.a))),
      spread = [[], [0], [-0.34, 0.34], [-0.55, 0, 0.55], [-0.72, -0.24, 0.24, 0.72]][kids.length];
    kids.forEach((k, j) => {
      const col = then === 'file' ? ORB_COL[k.k] : orbShade(ORB_CAT[then], j, 4),
        to = nodes.push({
          kind: 'moon',
          e: k,
          parent: e,
          dim: then,
          level,
          x: Math.cos(ang + spread[j]) * (rad + 0.34),
          y: Math.sin(ang + spread[j]) * (rad + 0.34),
          z: dep + Math.sin((j + i) * 2.1) * 0.1,
          r: 4 + 7 * Math.sqrt(Math.abs(k.a) / top),
          col,
          name: k.name,
          a: k.a,
          rank: Math.abs(k.a) / 1e6,
        });
      links.push({ a: at, b: to, col, w: 0 });
    });
  });
  // the middle
  const col = m.fid ? ORB_COL[m.fid] : '#FFD166';
  nodes.unshift({ kind: 'mid', x: 0, y: 0, z: 0, r: 56, col, name: m.name, a: m.total });
  // overview: a GL whose cost sits in two files joins them with a dashed line (the three biggest)
  if (m.by === 'file' && m.top && !ORB.all) {
    const at = new Map();
    for (const e of page)
      for (const g of orbRank(
        orbGroup(
          e.idx.map((i) => ({ i, c: m.c.get(i) })),
          'gl',
          0
        )
      ))
        if (g.k) (at.get(g.k) || at.set(g.k, []).get(g.k)).push({ e, name: g.name, a: Math.abs(g.a) });
    const done = new Set();
    [...at.values()]
      .filter((v) => v.length > 1)
      .map((v) => v.sort((x, y) => y.a - x.a))
      .sort((x, y) => y[1].a - x[1].a)
      .forEach((v) => {
        const a = nodes.findIndex((o) => o.e === v[0].e),
          b = nodes.findIndex((o) => o.e === v[1].e),
          pair = [a, b].sort().join();
        if (done.has(pair) || done.size >= 3) return;
        done.add(pair);
        links.push({ a, b, col: '#FFFFFF', dash: true, label: 'same GL: ' + orbCut(v[0].name, 20) });
      });
  }
  s.nodes = nodes;
  s.links = links;
  s.many = ORB.all;
  s.hover = null;
  s.tip.hidden = true;
  const btn = (p, label, txt, off) =>
    `<button data-orbp="${p}" aria-label="${label}" title="${label}"${off ? ' disabled' : ''}>${txt}</button>`;
  s.stage.querySelector('.orbpager').innerHTML =
    shown.length > (then ? 10 : 18) || ORB.all
      ? `<button data-orbp="all" aria-pressed="${ORB.all}" class="${ORB.all ? 'on' : ''}">${ORB.all ? 'Pages' : 'Show all'}</button>${
          ORB.all
            ? ''
            : btn('prev', 'Previous page', '‹', !ORB.page) +
              `<span>${ORB.page + 1} / ${pages}</span>` +
              btn('next', 'Next page', '›', ORB.page >= pages - 1)
        }<span>${n.toLocaleString('en-US')} of ${shown.length.toLocaleString('en-US')}</span>`
      : '';
  orbDirty();
}
function orbDirty() {
  const s = ORB.scene;
  if (s && !s.raf) s.raf = requestAnimationFrame(orbTick);
}
function orbTick(now) {
  const s = ORB.scene;
  if (!s) return;
  s.raf = 0;
  if (!s.cv.isConnected) return;
  if (ORB.spin && !s.drag) ORB.ry += 0.0022;
  if (!s.start) s.start = now;
  s.intro = s.still ? 1 : Math.min(1, (now - s.start) / 750);
  orbDraw();
  if (ORB.spin || s.intro < 1) orbDirty();
}
function orbDraw() {
  const s = ORB.scene,
    { g, W, H } = s;
  if (!W || !s.nodes) return;
  g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const m = Math.min(W, H),
    ease = 1 - Math.pow(1 - s.intro, 3),
    rx = ORB.rx,
    ry = ORB.ry - (1 - ease) * 0.7,
    cx = W / 2 + ORB.dx,
    cy = H / 2 - 10 + ORB.dy,
    zoom = ORB.z,
    size = Math.min(1.9, Math.max(0.6, Math.sqrt(zoom))),
    // a world point on the screen, nearer ones bigger
    see = (x, y, z) => {
      const a = x * W * 0.4,
        b = y * H * 0.375,
        d = z * m,
        u = a * Math.cos(ry) + d * Math.sin(ry),
        v = d * Math.cos(ry) - a * Math.sin(ry),
        l = b * Math.cos(rx) - v * Math.sin(rx),
        h = v * Math.cos(rx) + b * Math.sin(rx),
        k = 1 / (1 - Math.min(h, m * 1.1) / (m * 1.9));
      return { x: cx + u * k * zoom, y: cy + l * k * zoom, k };
    };
  const dot = (x, y, r, fill) => {
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fillStyle = fill;
    g.fill();
  };
  // stars, that drift a little as you turn
  for (let i = 0; i < 160; i++) {
    const x = (((i * 397.3 + ry * (i % 3) * 40) % W) + W) % W,
      y = (((i * 211.7 + rx * (i % 3) * 40) % H) + H) % H;
    dot(x, y, i % 11 ? 0.8 : 1.5, `rgba(170,200,255,${0.12 + (i % 5) * 0.07})`);
  }
  // the orbits
  for (const [rad, dash] of [
    [0.55, [2, 7]],
    [0.93, []],
    [1.25, [2, 9]],
  ]) {
    g.beginPath();
    for (let t = 0; t <= 72; t++) {
      const a = (t / 72) * 2 * Math.PI,
        p = see(Math.cos(a) * rad * ease, Math.sin(a) * rad * ease, 0);
      t ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y);
    }
    g.strokeStyle = 'rgba(144,186,255,.11)';
    g.setLineDash(dash);
    g.lineWidth = 1;
    g.stroke();
  }
  g.setLineDash([]);
  const pts = s.nodes.map((n, i) => ({ n, i, ...see(n.x * ease, n.y * ease, n.z * ease) }));
  for (const p of pts) p.r = (p.i ? p.n.r : Math.min(58, m * 0.125)) * p.k * size;
  const hot = s.hover,
    near = (i) => hot === null || hot === 0 || i === hot || s.links.some((l) => (l.a === hot && l.b === i) || (l.b === hot && l.a === i));
  // the links: curved, thicker for more cost
  s.links.forEach((l, j) => {
    const a = pts[l.a],
      b = pts[l.b],
      lit = hot !== null && (l.a === hot || l.b === hot) && hot !== 0,
      qx = (a.x + b.x) / 2 + (a.y - b.y) * 0.1,
      qy = (a.y + b.y) / 2 + (b.x - a.x) * 0.1;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(qx, qy, b.x, b.y);
    g.globalAlpha = lit ? 0.95 : hot !== null && hot !== 0 ? 0.08 : s.many && s.nodes.length > 140 ? 0.12 : 0.42;
    g.strokeStyle = l.col;
    g.lineWidth = (l.dash ? 1.4 : 1 + 7 * Math.min(1, l.w)) + (lit ? 1.4 : 0);
    g.setLineDash(l.dash ? [6, 6] : []);
    g.stroke();
    g.setLineDash([]);
    if (!l.dash && (lit || s.nodes.length < 60)) {
      const t = 0.3 + (j % 5) * 0.1,
        q = 1 - t;
      dot(q * q * a.x + 2 * t * q * qx + t * t * b.x, q * q * a.y + 2 * t * q * qy + t * t * b.y, lit ? 2.6 : 1.6, '#fff');
    }
    l.at = { x: 0.25 * a.x + 0.5 * qx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * qy + 0.25 * b.y };
  });
  // the circles, the far ones first
  const order = [...pts].sort((a, b) => a.k - b.k);
  for (const p of order) {
    const { x, y, r, n } = p,
      neg = n.a < 0 && p.i;
    g.globalAlpha = near(p.i) ? Math.min(1, 0.55 + 0.45 * p.k) : 0.22;
    if (s.many && s.nodes.length > 140 && p.i && p.i !== hot) {
      dot(x, y, r, n.col);
      continue;
    }
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * (p.i ? 2.3 : 3));
    glow.addColorStop(0, n.col + (p.i ? '55' : '44'));
    glow.addColorStop(1, n.col + '00');
    dot(x, y, r * (p.i ? 2.3 : 3), glow);
    if (!p.i)
      for (const f of [1.16, 1.34, 1.54]) {
        g.beginPath();
        g.arc(x, y, r * f, 0, 2 * Math.PI);
        g.strokeStyle = n.col + '45';
        g.lineWidth = 1;
        g.stroke();
      }
    const fill = g.createRadialGradient(x - r * 0.34, y - r * 0.42, 0, x, y, r);
    if (p.i && !neg) {
      fill.addColorStop(0, '#ffffff');
      fill.addColorStop(0.38, n.col);
      fill.addColorStop(1, n.col + '88');
    } else {
      fill.addColorStop(0, neg ? '#0B1326' : '#2b3a63');
      fill.addColorStop(1, '#101a33');
    }
    dot(x, y, r, fill);
    g.beginPath();
    g.arc(x, y, r + (p.i ? 2.5 : 0), 0, 2 * Math.PI);
    g.strokeStyle = p.i ? n.col + 'aa' : n.col;
    g.lineWidth = p.i ? 1 : 2;
    g.setLineDash(neg ? [4, 3] : []);
    g.stroke();
    g.setLineDash([]);
    const pick = p.i && n.kind === 'item' && ORB.cmp ? ORB.sel.indexOf(n.e.k) : -1;
    if (pick >= 0 || p.i === hot) {
      g.beginPath();
      g.arc(x, y, r + 7, 0, 2 * Math.PI);
      g.strokeStyle = pick >= 0 ? '#FFD94A' : '#fff';
      g.lineWidth = 3;
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  // the middle's words
  const mid = pts[0],
    font = s.font,
    write = (text, x, y, size, weight, fill, max) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = fill;
      g.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, x, y, max);
    };
  const z = Math.min(1.5, mid.r / 58);
  write(orbCut(mid.n.name, 18), mid.x, mid.y - 24 * z, 13 * z, 700, '#fff', mid.r * 1.8);
  write(orbM(mid.n.a), mid.x, mid.y + 1 * z, 23 * z, 800, '#fff', mid.r * 1.85);
  write(
    ORB.month ? R.repLab + ' only' : R.repLab + ': ' + orbM(orbMo(ORB.cur.idx)),
    mid.x,
    mid.y + 25 * z,
    11 * z,
    600,
    '#b9c8ea',
    mid.r * 1.8
  );
  // names: the middle's and the pointed one first, then by cost; one that would sit on another is left out
  const placed = [{ x: mid.x - mid.r, y: mid.y - mid.r, w: 2 * mid.r, h: 2 * mid.r }];
  const want = pts
    .slice(1)
    .sort((a, b) => (b.i === hot) - (a.i === hot) || (a.n.kind === 'moon') - (b.n.kind === 'moon') || b.n.rank - a.n.rank);
  let named = s.many ? Math.round(24 * ORB.z * ORB.z) : Infinity;
  for (const p of want) p.box = null;
  for (const p of want) {
    if (!near(p.i) || (named <= 0 && p.i !== hot)) continue;
    const moon = p.n.kind === 'moon',
      name = orbCut(p.n.name, p.i === hot ? 40 : moon ? 16 : 22),
      sub = orbM(p.n.a);
    g.font = `700 ${moon ? 10.5 : 12}px ${font}`;
    const w = Math.max(g.measureText(name).width, moon ? 0 : 44) + 14,
      h = moon ? 18 : 34,
      clear = (b) => !placed.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y),
      // under the circle; a main circle with no room there may be named above or beside it
      spots = [
        [p.x - w / 2, p.y + p.r + 5],
        ...(moon
          ? []
          : [
              [p.x - w / 2, p.y - p.r - h - 5],
              [p.x + p.r + 6, p.y - h / 2],
              [p.x - p.r - w - 6, p.y - h / 2],
            ]),
      ].map(([x, y]) => ({ x, y, w, h })),
      box = spots.find(clear) || (p.i === hot ? spots[0] : null);
    if (!box) continue;
    placed.push(box);
    named--;
    p.box = box;
    g.beginPath();
    g.roundRect(box.x, box.y, box.w, box.h, 7);
    g.fillStyle = 'rgba(9,17,36,.82)';
    g.fill();
    g.strokeStyle = p.n.col + '66';
    g.lineWidth = 1;
    g.stroke();
    write(name, box.x + w / 2, box.y + (moon ? 9.5 : 11), moon ? 10.5 : 12, 700, '#f2f6ff', 300);
    if (!moon) write(sub, box.x + w / 2, box.y + 25, 11, 500, '#a9bbe0', 300);
  }
  for (const l of s.links) {
    if (!l.label || (hot !== null && hot !== 0)) continue;
    g.font = `600 11px ${font}`;
    const w = Math.min(260, g.measureText(l.label).width),
      box = { x: l.at.x - w / 2, y: l.at.y - 17, w, h: 16 };
    if (placed.some((o) => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y)) continue;
    placed.push(box);
    write(l.label, l.at.x, l.at.y - 9, 11, 600, '#dbe4ff', 260);
  }
  s.pts = order.reverse();
}
// what is under the pointer
function orbHit(x, y) {
  const s = ORB.scene;
  const p = (s.pts || []).find(
    (p) =>
      Math.hypot(x - p.x, y - p.y) <= p.r + 4 || (p.box && x >= p.box.x && x <= p.box.x + p.box.w && y >= p.box.y && y <= p.box.y + p.box.h)
  );
  return p || null;
}
function orbTip(p, x, y) {
  const s = ORB.scene,
    tip = s.tip;
  if (!p || !p.i) {
    tip.hidden = true;
    return;
  }
  const e = p.n.e,
    t = new Map();
  for (const i of e.idx) t.set(R.per[i], (t.get(R.per[i]) || 0) + R.amt[i]);
  const months = [...t.keys()].sort((a, b) => a - b).slice(-6);
  tip.innerHTML = `<b dir="auto">${esc(p.n.name)}</b>${p.n.parent ? `<small dir="auto">in ${esc(p.n.parent.name)}</small>` : ''}<strong>${esc(money(e.a))}</strong><small>${e.idx.length.toLocaleString('en-US')} CJI3 lines</small>${
    ORB.month || months.length < 1
      ? ''
      : `<table>${months.map((k) => `<tr><td>${esc(PER[k])}</td><td>${esc(money(t.get(k)))}</td></tr>`).join('')}</table>`
  }<em>${ORB.cmp ? 'Click to compare' : 'Click to go inside'}</em>`;
  tip.hidden = false;
  tip.style.left = Math.min(x + 16, s.W - tip.offsetWidth - 8) + 'px';
  tip.style.top = Math.max(8, Math.min(y + 14, s.H - tip.offsetHeight - 8)) + 'px';
}
function orbZoom(f, x, y) {
  const s = ORB.scene;
  if (!s) return;
  const next = Math.max(0.3, Math.min(8, ORB.z * f)),
    k = next / ORB.z;
  if (x !== undefined) {
    ORB.dx = (x - s.W / 2) * (1 - k) + ORB.dx * k;
    ORB.dy = (y - s.H / 2) * (1 - k) + ORB.dy * k;
  }
  ORB.z = next;
  s.stage.querySelector('.orbpct').textContent = Math.round(next * 100) + '%';
  orbDirty();
}
function orbHome() {
  Object.assign(ORB, { rx: 0.18, ry: -0.2, z: 1, dx: 0, dy: 0 });
  const pct = ORB.scene && ORB.scene.stage.querySelector('.orbpct');
  if (pct) pct.textContent = '100%';
}
// put the picture on its canvas and listen to it
function orbMount() {
  const cv = document.querySelector('#rul canvas.orbsky');
  if (!cv || cv.orbOn) return;
  cv.orbOn = true;
  if (ORB.scene) {
    cancelAnimationFrame(ORB.scene.raf);
    ORB.scene.ro.disconnect();
  }
  const stage = cv.parentElement,
    s = (ORB.scene = {
      cv,
      stage,
      g: cv.getContext('2d'),
      tip: stage.querySelector('.orbtip'),
      font: getComputedStyle(cv).fontFamily || 'sans-serif',
      still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      raf: 0,
      intro: 0,
    });
  const fit = () => {
    s.dpr = window.devicePixelRatio || 1;
    s.W = cv.clientWidth;
    s.H = cv.clientHeight;
    cv.width = Math.round(s.W * s.dpr);
    cv.height = Math.round(s.H * s.dpr);
    orbDirty();
  };
  s.ro = new ResizeObserver(fit);
  s.ro.observe(cv);
  fit();
  orbBuild();
  // where things are, for the automatic checks
  cv.orbPoints = () => (s.pts || []).map((p) => ({ kind: p.n.kind, name: p.n.name, amt: p.n.a, x: p.x, y: p.y, r: p.r }));
  const at = (e) => {
    const b = cv.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  cv.addEventListener('pointerdown', (e) => {
    const [x, y] = at(e);
    s.drag = { x, y, rx: ORB.rx, ry: ORB.ry, dx: ORB.dx, dy: ORB.dy, moved: false, pan: ORB.move || e.button !== 0 || e.shiftKey };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    const [x, y] = at(e),
      d = s.drag;
    if (d) {
      const mx = x - d.x,
        my = y - d.y;
      if (Math.hypot(mx, my) > 4) d.moved = true;
      if (!d.moved) return;
      if (d.pan) {
        ORB.dx = d.dx + mx;
        ORB.dy = d.dy + my;
      } else {
        ORB.ry = d.ry + mx * 0.006;
        ORB.rx = Math.max(-1.3, Math.min(1.3, d.rx + my * 0.006));
      }
      s.tip.hidden = true;
      orbDirty();
      return;
    }
    const p = orbHit(x, y);
    cv.style.cursor = p ? 'pointer' : 'grab';
    const hover = p ? p.i : null;
    if (hover !== s.hover) {
      s.hover = hover;
      orbDirty();
    }
    orbTip(p, x, y);
  });
  cv.addEventListener('pointerleave', () => {
    s.hover = null;
    s.tip.hidden = true;
    orbDirty();
  });
  cv.addEventListener('pointerup', (e) => {
    const d = s.drag;
    s.drag = null;
    if (!d || d.moved || e.button !== 0) return;
    const p = orbHit(...at(e));
    if (!p) return;
    if (p.n.kind === 'mid') mrShow(ORB.cur.title + (ORB.month ? ' · ' + R.repLab : ''), ORB.cur.idx.slice());
    else if (p.n.kind === 'item') {
      if (ORB.cmp) orbPick(p.n.e);
      else orbGo(ORB.cur.by, p.n.e);
    } else {
      // a small circle: inside its planet, then inside it
      const { dim, level } = p.n,
        child = p.n.e;
      orbPush(ORB.cur.by, orbLevel(ORB.cur.by), p.n.parent);
      orbGo(dim, child, level);
    }
  });
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      orbZoom(Math.exp(-Math.sign(e.deltaY) * Math.min(0.19, Math.abs(e.deltaY) * 0.002)), ...at(e));
    },
    { passive: false }
  );
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('dblclick', (e) => {
    if (orbHit(...at(e))) return;
    orbHome();
    orbDirty();
  });
  cv.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [0, -0.15], ArrowRight: [0, 0.15], ArrowUp: [-0.15, 0], ArrowDown: [0.15, 0] }[e.key];
    if (turn) {
      ORB.rx += turn[0];
      ORB.ry += turn[1];
      orbDirty();
    } else if (e.key === '+' || e.key === '=') orbZoom(1.15);
    else if (e.key === '-') orbZoom(0.87);
    else if (e.key === '0') {
      orbHome();
      orbDirty();
    } else if (e.key === 'Enter') mrShow(ORB.cur.title + (ORB.month ? ' · ' + R.repLab : ''), ORB.cur.idx.slice());
    else return;
    e.preventDefault();
  });
}

// ---------------------------------------------------------------- moving through the levels
// a new place: the first page, nothing searched or picked
const orbFresh = () => {
  Object.assign(ORB, { page: 0, all: false, q: '', sel: [] });
  orbHome();
};
function orbPush(dim, level, e) {
  ORB.path.push({ d: dim, l: level, k: e.k, n: e.name, f: ORB.cur.fid });
}
function orbGo(dim, e, level) {
  orbPush(dim, level === undefined ? orbLevel(dim) : level, e);
  orbFresh();
  ORB.by = orbNext(dim);
  ORB.then = 'auto';
  renderRules();
}
function orbPick(e) {
  const at = ORB.sel.indexOf(e.k);
  if (at >= 0) ORB.sel.splice(at, 1);
  else ORB.sel = [...ORB.sel.slice(-3), e.k];
  orbRefresh(true);
}
function orbFull(on) {
  ORB.full = on;
  document.body.classList.toggle('orbfull', on);
  const doc = document.documentElement;
  if (on && doc.requestFullscreen) doc.requestFullscreen().catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderRules();
}
$('rul').addEventListener('click', (e) => {
  const t = e.target.closest(
    '[data-ins],[data-orbv],[data-orbf],[data-orbby],[data-orbl],[data-orbg],[data-orbc],[data-orbup],[data-orbx],[data-orbm],[data-orbmo],[data-orbk],[data-orbp],[data-orbt]'
  );
  if (!t) return;
  const d = t.dataset;
  if (d.ins !== undefined) {
    const x = INS.sets[+d.ins];
    if (x) mrShow(x.title, x.idx.slice());
    return;
  }
  if (d.orbl !== undefined) {
    const x = ORB.lines[+d.orbl];
    if (x) mrShow(x.title + (ORB.month ? ' · ' + R.repLab : ''), x.idx.slice());
    return;
  }
  if (d.orbt) {
    if (d.orbt === 'in') orbZoom(1.2);
    else if (d.orbt === 'out') orbZoom(0.83);
    else if (d.orbt === 'full') orbFull(!ORB.full);
    else {
      if (d.orbt === 'reset') orbHome();
      else ORB[d.orbt] = !ORB[d.orbt];
      if (d.orbt !== 'reset') {
        t.classList.toggle('on', ORB[d.orbt]);
        t.setAttribute('aria-pressed', ORB[d.orbt]);
      }
      orbDirty();
    }
    return;
  }
  if (d.orbp) {
    if (d.orbp === 'all') ORB.all = !ORB.all;
    else ORB.page += d.orbp === 'next' ? 1 : -1;
    if (d.orbp === 'all') ORB.page = 0;
    orbBuild();
    return;
  }
  if (d.orbg !== undefined) return orbGo(ORB.cur.by, ORB.cur.list[+d.orbg]);
  if (d.orbc !== undefined) return orbPick(ORB.cur.list[+d.orbc]);
  if (d.orbmo !== undefined) return orbGo('month', { k: +d.orbmo, name: PER[+d.orbmo] }, 0);
  if (d.orbv) {
    ORB.view = d.orbv;
    if (ORB.view !== 'orbit' && ORB.full) return orbFull(false);
  } else if (d.orbk) {
    ORB.cmp = !ORB.cmp;
    ORB.sel = [];
  } else if (d.orbm !== undefined) {
    ORB.month = !!d.orbm;
    orbFresh();
  } else if (d.orbf !== undefined) {
    ORB.f = d.orbf;
    ORB.path = [];
    ORB.by = d.orbf ? ORB_IN[d.orbf] : 'file';
    ORB.then = 'auto';
    orbFresh();
  } else if (d.orbby) {
    ORB.by = d.orbby;
    ORB.then = 'auto';
    orbFresh();
  } else if (d.orbx !== undefined) {
    if (+d.orbx < 0) ORB.f = '';
    else ORB.path.splice(+d.orbx, 1);
    orbFresh();
  } else if (d.orbup !== undefined) {
    // back to a step: split there as it was split before
    const k = +d.orbup,
      next = ORB.path[k + 1];
    if (k === -2) {
      ORB.f = '';
      ORB.path = [];
      ORB.by = 'file';
    } else if (next) {
      ORB.path.length = k + 1;
      ORB.by = next.d;
    }
    ORB.then = 'auto';
    orbFresh();
  }
  renderRules();
});
$('rul').addEventListener('input', (e) => {
  if (!e.target.matches('.orbq')) return;
  ORB.q = e.target.value;
  ORB.page = 0;
  orbRefresh(false);
});
$('rul').addEventListener('change', (e) => {
  if (!e.target.matches('.orbthen')) return;
  ORB.then = e.target.value;
  ORB.page = 0;
  orbBuild();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ORB.full && !$('drawer').classList.contains('open')) orbFull(false);
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && ORB.full) orbFull(false);
});
