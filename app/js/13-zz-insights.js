// =====================================================================================  Cost Register, Split › Insights
// What a cost controller looks for before closing the month, from the same counted lines as the Table and the Orbit:
// the month against the month before, the months in a chart, what moved, where the money went, and lines worth a look.
// Every figure opens its CJI3 lines.
const INS = { sets: [] };
const INS_FILES = ['material', 'subs', 'ga', 'orders', 'assets', 'none'];
const insSet = (title, idx) => INS.sets.push({ title, idx }) - 1;
const insSum = (idx) => idx.reduce((s, i) => s + R.amt[i], 0);
const insPct = (now, was) => (Math.abs(was) < 0.5 ? '' : (now >= was ? '+' : '') + ((100 * (now - was)) / Math.abs(was)).toFixed(0) + '%');
const insMoney = (v) => (Math.abs(v) < 0.5 ? '0' : money(v));
const insDelta = (v) => (v > 0.5 ? '+' : v < -0.5 ? '−' : '') + (Math.abs(v) < 0.5 ? '0' : money(Math.abs(v)));

// group the lines by one split; e.m = the cut month, e.p = the month before
function insGroup(lines, key) {
  const m = new Map(),
    rep = R.rep,
    prev = rep > 1 ? rep - 1 : -1;
  for (const x of lines) {
    const [k, name] = key(x);
    if (k === ORB_NONE) continue;
    let e = m.get(k);
    if (!e) m.set(k, (e = { name, a: 0, m: 0, p: 0, idx: [], two: [] }));
    const v = R.amt[x.i],
      per = R.per[x.i];
    e.a += v;
    e.idx.push(x.i);
    if (per === rep) e.m += v;
    if (per === prev) e.p += v;
    if (per === rep || per === prev) e.two.push(x.i);
  }
  return [...m.values()];
}
const INS_BY = {
  GL: (x) => ORB_DIM.gl.of(x.i, x.c)[0],
  Supplier: (x) => ORB_DIM.sup.of(x.i, x.c)[0],
  Material: (x) => ORB_DIM.item.of(x.i, x.c, 'material')[0],
  WBS: (x) => {
    const w = orbWbs(S[L.wbs[x.i]] || '');
    return w[1] || w[0];
  },
};

function insTiles(all, month, before) {
  const to = insSum(all),
    m = insSum(month),
    p = insSum(before),
    tile = (label, value, sub, set, cls) =>
      `<${set === undefined ? 'div' : `button data-ins="${set}"`} class="instile${cls ? ' ' + cls : ''}"><span>${label}</span><b>${value}</b><em>${sub}</em></${set === undefined ? 'div' : 'button'}>`,
    ok = Math.abs(R.diff) < 0.01;
  return `<div class="instiles">
    ${tile('Cost to date', money(to), all.length.toLocaleString('en-US') + ' CJI3 lines')}
    ${tile(esc(R.repLab), money(m), month.length.toLocaleString('en-US') + ' lines', insSet(R.repLab, month))}
    ${
      R.rep > 1
        ? tile(
            'Against ' + esc(PER[R.rep - 1]),
            insDelta(m - p),
            insPct(m, p) + ' · ' + esc(PER[R.rep - 1]) + ' ' + money(p),
            insSet(PER[R.rep - 1], before)
          )
        : ''
    }
    ${tile('Difference to CJI3', ok ? '0 ✓' : fmt2(R.diff), ok ? 'every line is counted' : 'see Checks', undefined, ok ? 'ok' : 'bad')}
  </div>`;
}

