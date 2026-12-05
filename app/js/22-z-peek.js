// =====================================================================================  Drill-down pop-up (v5.27, owner: "every drill down is a pop-up")
// A click on a link inside a page (a table, a card, the side drawer, the footer) that takes you to another page opens that page
// framed as a pop-up: the real page – its filters, line text, coding and Undo – with ‹ (one level back, Esc) and ✕ (back to where
// you started) on top. Where you were (the page, its filters, the scroll, the row) is kept and restored; the row lights up.
// "Open as a page" keeps the page and leaves a "‹ Back to …" button in the command bar. A click on the menu or the top tabs
// is normal navigation and ends the pop-up.
const PEEK = { stack: [], click: null, last: null, back: null, busy: 0, row: '', rowWhat: '' };
// the fields that say where you are (never the data: codes, rules, the uns / depreciation picks … stay as they are)
const PEEK_K = [
  'tab',
  'bk',
  'sub',
  'unsView',
  'next',
  'xpLF',
  'xpPage',
  'xbk',
  'glMode',
  'monM',
  'pkView',
  'sumBk',
  'xsm',
  'xsT',
  'xsF',
  'xsC',
  'xsrc',
  'xpMode',
  'xpView',
  'glw',
  'psTab',
  'bcaP',
  'bprogP',
  'bpk',
  'bgrp',
  'adjK0',
  'adjAll',
];
const peekSnap = () => Object.fromEntries(PEEK_K.map((k) => [k, ST[k]]));
const peekKey = (s) =>
  JSON.stringify([
    s.tab,
    s.bk,
    s.sub,
    s.unsView,
    s.xpPage,
    s.xpLF ? [s.xpLF.b, s.xpLF.ii, s.xpLF.po, s.xpLF.codes] : 0,
    s.xbk,
    s.monM,
    s.adjK0,
    s.bpk,
    s.psTab,
  ]);
const peekTitle = () => (($('hpage') && $('hpage').textContent) || '').trim() || 'page';
// every element in the pages that is scrolled, by id (the table, a report)
const peekScrolls = () =>
  [...document.querySelectorAll('#pages [id], #pages .page.on')]
    .filter((e) => e.id && (e.scrollTop || e.scrollLeft))
    .map((e) => [e.id, e.scrollTop, e.scrollLeft]);
