// =====================================================================================  Glossary + click help (owner, 5.39)
// "?" in the top bar opens the words of the Tool in a side panel: search, each word in two lines. A header ⓘ on a table
// (PKG, MNL, Cost el. …) opens its word. PKG lists the PKGs of this project with their names.
const GLOSS = [
  // the Cost Register has no buckets on screen: a line goes to a file
  ...(REG
    ? []
    : [
        [
          'Bucket',
          'The kind of cost a CJI3 line belongs to (Material, Subcontractor, Labor, Equipment / fuel, Fleet / transport, G&A …). The mapping rules put every line in one bucket.',
          'Mapping › GL list',
        ],
      ]),
  [
    'PKG',
    'The package code of the cost report – the work the cost belongs to (01, 02 … or Indirect). Every item gets one in Coding.',
    'pkl',
  ],
  ['MNL', 'The resource type in the cost report: MAT material · SUB subcontractor · LAB labour · EQU equipment · OTHER.', ''],
  ['Cost element', 'The resource code inside a PKG (as in the cost report). With the PKG it puts the cost on its budget line.', ''],
  ['Item', 'One line to code in Coding: a material group, a subcontractor service, a PO … – it can hold many CJI3 lines.', ''],
  ['Cut date', 'The last day the register counts. Later postings wait for the next month. Set it in the gold CUT box.', ''],
  ['Last posting', 'The last posting date found in a SAP report – it should reach the cut date.', ''],
  ['Difference to CJI3', 'The register total minus the CJI3 total. It must be 0.00 – CJI3 is the single source of truth.', ''],
  ['CJI3', 'SAP actual cost line items of the project (T-code CJI3N, layout COST01). The total everything ties to.', 'last'],
  ['ZSCPRG01', 'Subcontractor invoices by date (layout SC BYDATE2): the detail behind the subcontractor cost and the PO register.', 'last'],
  [
    'ZSCD04',
    'Subcontractor deductions per invoice (layout SUBDED): retention, W/H tax, VAT, additional. Shown on the PO register – the cost does not change.',
    'last',
  ],
  ['Internal orders', 'ZINTC1 (layout ORDER COST): equipment, fuel, fleet and rent charged through internal orders.', 'last'],
  [
    'Orders not settled',
    'Internal-order charges (ZINTC1) not in CJI3 yet. In Data adjustment you decide to add them to the cost or not.',
    'uns:o',
  ],
  [
    'Pending subcontractor invoices',
    'Subcontractor invoices (ZSCPRG01) not in CJI3 yet, approved or not. In Data adjustment you decide to add them or not.',
    'uns:c',
  ],
  ['Material groups', 'MB52 (layout MB52-MAT G): the material group of each material – it names the material items in Coding.', 'last'],
  [
    'Data adjustment',
    'Cost that is not in CJI3 yet, or CJI3 cost to take out – each one is your decision, and the Excel file keeps it.',
    'adjl',
  ],
  [
    'Subcontractor deductions',
    'Deductions taken from the subcontractor invoices that are in CJI3 (GL credits). Coded by PO from ZSCD04.',
    '',
  ],
  ['Client deductions', 'Deductions on the client invoices. Kept with revenue unless you count them as cost in Data adjustment.', 'cdx'],
  [
    'Owner-supplied material',
    'Material the client gives with a quantity and no amount. Type a rate and qty × rate is added to the cost.',
    'own',
  ],
  ['Your rules', `Your own mapping rules: which ${REG ? 'file' : 'bucket'} and codes a CJI3 line gets (Mapping › Your rules).`, 'rules:y'],
  [
    'Coding rules',
    'Codes kept per material group or subcontractor service: every new item of that group gets them in the next builds.',
    '',
  ],
  ...(REG ? [] : [['PKG names', 'The name of every PKG code – from the cost report or typed by you.', 'pkl']]),
  ['Your changes', 'Every change you made, with date and time. It goes into the Excel file.', 'log'],
  ['Data file', 'The .db file on your computer that keeps the register, your codes and every update. No Save button.', 'more'],
  ['BAC', 'Budget at completion – the cost report budget of a PKG.', 'bsum'],
  ['EV', 'Earned value – the budget of the work done (progress × budget).', 'bsum'],
  ['AC', 'Actual cost to date – the coded cost of the register.', 'bsum'],
  ['ETC', 'Estimate to complete – the cost still to come.', 'bsum'],
  ['EAC', 'Estimate at completion = actual to date + ETC.', 'bsum'],
  ['VAC', 'Variance at completion = BAC − EAC. Below 0 = over budget.', 'bsum'],
  ['Status signs', '✓ done, ties · a number = items still open · ! needs your input. The same on every module.', ''],
];
if (REG) {
  const out = new Set(['Data file', 'BAC', 'EV', 'AC', 'ETC', 'EAC', 'VAC']);
  GLOSS.splice(
    0,
    GLOSS.length,
    ...GLOSS.filter(([t]) => !out.has(t)).map(([t, d, go]) => [
      t === 'Data adjustment' ? 'Add or take out' : t,
      d.replace(/Data adjustment/g, 'Add or take out'),
      go,
    ])
  );
}
const GLV = { q: '', open: '' };
const glKey = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
function glPkgs() {
  const ps = [...new Set([...(R.pkgs || []), ...Object.keys(psPk())])]
    .filter((p) => p && !isIndPkg(p))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!ps.length) return '<div class="glp">No PKG in this project yet – type one in Coding.</div>';
  return `<div class="glp"><b>The PKGs of ${esc(META.project || 'this project')}</b>${ps
    .slice(0, 60)
    .map((p) => `<div><span>${esc(p)}</span>${esc(pkgLabel(p)) || '<i>no name yet</i>'}</div>`)
    .join(
      ''
    )}${ps.length > 60 ? `<div><i>… ${ps.length - 60} more</i></div>` : ''}<div><span>Indirect</span>Indirect cost (G&amp;A, site, equipment, fleet, house rent)</div></div>`;
}
function renderGloss() {
  const m = $('gloss');
  if (!m || m.hidden) return;
  const q = GLV.q.trim().toLowerCase(),
    list = GLOSS.filter(([t, d]) => !q || (t + ' ' + d).toLowerCase().includes(q));
  m.innerHTML = `<div class="glh"><h2>Glossary</h2><button class="x" data-gl="x" title="Close (Esc)" aria-label="Close the glossary">✕</button></div>
    <input type="search" id="glq" placeholder="Search a word…" value="${esc(GLV.q)}" aria-label="Search the glossary">
    <div class="gll">${
      list
        .map(
          ([t, d, go]) =>
            `<div class="gle${glKey(t) === GLV.open ? ' on' : ''}" id="gl-${glKey(t)}"><b>${esc(t)}</b><p>${esc(d)}</p>${glKey(t) === 'pkg' ? glPkgs() : ''}${go && /^[a-z:]+$/.test(go) ? `<a class="lk" data-glgo="${esc(go)}">Open ›</a>` : ''}</div>`
        )
        .join('') || '<p class="help">No word found.</p>'
    }</div>`;
  const on = m.querySelector('.gle.on');
  if (on) on.scrollIntoView({ block: 'start' });
}
// keyboard (deep test 5.45): a side panel opened from a button or a link takes the focus – its search box, else its first
// button – and gives it back to that button or link when it closes (Esc or ✕)
const PFOC = new Map();
let pfLast = null,
  pfAt = 0; // the button or link just clicked (a link without href never gets the focus itself)