// the months as columns, stacked by the five files (their colours)
function insChart(lines, names) {
  const last = R.rep,
    first = Math.max(1, last - 23),
    cols = [];
  for (let p = first; p <= last; p++) cols.push({ p, by: {}, t: 0, idx: [] });
  let older = 0;
  for (const x of lines) {
    const p = R.per[x.i];
    if (p < first) older += R.amt[x.i];
    const c = cols[p - first];
    if (!c) continue;
    c.by[x.c.f.id] = (c.by[x.c.f.id] || 0) + R.amt[x.i];
    c.t += R.amt[x.i];
    c.idx.push(x.i);
  }
  const up = (c) => INS_FILES.reduce((s, f) => s + Math.max(0, c.by[f] || 0), 0),
    max = Math.max(1, ...cols.map(up)),
    top = cols.reduce((a, c) => (c.t > a.t ? c : a), cols[0]),
    used = INS_FILES.filter((f) => cols.some((c) => Math.abs(c.by[f] || 0) >= 0.5));
  if (!used.length) return '';
  return `<section class="inscard"><h3>Cost by month</h3>
    <div class="inskey">${used.map((f) => `<span><i style="background:${ORB_COL[f]}"></i>${esc(names.get(f))}</span>`).join('')}</div>
    <div class="inschart">${cols
      .map((c) => {
        const tip = [PER[c.p] + ' · ' + money(c.t), ...used.filter((f) => c.by[f]).map((f) => names.get(f) + ' ' + money(c.by[f]))].join(
          '\n'
        );
        return `<button class="inscol${c.p === last ? ' cur' : ''}" data-ins="${insSet(PER[c.p], c.idx)}" title="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g, ', '))}"><span class="insbar">${
          c === top || c.p === last ? `<small>${orbM(c.t)}</small>` : ''
        }${used
          .slice()
          .reverse()
          .filter((f) => c.by[f] > 0)
          .map((f) => `<i style="height:${((150 * c.by[f]) / max).toFixed(1)}px;background:${ORB_COL[f]}"></i>`)
          .join('')}</span><em>${esc(PER[c.p])}</em></button>`;
      })
      .join('')}</div>
    <p class="help">Tap a month for its lines.${Math.abs(older) >= 0.5 ? ` Before ${esc(PER[first])} (opening balance included): ${money(older)} – not drawn.` : ''}</p></section>`;
}

function insMoves(lines) {
  if (R.rep < 2) return '';
  const prev = PER[R.rep - 1],
    table = (word) => {
      const list = insGroup(lines, INS_BY[word])
        .filter((e) => Math.abs(e.m - e.p) >= 0.5)
        .sort((a, b) => Math.abs(b.m - b.p) - Math.abs(a.m - a.p))
        .slice(0, 6);
      if (!list.length) return '';
      return `<section class="inscard"><h3>Biggest changes by ${word === 'GL' ? 'GL' : word.toLowerCase()}</h3><table class="instb"><thead><tr><th>${word}</th><th>${esc(prev)}</th><th>${esc(R.repLab)}</th><th>Change</th></tr></thead><tbody>${list
        .map(
          (e) =>
            `<tr><td><button class="lk" data-ins="${insSet(e.name + ' · ' + prev + ' and ' + R.repLab, e.two)}" title="${esc(e.name)}" dir="auto">${esc(e.name)}</button></td><td>${money(e.p)}</td><td>${money(e.m)}</td><td class="d">${insDelta(e.m - e.p)}</td></tr>`
        )
        .join('')}</tbody></table></section>`;
    };
  return `<div class="insgrid">${['GL', 'Supplier', 'Material'].map(table).join('')}</div>`;
}

function insTops(lines) {
  const table = (word) => {
    const all = insGroup(lines, INS_BY[word]).sort((a, b) => Math.abs(b.a) - Math.abs(a.a)),
      list = all.slice(0, 8),
      total = all.reduce((s, e) => s + e.a, 0),
      max = list.length ? Math.abs(list[0].a) || 1 : 1;
    if (!list.length) return '';
    return `<section class="inscard"><h3>Top ${word === 'WBS' ? 'WBS elements' : word.toLowerCase() + 's'}</h3><table class="instb top"><thead><tr><th>${word}</th><th>${esc(R.repLab)}</th><th>To date</th></tr></thead><tbody>${list
      .map(
        (e) =>
          `<tr><td><button class="lk" data-ins="${insSet(e.name, e.idx)}" title="${esc(e.name)}" dir="auto">${esc(e.name)}</button><i style="width:${((100 * Math.abs(e.a)) / max).toFixed(1)}%"></i></td><td>${money(e.m)}</td><td>${money(e.a)}</td></tr>`
      )
      .join(
        ''
      )}</tbody></table><p class="help">The ${list.length} biggest of ${all.length.toLocaleString('en-US')} · ${pct(insSum(list.flatMap((e) => e.idx)), total)} of their cost</p></section>`;
  };
  return `<div class="insgrid">${['Supplier', 'Material', 'WBS'].map(table).join('')}</div>`;
}

