// =====================================================================================  Cost Register, Split › Orbit view
// The same figures as the Split table, drawn as orbits (owner, 27 Dec 2026): the project in the middle, the files around it,
// their biggest GLs around each. A file opens its own orbit (by GL, or by supplier / material / item); a circle or a row of
// the ranked list opens its CJI3 lines. Offline SVG, no library.
const ORB = { view: 'table', f: '', by: 'gl', path: [], keys: [], lines: [], defs: new Map(), month: false };
const ORB_COL = { material: '#4F8BE0', subs: '#D9650F', ga: '#2FA897', orders: '#E6C229', assets: '#93A3BC', none: '#E07A78' };
const ORB_BY = { material: 'Material', subs: 'Supplier', ga: 'Item', orders: 'Order', assets: 'Asset', none: 'Item' };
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

// every counted line once (or only the cut month's): its file, then its GL and its supplier / material / item inside that file
function orbData() {
  const fileOf = mcFileOf(),
    files = new Map(
      [...Engine.FILES, { id: 'none', name: 'No file yet' }].map((f) => [
        f.id,
        { id: f.id, name: f.name, a: 0, n: 0, idx: [], gl: new Map(), x: new Map() },
      ])
    ),
    add = (m, k, name, i) => {
      let e = m.get(k);
      if (!e) m.set(k, (e = { k, name, a: 0, idx: [] }));
      e.a += R.amt[i];
      e.idx.push(i);
    };
  const poSup = new Map();
  for (let i = 0; i < N; i++) if (L.sup && S[L.sup[i]] && S[L.po[i]]) poSup.set(S[L.po[i]], S[L.sup[i]]);
  for (let i = 0; i < N; i++) {
    if (!mcCounted(i) || (ORB.month && R.per[i] !== R.rep)) continue;
    const b = BK[L.b[i]],
      f = files.get((fileOf.get(b.id) || { id: 'none' }).id),
      gl = S[L.ce[i]] || '';
    f.a += R.amt[i];
    f.n++;
    f.idx.push(i);
    add(f.gl, gl, S[L.cen[i]] || gl || '(no GL)', i);
    if (f.id === 'subs') {
      const s = (L.sup && S[L.sup[i]]) || poSup.get(S[L.po[i]]) || '';
      add(f.x, s, s || 'Supplier not named', i);
    } else {
      const it = b.items[L.it[i]];
      const key = b.id + ':' + L.it[i],
        name = (it && (itemDesc(it) || itemCode(it))) || '(no name)';
      add(f.x, key, name, i);
      if (f.id === 'material' && it) {
        let at = f.tree || (f.tree = new Map());
        for (const [k, n] of orbGroups(it)) {
          add(at, k, n, i);
          const node = at.get(k);
          at = node.kids || (node.kids = new Map());
        }
        add(at, key, name, i);
      }
    }
  }
  return [...files.values()].filter((f) => f.id !== 'none' || f.n);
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
// one file (or one of its groups) in the middle: its ten biggest, the rest together
function orbOne(col, mid, all, act) {
  const top = all.length > 11 ? all.slice(0, 10) : all,
    rest = all.slice(top.length),
    list = rest.length
      ? [...top, { name: rest.length + ' others', a: rest.reduce((s, e) => s + e.a, 0), idx: rest.flatMap((e) => e.idx) }]
      : top,
    mx = Math.max(1, ...list.map((e) => Math.abs(e.a)));
  let s = `<ellipse cx="${ORB_CX}" cy="${ORB_CY - 15}" rx="330" ry="285" class="orbit"/>`;
  list.forEach((e, k) => {
    const [x, y] = orbAt(ORB_CX, ORB_CY - 15, 330, 285, -90 + (360 * k) / list.length),
      shade = rest.length && k === list.length - 1 ? orbMute(col) : orbShade(col, k, Math.min(all.length, 10));
    s += `<line x1="${ORB_CX}" y1="${ORB_CY}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" stroke="${shade}" stroke-opacity=".4" stroke-width="${(1 + 6 * (Math.abs(e.a) / mx)).toFixed(1)}"/>`;
    s += orbDot(x, y, 8 + 26 * Math.sqrt(Math.abs(e.a) / mx), shade, e.name, e.a, act(e), 24);
  });
  return (
    s +
    `<g class="orbn" data-orbl="${orbOpen(mid.title, mid.idx)}" tabindex="0" role="button" aria-label="All lines of ${esc(mid.name)}">${orbCentre(ORB_CX, ORB_CY, col, orbCut(mid.name, 18), mid.a, mid.idx.length.toLocaleString('en-US') + ' lines', ORB.month ? R.repLab + ' only' : R.repLab + ': ' + orbM(orbMo(mid.idx)))}</g>`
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
  const F = orbData(),
    total = F.reduce((s, f) => s + f.a, 0),
    one = F.find((f) => f.id === ORB.f),
    chip = (id, name, col) =>
      `<button data-orbf="${id}" class="orbchip ${(one ? one.id : '') === id ? 'on' : ''}" aria-pressed="${(one ? one.id : '') === id}"><i style="background:${col}"></i>${esc(name)}</button>`;
  ORB.keys = [];
  ORB.defs = new Map();
  let svg,
    side,
    by = '',
    path = '',
    here = '';
  if (one) {
    const opt = (v, l) => `<button data-orbby="${v}" class="${ORB.by === v ? 'on' : ''}" aria-pressed="${ORB.by === v}">${l}</button>`;
    by = `<span class="orbby">${one.tree ? opt('grp', 'By group') : ''}${opt('x', 'By ' + ORB_BY[one.id].toLowerCase())}${opt('gl', 'By GL')}</span>`;
    // by group: go down division › group › material, as far as the path says
    let node = { name: one.name, a: one.a, idx: one.idx, kids: one.tree };
    const trail = [node];
    if (ORB.by === 'grp' && one.tree)
      for (const k of ORB.path) {
        if (!node.kids || !node.kids.has(k)) break;
        node = node.kids.get(k);
        trail.push(node);
      }
    ORB.path.length = trail.length - 1;
    const list = orbRank(ORB.by === 'grp' && one.tree ? node.kids : ORB.by === 'gl' ? one.gl : one.x),
      title = trail.map((t) => t.name).join(' › '),
      // a group opens the level under it; anything else opens its lines
      act = (e) => (e.kids ? `data-orbg="${ORB.keys.push(e.k) - 1}"` : `data-orbl="${orbOpen(title + ' › ' + e.name, e.idx)}"`);
    here = node.name;
    if (trail.length > 1)
      path = `<nav class="orbpath" aria-label="Where you are">${trail
        .map((t, k) => (k === trail.length - 1 ? `<span>${esc(t.name)}</span>` : `<button data-orbup="${k}">${esc(t.name)}</button>`))
        .join(' › ')}</nav>`;
    svg = orbOne(ORB_COL[one.id], { name: node.name, a: node.a, idx: node.idx, title }, list, act);
    side =
      list
        .slice(0, 100)
        .map((e, k) =>
          orbRow(
            act(e),
            e.name,
            e.a,
            k < (list.length > 11 ? 10 : 11) ? orbShade(ORB_COL[one.id], k, Math.min(list.length, 10)) : orbMute(ORB_COL[one.id]),
            e.kids ? 'go' : '',
            e.idx
          )
        )
        .join('') + (list.length > 100 ? `<p>+ ${(list.length - 100).toLocaleString('en-US')} smaller ones</p>` : '') ||
      `<p>No cost in this file${ORB.month ? ' in ' + esc(R.repLab) : ''}.</p>`;
  } else {
    svg = orbAll(F, total);
    side = [...F]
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
  }
  const when = (v, l) =>
      `<button data-orbm="${v}" class="${ORB.month === !!v ? 'on' : ''}" aria-pressed="${ORB.month === !!v}">${esc(l)}</button>`,
    cols = ORB.month ? '' : `<div class="orbcols"><span></span><em>${esc(R.repLab)}</em><b>To date</b></div>`;
  return `<div class="orb">
  <div class="orbtop">${chip('', 'All', '#fff')}${F.map((f) => chip(f.id, f.name, ORB_COL[f.id])).join('')}<span class="sp"></span><span class="orbby" role="group" aria-label="Period">${when('', 'To date')}${when('1', 'This month · ' + R.repLab)}</span>${by}</div>${path}
  <div class="orbmain"><svg viewBox="0 40 1000 685" role="group" aria-label="The split as orbits">${orbDefs()}${svg}</svg>
  <div class="orbside"><h3>${one ? esc(here || one.name) + ' · ranked by cost' : 'Ranked by cost'}</h3>${cols}${side}</div></div>
  <p class="orbnote">${one ? (ORB.by === 'grp' && one.tree ? 'Click a group to open it · a material, or the middle, shows the lines.' : 'Click a circle or a row to see its lines.') : 'Click a file to go inside it · click a circle to see its lines.'} Bigger circle = more cost${ORB.month ? ' in ' + esc(R.repLab) : ''} · dashed circle = a negative amount${one ? '' : ' · dashed white line = one GL in two files'}.</p>
</div>`;
}
$('rul').addEventListener('click', (e) => {
  const t = e.target.closest('[data-orbv],[data-orbf],[data-orbby],[data-orbl],[data-orbg],[data-orbup],[data-orbm]');
  if (!t) return;
  const d = t.dataset;
  if (d.orbl !== undefined) {
    const x = ORB.lines[+d.orbl];
    if (x) mrShow(x.title + (ORB.month ? ' · ' + R.repLab : ''), x.idx.slice());
    return;
  }
  if (d.orbv) ORB.view = d.orbv;
  else if (d.orbm !== undefined) ORB.month = !!d.orbm;
  else if (d.orbg !== undefined) ORB.path.push(ORB.keys[+d.orbg]);
  else if (d.orbup !== undefined) ORB.path.length = +d.orbup;
  else if (d.orbby) {
    ORB.by = d.orbby;
    ORB.path = [];
  } else {
    ORB.f = d.orbf;
    ORB.by = d.orbf === 'material' ? 'grp' : 'x'; // Material opens by group, the others by supplier / order / item
    if (d.orbf === 'ga' || d.orbf === 'assets') ORB.by = 'gl';
    ORB.path = [];
  }
  renderRules();
});
// the circles are buttons for the keyboard too
$('rul').addEventListener('keydown', (e) => {
  const g = e.target.closest('g.orbn');
  if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