document.addEventListener(
  'click',
  (e) => {
    pfLast = e.target.closest && e.target.closest('a, button, [role="button"]');
    pfAt = performance.now();
  },
  true
);
function panelFocus(el, isOpen) {
  if (!el) return;
  new MutationObserver(() => {
    const open = isOpen(el),
      a = pfLast && performance.now() - pfAt < 800 && pfLast.isConnected && !el.contains(pfLast) ? pfLast : document.activeElement;
    if (open && !PFOC.has(el)) {
      PFOC.set(el, a);
      if (a && /^(A|BUTTON)$/.test(a.tagName) && !el.contains(a))
        setTimeout(() => {
          const f = el.querySelector('input[type=search]') || el.querySelector('button, a[href], [tabindex="0"]');
          if (f) f.focus({ preventScroll: true });
        }, 0);
    } else if (!open && PFOC.has(el)) {
      const o = PFOC.get(el);
      PFOC.delete(el);
      const f = document.activeElement;
      if (!(el.contains(f) || f === document.body)) return;
      if (o && o.isConnected && /^(A|BUTTON)$/.test(o.tagName)) {
        if (o.tagName === 'A' && !o.hasAttribute('href') && !o.hasAttribute('tabindex')) o.setAttribute('tabindex', '-1'); // so it can take the focus back
        o.focus({ preventScroll: true });
      } else if (el.contains(f)) f.blur(); // never leave the focus in a closed panel
    }
  }).observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
}
panelFocus($('drawer'), (x) => x.classList.contains('open'));
// open the glossary, on a word if given
function glOpen(word) {
  let m = $('gloss');
  if (!m) {
    m = document.createElement('div');
    m.id = 'gloss';
    m.className = 'gloss';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-label', 'Glossary');
    m.hidden = true;
    document.body.appendChild(m);
    panelFocus(m, (x) => !x.hidden);
  }
  if ($('mjob') && !$('mjob').hidden) jobOpen(false); // one side panel at a time
  GLV.open = word ? glKey(word) : '';
  if (word) GLV.q = '';
  m.hidden = false;
  renderGloss();
}
const glClose = () => $('gloss') && ($('gloss').hidden = true);
// a header ⓘ: its word in the glossary (PKG, MNL, Cost el. …)
const GLHDR = { pkg: 'PKG', mnl: 'MNL', ce: 'Cost element', cel: 'Cost element', 'cost el.': 'Cost element' };
document.addEventListener('click', (e) => {
  if (e.target.closest('#hHelp')) return $('gloss') && !$('gloss').hidden ? glClose() : glOpen();
  const b = e.target.closest('[data-gl], [data-glgo]');
  if (!b) return;
  if (b.dataset.gl === 'x') return glClose();
  const go = b.dataset.glgo;
  if (go) {
    glClose();
    CURMOD = '';
    if (go === 'last') return goSec('chk');
    modGo(go);
  }
});
// before the table sorts on a header click (capture)
document.addEventListener(
  'click',
  (e) => {
    const tip = e.target.closest('th .tip');
    if (!tip) return;
    const th = tip.closest('th'),
      l = (th.firstChild && th.firstChild.textContent ? th.firstChild.textContent : th.textContent).trim().toLowerCase(),
      w = GLHDR[l] || GLOSS.find(([t]) => t.toLowerCase() === l);
    if (!w) return;
    e.preventDefault();
    e.stopPropagation();
    glOpen(typeof w === 'string' ? w : w[0]);
  },
  true
);
document.addEventListener('input', (e) => {
  if (e.target.id !== 'glq') return;
  GLV.q = e.target.value;
  GLV.open = '';
  renderGloss();
  const q = $('glq');
  q.focus();
  q.setSelectionRange(q.value.length, q.value.length);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('gloss') && !$('gloss').hidden) glClose();
});
globalThis.__GL = { open: glOpen, close: glClose, words: () => GLOSS.map((x) => x[0]) }; // for the checks (test/run.js)
