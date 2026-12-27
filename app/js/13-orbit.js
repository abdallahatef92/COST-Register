// =====================================================================================  Cost Register, Split › Orbit view
// The same figures as the Split table, drawn as orbits (owner, 27 Dec 2026): the project in the middle, the files around it,
// their biggest GLs around each. It works like a pivot: split the cost by file, GL, document type, WBS, month, indirect
// code, supplier or material; click a circle to go inside it, split that again; the middle opens the CJI3 lines.
// Offline SVG, no library.
const ORB = { view: 'table', f: '', by: 'all', root: '', picked: false, path: [], keys: [], lines: [], defs: new Map(), month: false };
const ORB_COL = { material: '#4F8BE0', subs: '#D9650F', ga: '#2FA897', orders: '#E6C229', assets: '#93A3BC', none: '#E07A78' };
const ORB_ITEM = { material: 'Material', ga: 'Item', orders: 'Order', assets: 'Asset', none: 'Item' };
// how a file splits when you open it
const ORB_IN = { material: 'group', subs: 'sup', ga: 'gl', orders: 'item', assets: 'gl', none: 'gl' };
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
// where each file sits around the project (degrees, 0 = to the right)
const ORB_AT = { assets: -90, subs: -18, ga: 52, orders: 128, material: 198, none: 90 };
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
  sup: {
    name: 'Supplier',
    of: (i, c) => {
      const s = c.f.id === 'subs' ? (L.sup && S[L.sup[i]]) || c.poSup.get(S[L.po[i]]) || '' : '';
      return [[s, s || 'Supplier not named']];
    },
  },
  group: { name: 'Material group', of: (i, c) => (c.it && c.f.id === 'material' ? orbGroups(c.it) : []) },
  item: { name: 'Item', of: (i, c) => [[c.b.id + ':' + L.it[i], (c.it && (itemDesc(c.it) || itemCode(c.it))) || '(no name)']] },
};
// every counted line (or only the cut month's), with what its splits need
function orbLines() {
  const fileOf = mcFileOf(),
    none = { id: 'none', name: 'No file yet' },
    poSup = new Map(),
    out = [];
  for (let i = 0; i < N; i++) if (L.sup && S[L.sup[i]] && S[L.po[i]]) poSup.set(S[L.po[i]], S[L.sup[i]]);
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i) || (ORB.month && R.per[i] !== R.rep)) continue;
    const b = BK[L.b[i]];
    out.push({ i, c: { b, it: b.items[L.it[i]], f: fileOf.get(b.id) || none, poSup } });
  }
  return out;
}
// lines grouped by one level of a split
function orbGroup(lines, dim, level, none) {
  const m = new Map();
  for (const { i, c } of lines) {
    const [k, name] = ORB_DIM[dim].of(i, c)[level] || ['', none || '(no further level)'];
    let e = m.get(k);
    if (!e) m.set(k, (e = { k, name, a: 0, idx: [], files: new Map() }));
    e.a += R.amt[i];
    e.idx.push(i);
    e.files.set(c.f.id, (e.files.get(c.f.id) || 0) + Math.abs(R.amt[i]));
  }
  return m;
}
// the five files with their GLs – the overview
function orbFiles(lines) {
  return [...Engine.FILES, { id: 'none', name: 'No file yet' }]
    .map((f) => {
      const mine = lines.filter((x) => x.c.f.id === f.id);
      return {
        id: f.id,
        name: f.name,
        a: mine.reduce((s, x) => s + R.amt[x.i], 0),
        idx: mine.map((x) => x.i),
        gl: orbGroup(mine, 'gl', 0),
      };
    })
    .filter((f) => f.id !== 'none' || f.idx.length);
}
// the level a split is at, after what has been opened
const orbLevel = (dim) => ORB.path.filter((p) => p.d === dim).length;
const orbIn = (lines, p) => lines.filter(({ i, c }) => (ORB_DIM[p.d].of(i, c)[p.l] || [''])[0] === p.k);
// after opening a value: its next level if it has one, else the split that says most about it
function orbNext(lines, d, file) {
  const has = (dim, level) => lines.some(({ i, c }) => ORB_DIM[dim].of(i, c)[level]),
    many = (dim) => orbGroup(lines, dim, orbLevel(dim)).size > 1;
  if ((d === 'wbs' || d === 'ind' || d === 'group') && has(d, orbLevel(d))) return d;
  const first =
    d === 'file'
      ? ORB_IN[file]
      : { gl: 'month', type: 'gl', wbs: 'gl', ind: 'gl', month: file ? ORB_IN[file] : 'file', sup: 'month', group: 'item' }[d] || 'gl';
  if (first === 'group' && !has('group', orbLevel('group'))) return 'item';
  return many(first) || first === 'item'
    ? first
    : ['month', 'gl', 'file'].find((x) => x !== d && !(x === 'file' && file) && many(x)) || first;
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
// the small ones and “N others”: a quiet tone of the same colour, not grey
const orbMute = (hex) => {
  const [h, s] = orbHsl(hex);
  return orbHex(h, s * 0.45, 0.44);
};
// the fill of a circle: lit from the top left (one gradient per colour, in ORB.defs)
function orbFill(col) {
  const id = 'orbc' + col.slice(1);
  if (!ORB.defs.has(id)) {
    const [h, s, l] = orbHsl(col);
    ORB.defs.set(
      id,
      `<radialGradient id="${id}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${orbHex(h, s, Math.min(0.92, l + 0.22))}"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${orbHex(h, s, Math.max(0.18, l - 0.14))}"/></radialGradient>`
    );
  }
  return `url(#${id})`;
}
const orbDefs = () => `<defs>${[...ORB.defs.values()].join('')}</defs>`;

// an element of ORB.lines: what a click opens
const orbOpen = (title, idx) => ORB.lines.push({ title, idx }) - 1;
const orbText = (x, y, s, cls) => `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" class="${cls || ''}">${esc(s)}</text>`;
// a circle you can click, with its name and amount under it
function orbDot(x, y, r, col, name, amt, attr, len) {
  const neg = amt < 0;
  return `<g class="orbn" ${attr} tabindex="0" role="button" aria-label="${esc(name)}, ${esc(money(amt))}"><title>${esc(name)} · ${esc(money(amt))}</title><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(r + 6).toFixed(0)}" fill="${col}" fill-opacity=".16"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(0)}" fill="${neg ? '#0B1326' : orbFill(col)}" stroke="${col}" stroke-width="${neg ? 2 : 1}"${neg ? ' stroke-dasharray="4 3"' : ''}/>${orbText(x, y + r + 15, orbCut(name, len || 20), 'nm')}${orbText(x, y + r + 29, orbM(amt), 'am')}</g>`;
}
// a file as a planet: name and total inside when it is big enough, above it when not
function orbPlanet(x, y, r, col, name, amt, attr) {
  const inside = r > 34;
  return `<g class="orbn" ${attr} tabindex="0" role="button" aria-label="${esc(name)}, ${esc(money(amt))}"><title>${esc(name)} · ${esc(money(amt))}</title><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(r + 11).toFixed(0)}" fill="${col}" fill-opacity=".14"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(0)}" fill="${orbFill(col)}"/>${orbText(x, inside ? y - 2 : y - r - 24, name, 'pl')}${orbText(x, inside ? y + 16 : y - r - 8, orbM(amt), 'pv')}</g>`;
}
function orbCentre(x, y, col, top, total, bottom, extra) {
  return `<circle cx="${x}" cy="${y}" r="74" fill="#16213F" stroke="${col}" stroke-width="2"/>${orbText(x, y - 20, top, 'c1')}${orbText(x, y + 9, orbM(total), 'c2')}${orbText(x, y + 33, bottom, 'c3')}${extra ? orbText(x, y + 51, extra, 'c4') : ''}`;
}
const orbAt = (cx, cy, rx, ry, deg) => [cx + rx * Math.cos((deg * Math.PI) / 180), cy + ry * Math.sin((deg * Math.PI) / 180)];

const ORB_CX = 500,
  ORB_CY = 385;
// all files around the project
function orbAll(F, total) {
  const max = Math.max(1, ...F.map((f) => Math.abs(f.a))),
    pos = new Map(
      F.map((f) => {
        const [x, y] = orbAt(ORB_CX, ORB_CY, 270, 230, ORB_AT[f.id]);
        return [f.id, { x, y, r: 12 + 46 * Math.sqrt(Math.abs(f.a) / max) }];
      })
    );
  let s = [1, 0.62].map((k) => `<ellipse cx="${ORB_CX}" cy="${ORB_CY}" rx="${270 * k}" ry="${230 * k}" class="orbit"/>`).join('');
  for (const f of F) {
    const p = pos.get(f.id);
    s += `<line x1="${ORB_CX}" y1="${ORB_CY}" x2="${p.x.toFixed(0)}" y2="${p.y.toFixed(0)}" stroke="${ORB_COL[f.id]}" stroke-opacity=".45" stroke-width="${(1 + 9 * (Math.abs(f.a) / (Math.abs(total) || 1))).toFixed(1)}"/>`;
  }
  // a GL whose cost sits in two files: a dashed line between them (the three biggest)
  const per = new Map();
  for (const f of F)
    for (const e of orbRank(f.gl)) if (e.k) (per.get(e.k) || per.set(e.k, []).get(e.k)).push({ f: f.id, name: e.name, a: Math.abs(e.a) });
  const seen = new Set();
  [...per.values()]
    .filter((v) => v.length > 1)
    .map((v) => v.sort((x, y) => y.a - x.a))
    .sort((x, y) => y[1].a - x[1].a)
    .forEach((v) => {
      const pair = [v[0].f, v[1].f].sort().join();
      if (seen.has(pair) || seen.size >= 3) return;
      seen.add(pair);
      const a = pos.get(v[0].f),
        b = pos.get(v[1].f),
        mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2,
        d = Math.hypot(mx - ORB_CX, my - ORB_CY);
      // a line that would cross the middle bows below it, so its label stays readable
      const qx = d < 140 ? ORB_CX - 40 : mx + (mx - ORB_CX) * 0.15,
        qy = d < 140 ? ORB_CY + 225 : my + (my - ORB_CY) * 0.15;
      s += `<path d="M${a.x.toFixed(0)} ${a.y.toFixed(0)} Q${qx.toFixed(0)} ${qy.toFixed(0)} ${b.x.toFixed(0)} ${b.y.toFixed(0)}" class="two"/>`;
      s += orbText(0.25 * a.x + 0.5 * qx + 0.25 * b.x, 0.25 * a.y + 0.5 * qy + 0.25 * b.y - 6, 'same GL: ' + orbCut(v[0].name, 18), 'tw');
    });
  for (const f of F) {
    const p = pos.get(f.id),
      top = orbRank(f.gl).slice(0, 4),
      mx = Math.max(1, ...top.map((e) => Math.abs(e.a))),
      spread = [[], [0], [-35, 35], [-55, 0, 55], [-72, -24, 24, 72]][top.length];
    top.forEach((e, k) => {
      const [x, y] = orbAt(p.x, p.y, p.r + 62, p.r + 52, ORB_AT[f.id] + spread[k]),
        col = orbShade(ORB_COL[f.id], k, 4);
      s += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" stroke="${col}" stroke-opacity=".45"/>`;
      s += orbDot(x, y, 5 + 11 * Math.sqrt(Math.abs(e.a) / mx), col, e.name, e.a, `data-orbl="${orbOpen(f.name + ' › ' + e.name, e.idx)}"`);
    });
  }
  for (const f of F) {
    const p = pos.get(f.id);
    s += orbPlanet(p.x, p.y, p.r, ORB_COL[f.id], f.name, f.a, `data-orbf="${f.id}"`);
  }
  const diff = Math.abs(R.diff) < 0.01 ? 'CJI3 difference 0 ✓' : 'CJI3 difference ' + fmt2(R.diff);
  const idx = F.flatMap((f) => f.idx);
  return (
    s +
    orbCentre(
      ORB_CX,
      ORB_CY,
      '#FFFFFF',
      META.project,
      total,
      ORB.month ? R.repLab + ' only' : diff,
      ORB.month ? '' : R.repLab + ': ' + orbM(orbMo(idx))
    )
  );
}
// what is opened in the middle: its values around it – the biggest ones, the rest together (months: the latest, in order)
function orbOne(col, mid, all, act, max) {
  const month = max > 10,
    top = all.length > max + 1 ? (month ? all.slice(-max) : all.slice(0, max)) : all,
    rest = all.length > top.length ? (month ? all.slice(0, all.length - max) : all.slice(max)) : [],
    others = rest.length && {
      name: month ? 'Earlier' : rest.length + ' others',
      a: rest.reduce((s, e) => s + e.a, 0),
      idx: rest.flatMap((e) => e.idx),
      col: orbMute(col === '#FFFFFF' ? '#8e9fc4' : col),
      rest: true,
    },
    list = others ? (month ? [others, ...top] : [...top, others]) : top,
    mx = Math.max(1, ...list.map((e) => Math.abs(e.a)));
  let s = `<ellipse cx="${ORB_CX}" cy="${ORB_CY - 15}" rx="330" ry="285" class="orbit"/>`;
  list.forEach((e, k) => {
    const [x, y] = orbAt(ORB_CX, ORB_CY - 15, 330, 285, -90 + (360 * k) / list.length),
      r = (list.length > 14 ? 20 : 26) * Math.sqrt(Math.abs(e.a) / mx) + (list.length > 14 ? 5 : 8);
    s += `<line x1="${ORB_CX}" y1="${ORB_CY}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" stroke="${e.col}" stroke-opacity=".4" stroke-width="${(1 + 6 * (Math.abs(e.a) / mx)).toFixed(1)}"/>`;
    const attr = e.rest ? `data-orbl="${orbOpen(mid.title + ' › ' + e.name, e.idx)}"` : act(e);
    s += orbDot(x, y, r, e.col, e.name, e.a, attr, list.length > 14 ? 10 : list.length > 8 ? 24 : 40);
  });
  return (
    s +
    `<g class="orbn" data-orbl="${orbOpen(mid.title, mid.idx)}" tabindex="0" role="button" aria-label="All lines of ${esc(mid.name)}">${orbCentre(ORB_CX, ORB_CY, col, orbCut(mid.name, 18), mid.a, mid.idx.length.toLocaleString('en-US') + ' lines', mid.oneMonth ? '' : ORB.month ? R.repLab + ' only' : R.repLab + ': ' + orbM(orbMo(mid.idx)))}</g>`
  );
}
// ---------------------------------------------------------------- all together: every kind around what is in the middle
// each kind has its colour – shades of the file it belongs to where it has one (supplier: orange, material: blue)
const ORB_CAT = {
  file: '#FFFFFF',
  gl: '#D5DEEF',
  sup: '#F2A15C',
  group: '#86B6F7',
  item: '#4F8BE0',
  wbs: '#B58B62',
  month: '#E46A9B',
  type: '#7C8DB5',
  ind: '#7FD8C8',
};
// which kinds say something about what is in the middle, and each one’s values
function orbKinds(lines, fid) {
  const used = new Set(ORB.path.map((p) => p.d)),
    want = [
      ...(fid ? [] : ['file']),
      ...(!fid || fid === 'subs' ? ['sup'] : []),
      ...(!fid || fid === 'material' ? ['group'] : []),
      ...(fid && fid !== 'subs' ? ['item'] : []),
      'wbs',
      'month',
      'gl',
      'ind',
      'type',
    ];
  const out = [];
  for (const d of want) {
    const deep = d === 'wbs' || d === 'ind' || d === 'group';
    if (!deep && used.has(d)) continue;
    const level = deep ? orbLevel(d) : 0,
      m = new Map();
    for (const { i, c } of lines) {
      const v = ORB_DIM[d].of(i, c)[level];
      if (!v || v[0] === '' || v[0] === 'direct') continue;
      let e = m.get(v[0]);
      if (!e) m.set(v[0], (e = { d, l: level, k: v[0], name: v[1], a: 0, idx: [] }));
      e.a += R.amt[i];
      e.idx.push(i);
    }
    const list = orbRank(m);
    if (list.length) out.push({ d, list });
  }
  return out;
}
const orbDimName = (d, fid) => (d === 'item' ? ORB_ITEM[fid] || 'Material' : d === 'group' ? 'Material group' : ORB_DIM[d].name);
const orbColOf = (e) => (e.d === 'file' ? ORB_COL[e.k] : ORB_CAT[e.d]);
// orbits: the middle, and up to six kinds, each in its own stretch of the rings with its three biggest. No lines until
// you point at a planet – then they show what it shares, and the others say how much
function orbWeb(kinds, mid, act, fid) {
  const groups = kinds.slice(0, 6),
    W = 1270,
    H = 480,
    cx = W / 2,
    cy = H / 2,
    R1 = [530, 188],
    R2 = [345, 142],
    nodes = [],
    n0 = (v) => v.toFixed(0),
    on = (deg, [rx, ry]) => orbAt(cx, cy, rx, ry, deg);
  // a few stars behind, always the same ones
  let back = Array.from({ length: 90 }, (_, i) => {
    const x = (i * 397) % W,
      y = (i * 211 + (i % 7) * 37) % H;
    return `<circle cx="${x}" cy="${y}" r="${i % 9 ? 0.8 : 1.6}" class="orbstar"/>`;
  }).join('');
  back += [R1, R2].map(([rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="orbit"/>`).join('');
  let front = '';
  groups.forEach((k, c) => {
    const at = -150 + (360 / groups.length) * c,
      top = k.list.slice(0, 3),
      col = k.d === 'file' ? '#FFFFFF' : ORB_CAT[k.d],
      mx = Math.max(1, ...top.map((e) => Math.abs(e.a)));
    if (k.d === 'month') top.sort((p, q) => p.k - q.k);
    // the stretch of the outer ring this kind owns, in its colour
    const [x1, y1] = on(at - 24, R1),
      [x2, y2] = on(at + 24, R1);
    back += `<path d="M${n0(x1)} ${n0(y1)} A${R1[0]} ${R1[1]} 0 0 1 ${n0(x2)} ${n0(y2)}" class="orbarc" stroke="${col}"/>`;
    // the name: at the top or bottom edge, else in the empty corner beside its stretch
    const rad = (at * Math.PI) / 180,
      flat = Math.abs(Math.sin(rad)) > 0.9,
      tx = flat ? cx + R1[0] * Math.cos(rad) : cx + Math.sign(Math.cos(rad)) * 530,
      ty = flat ? (at < 0 ? 16 : H - 6) : cy + Math.sign(Math.sin(rad)) * 178;
    front += `<text x="${n0(tx)}" y="${n0(ty)}" class="orbkt" fill="${col}" data-orbby="${k.d}" tabindex="0" role="button">${esc(orbDimName(k.d, fid).toUpperCase())}${k.list.length > 3 ? ` · ${k.list.length} ›` : ''}</text>`;
    // one in the middle of its stretch; two side by side; three: two outside, one nearer in
    const spots =
      top.length === 1
        ? [[at, [430, 154]]]
        : top.length === 2
          ? [
              [at - 13, R1],
              [at + 13, R1],
            ]
          : [
              [at - 17, R1],
              [at, R2],
              [at + 17, R1],
            ];
    top.forEach((e, j) => {
      const [x, y] = on(...spots[j]),
        r = 9 + 17 * Math.sqrt(Math.abs(e.a) / mx),
        n = nodes.length;
      nodes.push({ e, x, y });
      front += `<g data-n="${n}">${orbDot(x, y, r, orbColOf(e), e.name, e.a, act(e), 22)}</g>`;
    });
  });
  // what planets of different kinds share
  const seen = new Map();
  nodes.forEach((n, k) => {
    for (const i of n.e.idx) (seen.get(i) || seen.set(i, []).get(i)).push(k);
  });
  const share = new Map();
  for (const [i, ks] of seen)
    for (let a = 0; a < ks.length; a++)
      for (let b = a + 1; b < ks.length; b++) share.set(ks[a] * 100 + ks[b], (share.get(ks[a] * 100 + ks[b]) || 0) + R.amt[i]);
  let links = '';
  for (const [key, v] of share) {
    if (Math.abs(v) < 0.5) continue;
    const i = Math.floor(key / 100),
      j = key % 100,
      a = nodes[i],
      b = nodes[j],
      hx = (a.x + b.x) / 2,
      hy = (a.y + b.y) / 2;
    links += `<path d="M${n0(a.x)} ${n0(a.y)} Q${n0(hx + (cx - hx) * 0.45)} ${n0(hy + (cy - hy) * 0.45)} ${n0(b.x)} ${n0(b.y)}" class="orbx" data-a="${i}" data-b="${j}" data-v="${esc(orbM(v))}" stroke-width="${(1 + 5 * Math.min(1, Math.abs(v) / (Math.abs(mid.a) || 1))).toFixed(1)}"/>`;
  }
  const col = fid ? ORB_COL[fid] : '#FFD166',
    halo = [112, 98, 86]
      .map((r, k) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" fill-opacity="${0.025 + 0.02 * k}"/>`)
      .join('');
  return (
    back +
    links +
    halo +
    front +
    `<g class="orbn" data-orbl="${orbOpen(mid.title, mid.idx)}" tabindex="0" role="button" aria-label="All lines of ${esc(mid.name)}">${orbCentre(cx, cy, col, orbCut(mid.name, 18), mid.a, mid.idx.length.toLocaleString('en-US') + ' lines', mid.oneMonth ? '' : ORB.month ? R.repLab + ' only' : R.repLab + ': ' + orbM(orbMo(mid.idx)))}</g>`
  );
}

const orbRow = (attr, name, amt, col, cls, idx) =>
  `<button class="orbrow ${cls || ''}" ${attr} title="${esc(name)}">${col ? `<i style="background:${col}"></i>` : ''}<span>${esc(name)}</span>${ORB.month || !idx ? '' : `<em>${esc(money(orbMo(idx)))}</em>`}<b>${esc(money(amt))}</b></button>`;

function orbSwitch() {
  const b = (v, l) => `<button data-orbv="${v}" class="${ORB.view === v ? 'on' : ''}" aria-pressed="${ORB.view === v}">${l}</button>`;
  return `<div class="orbsw" role="group" aria-label="View of the split">${b('table', 'Table')}${b('orbit', 'Orbit')}</div>`;
}
const orbHead = (sub) => `<div class="cr-title orbhead"><h2>Split</h2>${orbSwitch()}${sub ? `<p>${sub}</p>` : ''}</div>`;
function orbHtml() {
  ORB.lines = [];
  ORB.keys = [];
  ORB.defs = new Map();
  const all = orbLines(),
    files = orbFiles(all);
  // the file picked on top (or opened inside), then what was opened, narrow the lines
  const fid = ORB.f || (ORB.path.find((p) => p.d === 'file') || {}).k || '';
  let lines = ORB.f ? all.filter((x) => x.c.f.id === ORB.f) : all;
  for (const p of ORB.path) lines = orbIn(lines, p);
  const idx = lines.map((x) => x.i),
    total = idx.reduce((s, i) => s + R.amt[i], 0),
    overview = !ORB.f && !ORB.path.length && ORB.by === 'file',
    web = ORB.by === 'all';
  // inside one month, “this month” beside the figure would only repeat it or mislead
  const oneMonth = ORB.path.some((p) => p.d === 'month');
  const chip = (id, name, col) =>
      `<button data-orbf="${id}" class="orbchip ${ORB.f === id ? 'on' : ''}" aria-pressed="${ORB.f === id}"><i style="background:${col}"></i>${esc(name)}</button>`,
    opt = (attr, on, l) => `<button ${attr} class="${on ? 'on' : ''}" aria-pressed="${on}">${esc(l)}</button>`;
  const dims = [
    'all',
    ...(fid ? [] : ['file']),
    'gl',
    'type',
    'wbs',
    'month',
    'ind',
    ...(fid === 'subs' ? ['sup'] : []),
    ...(fid === 'material' ? ['group'] : []),
    ...(fid && fid !== 'subs' ? ['item'] : []),
  ];
  const dimName = (d) => (d === 'all' ? 'All together' : orbDimName(d, fid));
  const splits = `<div class="orbsplit"><span class="lbl">Show</span><span class="orbby" role="group" aria-label="Show">${dims
    .map((d) => opt(`data-orbby="${d}"`, ORB.by === d, dimName(d)))
    .join('')}</span></div>`;
  // where you are, and the way back
  const crumbs = [
    ['All', 'data-orbup="-2"'],
    ...(ORB.f ? [[files.find((f) => f.id === ORB.f)?.name || ORB.f, 'data-orbup="-1"']] : []),
    ...ORB.path.map((p, k) => [p.d === 'file' || p.d === 'wbs' ? p.n : dimName(p.d) + ': ' + p.n, `data-orbup="${k}"`]),
  ];
  const title =
    crumbs.length > 1
      ? crumbs
          .slice(1)
          .map((c) => c[0])
          .join(' › ')
      : META.project;
  const where =
    crumbs.length > 1
      ? `<nav class="orbpath" aria-label="Where you are">${crumbs
          .map((c, k) => {
            const j = k - (crumbs.length - ORB.path.length),
              drop =
                j >= 0
                  ? `<button class="orbdrop" data-orbx="${j}" aria-label="Remove ${esc(c[0])}" title="remove this one, keep the others">✕</button>`
                  : '';
            return (k === crumbs.length - 1 ? `<span>${esc(c[0])}</span>` : `<button ${c[1]}>${esc(c[0])}</button>`) + drop;
          })
          .join(
            ' › '
          )}<button class="orbseelines" data-orbl="${orbOpen(title, idx)}">≡ See the ${idx.length.toLocaleString('en-US')} lines</button></nav>`
      : '';
  let svg, side, head;
  if (web) {
    const kinds = orbKinds(lines, fid),
      mid = {
        name: ORB.path.length ? ORB.path[ORB.path.length - 1].n : crumbs.length > 1 ? crumbs[1][0] : META.project,
        a: total,
        idx,
        title,
        oneMonth,
      },
      act = (e) => `data-orbg="${ORB.keys.push({ d: e.d, l: e.l, k: e.k, n: e.name }) - 1}"`;
    svg = orbWeb(kinds, mid, act, fid);
  } else if (overview) {
    svg = orbAll(files, total);
    head = 'Ranked by cost';
    side = [...files]
      .sort((x, y) => Math.abs(y.a) - Math.abs(x.a))
      .map(
        (f) =>
          orbRow(`data-orbf="${f.id}"`, f.name, f.a, ORB_COL[f.id], 'h', f.idx) +
          orbRank(f.gl)
            .slice(0, 3)
            .map((e, k) =>
              orbRow(`data-orbl="${orbOpen(f.name + ' › ' + e.name, e.idx)}"`, e.name, e.a, orbShade(ORB_COL[f.id], k, 4), '', e.idx)
            )
            .join('')
      )
      .join('');
  } else {
    const level = orbLevel(ORB.by),
      m = orbGroup(lines, ORB.by, level, ORB.by === 'wbs' ? '(on this element itself)' : ORB.by === 'group' ? '(no group)' : ''),
      list = ORB.by === 'month' ? [...m.values()].filter((e) => Math.abs(e.a) >= 0.5).sort((x, y) => x.k - y.k) : orbRank(m);
    // the colour says which file: the one it sits in, or grey-blue when it is spread over several
    const main = (e) => {
        const [id, v] = [...e.files].sort((x, y) => y[1] - x[1])[0] || ['', 0];
        return fid || (ORB.by !== 'month' && v >= 0.8 * [...e.files.values()].reduce((s, x) => s + x, 0) ? id : '');
      },
      seen = {};
    list.forEach((e, k) => {
      const f = main(e);
      seen[f] = (seen[f] || 0) + 1;
      e.col =
        ORB.by === 'file'
          ? ORB_COL[e.k]
          : f
            ? orbShade(ORB_COL[f], fid ? Math.min(k, 9) : seen[f] - 1, Math.min(list.length, fid ? 10 : 6))
            : '#8e9fc4';
    });
    const leaf = ORB.by === 'item',
      // a value opens what is inside it; a material, an order, an item opens its lines
      act = (e) =>
        leaf
          ? `data-orbl="${orbOpen(title + ' › ' + e.name, e.idx)}"`
          : `data-orbg="${ORB.keys.push({ d: ORB.by, l: level, k: e.k, n: e.name }) - 1}"`;
    const mid = { name: crumbs.length > 1 ? crumbs[crumbs.length - 1][0] : META.project, a: total, idx, title, oneMonth };
    svg = orbOne(fid ? ORB_COL[fid] : '#FFFFFF', mid, list, act, ORB.by === 'month' ? 24 : 10);
    head =
      'By ' +
      (/^(GL|WBS)$/.test(dimName(ORB.by)) ? dimName(ORB.by) : dimName(ORB.by).toLowerCase()) +
      (ORB.by === 'month' ? '' : ' · ranked by cost');
    side =
      list
        .slice(0, 200)
        .map((e) => orbRow(act(e), e.name, e.a, e.col, leaf ? '' : 'go', ORB.by === 'month' || oneMonth ? null : e.idx))
        .join('') + (list.length > 200 ? `<p>+ ${(list.length - 200).toLocaleString('en-US')} smaller ones</p>` : '') ||
      `<p>No cost here${ORB.month ? ' in ' + esc(R.repLab) : ''}.</p>`;
  }
  const cols =
    ORB.month || oneMonth || ORB.by === 'month' ? '' : `<div class="orbcols"><span></span><em>${esc(R.repLab)}</em><b>To date</b></div>`;
  return `<div class="orb">
  <div class="orbtop">${chip('', 'All', '#fff')}${files.map((f) => chip(f.id, f.name, ORB_COL[f.id])).join('')}<span class="sp"></span><span class="orbby" role="group" aria-label="Period">${opt('data-orbm=""', !ORB.month, 'To date')}${opt('data-orbm="1"', ORB.month, 'This month · ' + R.repLab)}</span></div>
  ${splits}${where}
  <div class="orbmain${web ? ' web' : ''}"><svg viewBox="${web ? '0 0 1270 480' : '0 40 1000 685'}" role="group" aria-label="The split as orbits">${orbDefs()}${svg}</svg>
  ${web ? '' : `<div class="orbside"><h3>${esc(head)}</h3>${cols}${side}</div>`}</div>
  <p class="orbnote">${web ? 'Point at a planet to see what it shares · click it to put it in the middle · click the middle to see the CJI3 lines' : overview ? 'Click a file to go inside it · click a circle to see its lines.' : 'Click a circle or a row to go inside it · the middle shows the lines · colour = the file it sits in (grey-blue: several).'}${web ? '' : ` Bigger circle = more cost${ORB.month ? ' in ' + esc(R.repLab) : ''} · dashed circle = a negative amount`}${overview ? ' · dashed white line = one GL in two files' : ''}.</p>
</div>`;
}
$('rul').addEventListener('click', (e) => {
  const t = e.target.closest('[data-orbv],[data-orbf],[data-orbby],[data-orbl],[data-orbg],[data-orbup],[data-orbm],[data-orbx]');
  if (!t) return;
  const d = t.dataset;
  if (d.orbl !== undefined) {
    const x = ORB.lines[+d.orbl];
    if (x) mrShow(x.title + (ORB.month ? ' · ' + R.repLab : ''), x.idx.slice());
    return;
  }
  // a file's own way of splitting, unless you chose one that fits it
  const into = () => (ORB.picked && ['gl', 'type', 'wbs', 'month', 'ind'].includes(ORB.by) ? ORB.by : 'all');
  if (d.orbv) ORB.view = d.orbv;
  else if (d.orbm !== undefined) ORB.month = !!d.orbm;
  else if (d.orbf !== undefined) {
    ORB.f = d.orbf;
    ORB.path = [];
    ORB.by = into();
  } else if (d.orbby) {
    ORB.by = d.orbby;
    ORB.picked = d.orbby !== 'all' && d.orbby !== 'file';
    if (ORB.path.length) ORB.path[ORB.path.length - 1].then = ORB.by;
  } else if (d.orbg !== undefined) {
    const p = { ...ORB.keys[+d.orbg] };
    if (!ORB.path.length) ORB.root = ORB.by; // where the way back ends
    ORB.path.push(p);
    let lines = orbLines();
    if (ORB.f) lines = lines.filter((x) => x.c.f.id === ORB.f);
    for (const q of ORB.path) lines = orbIn(lines, q);
    const fid = ORB.f || (ORB.path.find((q) => q.d === 'file') || {}).k || '';
    p.then = ORB.by = ORB.by === 'all' ? 'all' : orbNext(lines, p.d, fid);
  } else if (d.orbx !== undefined) {
    // drop one step (and what is under it, when it is a level of the same kind)
    const x = ORB.path[+d.orbx];
    ORB.path = ORB.path.filter((p, j) => j !== +d.orbx && !(p.d === x.d && p.l > x.l));
    if (ORB.path.length) ORB.path[ORB.path.length - 1].then = ORB.by;
    else if (ORB.by !== 'all') ORB.by = into();
  } else if (d.orbup !== undefined) {
    const k = +d.orbup;
    if (k === -2) ORB.f = '';
    ORB.path.length = Math.max(0, k + 1);
    ORB.by = k >= 0 ? ORB.path[k].then : k === -1 && ORB.root ? ORB.root : into();
  }
  renderRules();
});
// point at a circle (or focus it): its links light up, the rest step back
function orbLight(e) {
  const g = e.target.closest ? e.target.closest('g[data-n]') : null,
    svg = $('rul').querySelector('.orb svg');
  if (!svg) return;
  const n = g && (e.type === 'mouseover' || e.type === 'focusin') ? g.dataset.n : null,
    share = new Map();
  for (const l of svg.querySelectorAll('.orbx')) {
    const hit = n !== null && (l.dataset.a === n || l.dataset.b === n);
    l.classList.toggle('on', hit);
    if (hit) share.set(l.dataset.a === n ? l.dataset.b : l.dataset.a, l.dataset.v);
  }
  svg.classList.toggle('lit', n !== null);
  for (const r of svg.querySelectorAll('g[data-n]')) {
    const k = r.dataset.n,
      t = r.querySelector('text.am');
    r.classList.toggle('on', k === n || share.has(k));
    if (!t.dataset.base) t.dataset.base = t.textContent;
    t.textContent = share.has(k) ? 'shares ' + share.get(k) : t.dataset.base;
  }
}
for (const ev of ['mouseover', 'mouseout', 'focusin', 'focusout']) $('rul').addEventListener(ev, orbLight);
// the circles are buttons for the keyboard too
$('rul').addEventListener('keydown', (e) => {
  const g = e.target.closest('g.orbn, text.orbkt');
  if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