// lines worth a look before the month is closed
function insChecks(all, month) {
  const rows = [],
    add = (title, note, idx, sum) => {
      if (idx.length) rows.push({ title, note, idx, sum: sum === undefined ? insSum(idx) : sum });
    };
  const ids = all.map((x) => x.i);
  add(
    'Credits and reversals in ' + R.repLab,
    'Negative lines – check that each one has its pair',
    month.filter((i) => R.amt[i] < -0.5)
  );
  // the same amount on the same PO, GL and text, more than once in the month, on different documents
  const same = new Map();
  for (const i of month) {
    if (R.amt[i] < 10000 || !S[L.po[i]]) continue;
    const k = [L.po[i], L.ce[i], L.desc[i], R.amt[i].toFixed(2)].join('|');
    (same.get(k) || same.set(k, []).get(k)).push(i);
  }
  const twice = [...same.values()].filter((v) => v.length > 1 && new Set(v.map((i) => L.doc[i])).size > 1).flat();
  add(
    'Same amount twice in ' + R.repLab,
    'Same PO, GL, text and amount (10,000 or more) on two documents – may be right, may be paid twice',
    twice
  );
  add(
    'The 10 biggest lines of ' + R.repLab,
    'Worth a second look',
    month
      .slice()
      .sort((a, b) => Math.abs(R.amt[b]) - Math.abs(R.amt[a]))
      .slice(0, 10)
  );
  add(
    'No WBS element',
    'To date',
    ids.filter((i) => !S[L.wbs[i]])
  );
  add(
    'Not in any of the five files',
    'Give their GL a file on the Table',
    all.filter((x) => x.c.f.id === 'none').map((x) => x.i)
  );
  add(
    'Subcontractor cost with no name',
    'Add ZSCPRG01 or ZSCSRV1 for these purchase orders',
    all.filter((x) => x.c.f.id === 'subs' && ORB_DIM.sup.of(x.i, x.c)[0][0] === '?').map((x) => x.i)
  );
  const late = [];
  for (let i = 0; i < N; i++) if (R.inc[i] && R.per[i] === NP - 1) late.push(i);
  add('Dated after the cut date', 'Not counted in this month', late);
  return `<section class="inscard"><h3>Check before closing</h3>${
    rows.length
      ? `<table class="instb inschk"><thead><tr><th>Check</th><th>Lines</th><th>Amount</th></tr></thead><tbody>${rows
          .map(
            (r) =>
              `<tr><td><button class="lk" data-ins="${insSet(r.title, r.idx)}">${esc(r.title)}</button><span>${esc(r.note)}</span></td><td>${r.idx.length.toLocaleString('en-US')}</td><td>${insMoney(r.sum)}</td></tr>`
          )
          .join('')}</tbody></table>`
      : '<p>Nothing to look at.</p>'
  }</section>`;
}

function insHtml() {
  INS.sets = [];
  const lines = orbLines(true),
    names = new Map([...Engine.FILES.map((f) => [f.id, f.name]), ['none', 'No file yet']]),
    all = lines.map((x) => x.i),
    month = all.filter((i) => R.per[i] === R.rep),
    before = R.rep > 1 ? all.filter((i) => R.per[i] === R.rep - 1) : [];
  return `<div class="crins">${insTiles(all, month, before)}${insChart(lines, names)}${insChecks(lines, month)}${insMoves(lines)}${insTops(lines)}</div>`;
}
