// =====================================================================================  Mapping › Resource List
// The SAP team's Resource List (RL0, built in; or a newer one you read, kept with your codes as ST.rlist).
// Material only: its names fill the material group names at every level (M03 · CONCRETE › M0302 · Concrete Reinforcing ›
// M030201 · Steel Bars) where the register has none. Subcontractor keeps its own grouping (type of works).
const RLV = { q: '', fam: 'M' };
const rlList = () => (ST.rlist && ST.rlist.d) || RL0;
const RLFAM = [
  ['M', 'Material'],
  ['L', 'Labour'],
  ['P', 'Plant'],
  ['S', 'Subcontractor'],
  ['*', 'Other'],
];
const rlFam = (c) => (/^[MLPS](\d|$)/.test(c) ? c[0] : '*');
// SAP writes some names in capitals (CONCRETE, SAND): show them in title case, keeping the short trade words (HVAC, PVC …)
const RL_ACR = new Set([
  'HVAC',
  'PVC',
  'UPVC',
  'CPVC',
  'HDPE',
  'PPR',
  'PE',
  'GRP',
  'GRC',
  'ACP',
  'IT',
  'MEP',
  'AC',
  'LV',
  'MV',
  'HV',
  'CCTV',
  'UPS',
  'RC',
  'R.C',
  'GI',
  'MDF',
  'LED',
  'FCU',
  'AHU',
  'DB',
  'SS',
  'BMS',
  'EPS',
  'XPS',
  'GRE',
]);
function tcase(s) {
  s = String(s == null ? '' : s);
  if (!/[A-Z]{2}/.test(s) || /[a-z]/.test(s)) return s;
  return s.replace(/[A-Z][A-Z0-9.'’]*/g, (w) => (RL_ACR.has(w) ? w : w[0] + w.slice(1).toLowerCase()));
}
// the level-3 group of a material code (M030201 → M0302), named from the Resource List
const rlL3 = (code) => {
  const c = String(code || '');
  return /^M\d{4}/.test(c) ? c.slice(0, 5) : '';
};
// the Group filter's pick (a family F:…, a level-3 group L3:…, or a division) – one test for every page that reads it
const grpOk = (it, gs) =>
  !gs || (gs.startsWith('F:') ? famOf(it.grp) === gs.slice(2) : gs.startsWith('L3:') ? rlL3(it.vals[2]) === gs.slice(3) : it.grp === gs);
const grpTitle = (gs) => (gs.startsWith('F:') ? gs.slice(2) : gs.startsWith('L3:') ? rlL3Name(gs.slice(3)) : tcase(grpTail(gs)));
const rlL3Name = (l3) => (l3 ? l3 + ' · ' + ((META.grpNames || {})[l3] || '') : '');
// the material names into the group names (what the register already names stays)
var RL_BASE = null; // var: the autosave restore can call rlApply before this file runs
function rlApply() {
  if (!RL_BASE) RL_BASE = { ...(META.grpNames || {}) };
  const add = {};
  Object.entries(rlList()).forEach(([c, v]) => {
    if (rlFam(c) === 'M' && c.length > 1 && v[0]) add[c] = v[0];
  });
  META.grpNames = { ...add, ...RL_BASE };
  Object.keys(META.grpNames).forEach((c) => {
    if (c[0] === 'M') META.grpNames[c] = tcase(META.grpNames[c]);
  });
}
rlApply();
// how many of the register's material items sit under a code (the group or one of its parents)
function rlUse() {
  const n = new Map();
  if (MATI < 0) return n;
  const gi = BK[MATI].cols.indexOf('Group');
  BK[MATI].items.forEach((it) => {
    const g = String(it.vals[gi] || '');
    // M0 · M00 · M03 are siblings in the list (level 2): a 2-letter code counts only its own items
    [1, ...Array.from({ length: Math.max(0, g.length - 2) }, (_, i) => i + 3)].forEach((k) =>
      n.set(g.slice(0, k), (n.get(g.slice(0, k)) || 0) + 1)
    );
    if (g.length === 2) n.set(g, (n.get(g) || 0) + 1);
  });
  return n;
}
function renderRL() {
  const el = $('rlist'),
    L0 = rlList(),
    q = RLV.q.trim().toLowerCase(),
    use = rlUse(),
    all = Object.entries(L0),
    fams = RLFAM.map(([k, l]) => [k, l, all.filter(([c]) => rlFam(c) === k).length]),
    rows = all
      .filter(([c, v]) => (q ? (c + ' ' + v[0]).toLowerCase().includes(q) : rlFam(c) === RLV.fam))
      .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const lvl = (c) => (c.length <= 1 ? 0 : c.length <= 3 ? 1 : c.length <= 5 ? 2 : c.length <= 6 ? 3 : 4);
  el.innerHTML = `<div class="rlp"><div class="rlh"><div><span class="help">${esc(ST.rlist ? ST.rlist.file + ' · read ' + String(ST.rlist.at).slice(0, 10) : 'built in · the SAP team’s Tender Resource List')} · ${all.length.toLocaleString('en-US')} codes · names the material groups ${REG ? 'in the Excel files' : 'in Coding'} and the reports</span></div><span class="sp"></span><input type="search" aria-label="Search the Resource List" data-rlq="1" value="${esc(RLV.q)}" placeholder="Search…  code or name"><button data-rl="read" title="Read a newer Resource List from your SAP team (.xlsx)">Read a newer list…</button>${ST.rlist ? '<button data-rl="reset" title="Back to the list built into the tool">Back to the built-in list</button>' : ''}</div>
  <div class="rlf">${fams.map(([k, l, n]) => `<button data-rlf="${k}" aria-pressed="${!q && RLV.fam === k}" class="${!q && RLV.fam === k ? 'on' : ''}">${l}<small>${n.toLocaleString('en-US')}</small></button>`).join('')}${q ? `<span class="help">${rows.length.toLocaleString('en-US')} found for “${esc(RLV.q)}”</span>` : RLV.fam !== 'M' ? '<span class="help">reference only – not used for grouping (your Subcontractor, Labour and Plant groups stay as they are)</span>' : ''}</div>
  <div class="rlw"><table class="rlt"><thead><tr><th>Code</th><th>Name</th><th>Unit</th>${q || RLV.fam === 'M' ? '<th class="n">Items in register</th>' : ''}</tr></thead><tbody>${
    rows
      .slice(0, 2500)
      .map(([c, v]) => {
        const l = lvl(c),
          u = use.get(c) || 0;
        return `<tr class="l${l}"><td style="padding-left:${8 + 16 * l}px">${l < 3 ? `<b>${esc(c)}</b>` : esc(c)}</td><td dir="auto">${q ? `<small class="rlfam">${esc(rlFam(c))}</small> ` : ''}${esc(v[0])}</td><td>${esc(v[1] || '')}</td>${q || RLV.fam === 'M' ? `<td class="n">${u ? u.toLocaleString('en-US') : ''}</td>` : ''}</tr>`;
      })
      .join('') || '<tr><td colspan="4" class="help">Nothing matches.</td></tr>'
  }</tbody></table>${rows.length > 2500 ? `<div class="help">… ${(rows.length - 2500).toLocaleString('en-US')} more – search to narrow</div>` : ''}</div></div>`;
}
// read a newer list: the same layout (Level · Type · code · short description · long description · unit · group)
async function rlRead(f) {
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }),
      a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }),
      hi = a.findIndex((r) => r.some((x) => /short\s*dec?s?cription/i.test(String(x))));
    if (hi < 0) throw new Error('no "Short Description" column – is this the Resource List?');
    const H = a[hi].map((x) => String(x).trim()),
      cS = H.findIndex((x) => /short\s*dec?s?cription/i.test(x)),
      cL = H.findIndex((x) => /long\s*description/i.test(x)),
      cU = H.findIndex((x) => /^unit$/i.test(x)),
      cR = H.findIndex((x) => /^(resource|code|resource\s*code)$/i.test(x)),
      cC = cR >= 0 ? cR : cS - 1,
      d = {};
    a.slice(hi + 1).forEach((r) => {
      const c = String(r[cC] || '').trim();
      if (!/^[A-Z]{1,3}[0-9A-Z-]*$/.test(c) || d[c]) return;
      const n = String(r[cS] || r[cL] || '').trim(),
        u = cU >= 0 ? String(r[cU] || '').trim() : '';
      d[c] = u ? [n, u] : [n];
    });
    const n = Object.keys(d).length;
    if (n < 50) throw new Error('only ' + n + ' codes found');
    ST.rlist = { file: f.name, at: new Date().toISOString(), d };
    rlApply();
    persist();
    logIt('Resource List read: ' + f.name + ' – ' + n + ' codes', 1);
    render();
    toast('Resource List: ' + n.toLocaleString('en-US') + ' codes – the material group names follow it');
  } catch (e) {
    toast('Could not read ' + f.name + ': ' + e.message);
  }
}
$('rlist').addEventListener('click', (e) => {
  const f = e.target.closest('[data-rlf]');
  if (f) {
    RLV.fam = f.dataset.rlf;
    RLV.q = '';
    renderRL();
    return;
  }
  const b = e.target.closest('[data-rl]');
  if (!b) return;
  if (b.dataset.rl === 'read') {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = '.xlsx,.xls';
    i.onchange = () => i.files[0] && rlRead(i.files[0]);
    i.click();
  } else if (b.dataset.rl === 'reset' && confirm('Go back to the Resource List built into the tool? The list you read is dropped.')) {
    ST.rlist = null;
    rlApply();
    persist();
    render();
  }
});
$('rlist').addEventListener('input', (e) => {
  if (!e.target.matches('[data-rlq]')) return;
  RLV.q = e.target.value;
  clearTimeout(RLV.tm);
  RLV.tm = setTimeout(() => {
    renderRL();
    const x = $('rlist').querySelector('[data-rlq]');
    x.focus();
    x.setSelectionRange(x.value.length, x.value.length);
  }, 250);
});
globalThis.__RL = { list: rlList, apply: rlApply, V: RLV, names: () => META.grpNames };