// where a click happened: the menus and the top bar are navigation, the rest of a page is content (a drill-down)
document.addEventListener(
  'click',
  (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('#peekbar')) return;
    const tr = t.closest('#tb tr[data-k]');
    if (tr) PEEK.row = tr.dataset.k;
    // the main menu and the top bar leave the pop-up; the page's own tabs, buttons and filters stay in it; a link in the page opens one
    const zone = t.closest('header.top, #nav, #mcs, #cmdbar')
      ? 'nav'
      : t.closest('#side, #phd .ptabs, #tools, #bkbar, .seg, select') || /^‹/.test(((t.closest('a, button') || t).textContent || '').trim())
        ? 'in' // a page's own "‹ Summary" link is a way back, not a drill-down
        : t.closest('#pages, #drawer, #sbar, #phd')
          ? 'content'
          : 'nav';
    if (tr) PEEK.rowWhat = ((tr.querySelector('td a.lk, td b') || tr).textContent || '').trim().slice(0, 40);
    else if (!t.closest('#drawer')) PEEK.row = PEEK.rowWhat = '';
    PEEK.click = {
      t: Date.now(),
      zone,
      row: tr ? tr.dataset.k : t.closest('#drawer') ? PEEK.row : '',
      sc: peekScrolls(),
      title: peekTitle(),
      what: tr ? PEEK.rowWhat : t.closest('#drawer') ? PEEK.rowWhat || '' : t.textContent.trim().slice(0, 40),
    };
  },
  true
);
{
  const draw = render;
  // eslint-disable-next-line no-global-assign
  render = function () {
    if (!PEEK.busy) {
      const now = peekSnap(),
        c = PEEK.click;
      if (PEEK.last && c && Date.now() - c.t < 2000 && peekKey(now) !== peekKey(PEEK.last)) {
        if (c.zone === 'content') {
          PEEK.stack.push({ nav: PEEK.last, sc: c.sc, row: c.row, title: c.title, what: c.what });
          PEEK.back = null;
        } else if (c.zone === 'nav') PEEK.stack = [];
        PEEK.click = null;
      }
      PEEK.last = now;
    }
    draw.apply(this, arguments);
    peekUI();
  };
}
// back to a place you were: the page, its scroll and the row (lit for 3 s)
function peekGo(s) {
  PEEK.busy = 1;
  PEEK_K.forEach((k) => (ST[k] = s.nav[k]));
  sel.clear();
  $('drawer').classList.remove('open');
  render();
  PEEK.last = peekSnap();
  PEEK.busy = 0;
  requestAnimationFrame(() => {
    s.sc.forEach(([id, t, l]) => {
      const e = document.getElementById(id);
      if (e) {
        e.scrollTop = t;
        e.scrollLeft = l;
      }
    });
    // the table draws in parts: look for the row a few times
    let n = 0;
    const lit = () => {
      const r = s.row && document.querySelector(`#tb tr[data-k="${CSS.escape(s.row)}"]`);
      if (!r) return s.row && ++n < 15 && setTimeout(lit, 100);
      const w = $('wrap'),
        rb = r.getBoundingClientRect(),
        wb = w.getBoundingClientRect();
      if (rb.top < wb.top + 30 || rb.bottom > wb.bottom) r.scrollIntoView({ block: 'center' });
      PEEK.hl = { k: s.row, until: Date.now() + 3000 };
      peekHl();
    };
    lit();
  });
}
// the row you came back to, lit for 3 s – a style rule, so a redraw of the table keeps it
function peekHl() {
  const h = PEEK.hl;
  let st = $('peekhlS');
  if (!h) return st && st.remove();
  if (!st) {
    st = document.createElement('style');
    st.id = 'peekhlS';
    document.head.appendChild(st);
  }
  st.textContent = `#tb tr[data-k="${CSS.escape(h.k)}"] td{background:#FFF3C4!important}`;
  clearTimeout(PEEK.hlT);
  PEEK.hlT = setTimeout(
    () => {
      PEEK.hl = null;
      peekHl();
    },
    Math.max(0, h.until - Date.now())
  );
}
function peekStep() {
  const s = PEEK.stack.pop();
  if (s) peekGo(s);
}
function peekClose() {
  const s = PEEK.stack[0];
  PEEK.stack = [];
  if (s) peekGo(s);
}
function peekUI() {
  const on = PEEK.stack.length > 0;
  document.body.classList.toggle('peek', on);
  let b = $('peekbar');
  if (on) {
    if (!b) {
      b = document.createElement('div');
      b.id = 'peekbar';
      b.setAttribute('role', 'navigation');
      b.setAttribute('aria-label', 'Drill-down');
      $('phd').before(b);
    }
    const crumbs = PEEK.stack.map(
      (s, i) => `<a class="lk" data-peek="${i}" title="Back to ${esc(s.title)}">${esc(s.title)}${s.what ? ' · ' + esc(s.what) : ''}</a>`
    );
    b.innerHTML = `<button data-peek="back" title="One level back (Esc)" aria-label="One level back">‹</button><span class="pkc">${crumbs.join(' › ')} › <b>${esc(peekTitle())}</b></span><span class="sp"></span><button data-peek="undo" title="Undo (Ctrl+Z)"${undo.length ? '' : ' disabled'}>↶ Undo</button><button data-peek="page" title="Keep this page – a ‹ Back button stays in the command bar">⤢ Open as a page</button><button data-peek="close" title="Back to ${esc(PEEK.stack[0].title)}">✕ Close</button>`;
  } else if (b) b.remove();
  let k = $('peekback');
  if (PEEK.back && !on) {
    if (!k) {
      k = document.createElement('button');
      k.id = 'peekback';
      $('cmdbar').insertBefore(k, $('cmdbar').querySelector('.sp'));
    }
    k.textContent = '‹ Back to ' + PEEK.back.title + (PEEK.back.what ? ' · ' + PEEK.back.what : '');
  } else if (k) k.remove();
}
document.addEventListener('click', (e) => {
  const k = e.target.closest('#peekback');
  if (k) {
    const s = PEEK.back;
    PEEK.back = null;
    if (s) peekGo(s);
    return;
  }
  const b = e.target.closest('#peekbar [data-peek]');
  if (!b) return;
  const a = b.dataset.peek;
  if (a === 'back') peekStep();
  else if (a === 'close') peekClose();
  else if (a === 'undo') $('bUndo').click();
  else if (a === 'page') {
    PEEK.back = PEEK.stack[0];
    PEEK.stack = [];
    peekUI();
  } else {
    // a crumb: back to that level
    const i = +a,
      s = PEEK.stack[i];
    PEEK.stack = PEEK.stack.slice(0, i);
    peekGo(s);
  }
});
// Esc: one level back (unless a box, the drawer or a menu is open – they close first)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !PEEK.stack.length) return;
  if (
    $('drawer').classList.contains('open') ||
    e.target.closest('input, select, textarea') ||
    document.querySelector('.fpop:not([hidden]), #asm')
  )
    return;
  e.preventDefault();
  peekStep();
});
globalThis.__PEEK = PEEK;
