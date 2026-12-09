// =====================================================================================  pick list under a PKG / cost element box
// your codes with their names: type to filter, ↑ ↓ to choose, Enter or a click takes it. A new code can still be typed.
const PKL = { t: null, rows: [], hi: -1, el: null };
const pklHide = () => {
  if (PKL.el) PKL.el.hidden = true;
  PKL.t = null;
  PKL.hi = -1;
};
function pklRows(t) {
  const f = t.dataset.f,
    tr = t.closest('tr'),
    r = tr && tr.dataset.k ? rowOf(tr) : null,
    sg = t.dataset.sug || '',
    q = t.value.trim().toUpperCase();
  let all = [];
  const bud = typeof budPick === 'function' ? budPick() : null; // the cost report read in Budget: its PKGs and resources come first
  if (f === 'pkg') {
    all = (R.pkgs || []).map((c) => [
      c,
      isIndPkg(c)
        ? 'Indirect cost (G&A, site, equipment, fleet, house rent)'
        : pkgLabel(c) || (bud && bud.pkgOf(c) ? (budName(bud.pkgOf(c)) || '') + ' (' + bud.pkgOf(c) + ')' : ''),
      '',
      bud && bud.pkgOf(c) ? 'b' : '',
    ]);
    if (bud) for (const [c, n] of bud.pkgs) if (!all.some((x) => x[0] === c)) all.push([c, n, '', 'b']);
  } else {
    let pkg = '',
      mnl = '';
    if (r && r.it) {
      const o = r.i !== undefined ? lnO(r.i) : null;
      pkg = (o && o.pkg !== undefined ? o.pkg : r.it.pkg) || (r.i === undefined ? (sugOf(r.it) || {}).pkg : '') || '';
      mnl = (o && o.mnl !== undefined ? o.mnl : r.it.mnl) || '';
    }
    const bp = bud && pkg ? bud.pkgOf(pkg) : '';
    if (bp) {
      // the budget resources of the PKG (of the row's MNL when it has one), then your other codes of the PKG – not in the budget
      const rs = bud.res(bp, mnl);
      all = rs.map((x) => [x.ce, x.n + ' · ' + x.g + ' · BAC ' + fmtM(x.bac), '', 'b']);
      const x = ceCodes(pkg);
      x.list.forEach((c) => {
        if (!rs.some((y) => y.ce === c)) all.push([c, ceLabel(x.p, c), '', 'n']);
      });
    } else if (pkg) {
      const x = ceCodes(pkg);
      all = x.list.map((c) => [c, ceLabel(x.p, c)]);
    } else all = ceAll().map((x) => [x.c, ceLabel(x.p, x.c), x.p]);
  }
  const hit = (c, n) => (!q ? 2 : c.toUpperCase().startsWith(q) ? 2 : (c + ' ' + (n || '')).toUpperCase().includes(q) ? 1 : 0);
  const rows = all
    .map(([c, n, p, b]) => ({ c, n: n || '', p: p || '', b: b || '', h: hit(c, n), sg: !q && c === sg }))
    .filter((x) => x.h)
    .sort((a, b) => b.sg - a.sg || b.h - a.h || (a.b === 'b' ? 0 : 1) - (b.b === 'b' ? 0 : 1));
  if (!q && sg && !rows.some((x) => x.sg)) rows.unshift({ c: sg, n: '', h: 2, sg: true });
  // why the suggestion (5.39): the item it copies, shown under the suggested code
  const why = sg && r && r.it && r.i === undefined ? (sugOf(r.it) || {}).why || '' : '';
  rows.forEach((x) => x.sg && (x.why = why));
  return rows;
}
function pklShow(t) {
  const rows = pklRows(t);
  PKL.t = t;
  PKL.rows = rows;
  if (PKL.hi >= rows.length) PKL.hi = -1;
  if (!PKL.el) {
    PKL.el = document.createElement('div');
    PKL.el.id = 'pkl';
    document.body.appendChild(PKL.el);
    PKL.el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const d = e.target.closest('[data-i]');
      if (d && PKL.t) pklTake(PKL.rows[+d.dataset.i]);
    });
  }
  if (!rows.length && t.value.trim()) {
    PKL.el.hidden = true;
    return;
  }
  if (!rows.length) {
    // no code yet: say what typing does (5.39)
    PKL.el.innerHTML = `<div class="ft">${t.dataset.f === 'pkg' ? 'no PKG in this project yet – type a new code (e.g. 01); it goes to PKG names' : 'no cost element yet – type one'}</div>`;
    PKL.el.hidden = false;
    const rc = t.getBoundingClientRect();
    PKL.el.style.left = Math.max(4, rc.left) + 'px';
    PKL.el.style.top = rc.bottom + 3 + 'px';
    return;
  }
  PKL.el.innerHTML =
    rows
      .map(
        (x, i) =>
          `<div data-i="${i}" class="${i === PKL.hi || (PKL.hi < 0 && x.sg) ? 'on' : ''}"><b>${esc(x.c)}</b><span dir="auto">${esc(x.n) || '<i>no name yet</i>'}</span>${x.b === 'b' ? '<em class="bdg">budget</em>' : x.b === 'n' ? '<em class="nbd">not in budget</em>' : ''}${x.sg ? '<em>suggested ↵</em>' : x.p ? `<em class="pk">${esc(x.p)}</em>` : ''}${x.why ? `<small class="why">${esc(x.why)}</small>` : ''}</div>`
      )
      .join('') +
    `<div class="ft">${t.dataset.f === 'pkg' ? 'your PKG list' + (rows.some((x) => x.b) ? ' · <em class="bdg">budget</em> = a PKG of the cost report' : '') : rows.some((x) => x.b === 'b') ? 'the budget resources of this PKG first – pick one so the cost lands on its budget' : rows.some((x) => x.p) ? 'no PKG on this row yet – picking a cost element fills its PKG too' : 'cost elements of this PKG'} · type to filter · ↑ ↓ to choose</div>`;
  PKL.el.hidden = false;
  const rc = t.getBoundingClientRect(),
    h = PKL.el.offsetHeight,
    w = PKL.el.offsetWidth;
  PKL.el.style.left = Math.max(4, Math.min(rc.left, innerWidth - w - 8)) + 'px';
  PKL.el.style.top = (rc.bottom + h + 6 > innerHeight && rc.top - h - 4 > 0 ? rc.top - h - 4 : rc.bottom + 3) + 'px';
  const on = PKL.el.querySelector('.on');
  if (on && PKL.hi >= 0) on.scrollIntoView({ block: 'nearest' });
}
// take a code from the list: save it (with its PKG when the row has none), then go on to the next empty box of the row, or the same box of the next row
function pklTake(x) {
  const t = PKL.t;
  if (!t) return;
  const f = t.dataset.f,
    tr = t.closest('tr'),
    k = tr && tr.dataset.k,
    r = k ? rowOf(tr) : null,
    ix = [...document.querySelectorAll(`#tb input[data-f="${f}"]`)].indexOf(t);
  pklHide();
  const noPkg = r && x.p && !(r.i !== undefined ? (lnO(r.i) && lnO(r.i).pkg !== undefined ? lnO(r.i).pkg : r.it.pkg) : r.it.pkg);
  if (noPkg) {
    globalThis.__codeSet = true; // the box keeps the code, not the letters typed to find it (5.423)
    change(
      r.i !== undefined
        ? [lineCh(r.i, 'pkg', x.p), lineCh(r.i, 'ce', x.c)]
        : [
            { t: 'item', bi: r.it.bi, ii: r.it.ii, f: 'pkg', v: x.p },
            { t: 'item', bi: r.it.bi, ii: r.it.ii, f: 'ce', v: x.c },
          ],
      'PKG ' + x.p + ' · cost element ' + x.c + ' · ' + itemCode(r.it)
    );
  } else {
    t.value = x.c;
    t.dispatchEvent(new Event('change', { bubbles: true }));
  }
  globalThis.__pklQuiet = true;
  setTimeout(() => {
    const row = k && document.querySelector(`#tb tr[data-k="${k}"]`),
      nx =
        (row && [...row.querySelectorAll('input[data-f]')].find((y) => !y.value.trim())) ||
        [...document.querySelectorAll(`#tb input[data-f="${f}"]`)][row ? ix + 1 : ix];
    if (nx) {
      nx.focus();
      nx.select();
    }
    globalThis.__pklQuiet = false;
  }, 0);
}
const pklIs = (t) => !!(t && t.matches && t.matches('#tb input[data-f="pkg"], #tb input[data-f="ce"]'));
// the list opens on a click in the box, on typing or on ↓ – not when Enter / Esc / Tab moves the focus on (5.43, workflow tester)
let pklPtr = 0;
document.addEventListener('pointerdown', () => (pklPtr = performance.now()), true);
document.addEventListener('focusin', (e) => {
  if (globalThis.__pklQuiet) globalThis.__pklQuiet = false;
  if (pklIs(e.target) && performance.now() - pklPtr < 600) {
    PKL.hi = -1;
    pklShow(e.target);
  }
});
document.addEventListener('focusout', (e) => {
  if (e.target === PKL.t) pklHide();
});
document.addEventListener('input', (e) => {
  if (pklIs(e.target)) {
    PKL.hi = -1;
    pklShow(e.target);
  }
});
document.addEventListener(
  'keydown',
  (e) => {
    const t = e.target;
    if (!pklIs(t)) return;
    if (e.key === 'Escape') {
      t.value = t.defaultValue; // Esc: drop what you half-typed – the box shows its saved code (or the grey suggestion) again (5.424)
      pklHide();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      if (PKL.t !== t || PKL.el.hidden) {
        PKL.hi = -1;
        pklShow(t);
      }
      const n = PKL.rows.length;
      if (!n) return;
      PKL.hi = e.key === 'ArrowDown' ? (PKL.hi + 1) % n : (PKL.hi <= 0 ? n : PKL.hi) - 1;
      pklShow(t);
      return;
    }
    if (e.key === 'Enter' && PKL.t === t && PKL.hi >= 0 && PKL.rows[PKL.hi]) {
      e.preventDefault();
      e.stopPropagation();
      pklTake(PKL.rows[PKL.hi]);
    }
  },
  true
);
$('wrap').addEventListener('scroll', pklHide);
