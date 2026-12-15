// =====================================================================================  Drill-down pop-up (v5.27, owner: "every drill down is a pop-up")
// A click on a link inside a page (a table, a card, the side drawer, the footer) that takes you to another page opens that page
// framed as a pop-up: the real page – its filters, line text, coding and Undo – with ‹ (one level back, Esc) and ✕ (back to where
// you started) on top. Where you were (the page, its filters, the scroll, the row) is kept and restored; the row lights up and keeps
// a mark until your next click. The menu behind the pop-up shows where you came from.
// "Full page" keeps the page and leaves a "‹ Back to …" button in the command bar (until your next move in the menu).
// A click on the menu or the top tabs is normal navigation and ends the pop-up.
const PEEK = { stack: [], click: null, last: null, back: null, busy: 0, row: '', rowWhat: '', n: 0 };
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
// which page: only the fields that page reads (the bucket on a report does not make it another page)
const peekKey = (s) => {
  const t = s.tab;
  return JSON.stringify([
    t,
    t === 'cod' || t === 'lines' || t === 'sub' ? s.bk : 0,
    t === 'sub' ? s.sub : 0,
    t === 'uns' ? s.unsView : 0,
    t === 'xpm' ? [s.xpPage, s.xpLF ? [s.xpLF.b, s.xpLF.ii, s.xpLF.po, s.xpLF.codes] : 0, s.xbk] : 0,
    t === 'mon' ? s.monM : 0,
    t === 'adjl' ? s.adjK0 : 0,
    s.bpk,
    s.psTab,
  ]);
};
// the name of the page open now: the lines of one item say which item, how many lines and how much
const peekTitle = (long) => {
  const LF = ST.tab === 'xpm' && xpPage() === 'lines' && ST.xpLF;
  if (LF) {
    const code = String(LF.label || '').split(' · ')[0];
    if (!long) return 'Lines of ' + code;
    const rs = (R.rows || []).filter((r) => r && r.i !== undefined);
    return `Lines of ${code} · ${rs.length.toLocaleString('en-US')} line${rs.length === 1 ? '' : 's'} · ${fmt(r2(rs.reduce((t, r) => t + L.amt[r.i], 0)))}`;
  }
  if (ST.tab === 'cod' || ST.tab === 'lines') return 'Coding · ' + (ST.bk < 0 || !BK[ST.bk] ? 'All buckets' : BK[ST.bk].id);
  return (($('hpage') && $('hpage').textContent) || '').trim() || 'page';
};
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
    // the mark on the row you came back to goes at your next click
    if (PEEK.hl && PEEK.hl.mark) {
      PEEK.hl = null;
      peekHl();
    }
    const tr = t.closest('#tb tr[data-k]');
    if (tr) PEEK.row = tr.dataset.k;
    // the main menu and the top bar leave the pop-up; the page's own tabs, buttons and filters stay in it; a link in the page opens one
    const zone = t.closest('header.top, #nav, #mcs, #cmdbar, #stpw, .calm') // steps preview: the cycle card and Code's ways are navigation
      ? 'nav'
      : t.closest('#side, #phd .ptabs, #tools, #bkbar, .seg, select') || /^‹/.test(((t.closest('a, button') || t).textContent || '').trim())
        ? 'in' // a page's own "‹ Summary" link is a way back, not a drill-down
        : t.closest('#pages, #drawer, #sbar, #phd')
          ? 'content'
          : 'nav';
    // the crumb names what you clicked: the link in the row (an item, a PO …), else the row's first link
    const a = t.closest('a, button');
    if (tr) PEEK.rowWhat = (((a && tr.contains(a) && a) || tr.querySelector('td a.lk, td b') || tr).textContent || '').trim().slice(0, 40);
    else if (!t.closest('#drawer')) PEEK.row = PEEK.rowWhat = '';
    PEEK.click = {
      t: Date.now(),
      zone,
      row: tr ? tr.dataset.k : t.closest('#drawer') ? PEEK.row : '',
      sc: peekScrolls(),
      title: peekTitle(),
      what: tr || t.closest('#drawer') ? PEEK.rowWhat || '' : t.textContent.trim().slice(0, 40),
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
        } else if (c.zone === 'nav') {
          PEEK.stack = [];
          PEEK.back = null; // the "‹ Back to …" button goes with your next move in the menu
        }
        PEEK.click = null;
      }
      // back on a page you came from (a page's own "‹ month" link …): the pop-up levels above it close
      const at = PEEK.stack.findIndex((s) => peekKey(s.nav) === peekKey(now));
      if (at >= 0) PEEK.stack = PEEK.stack.slice(0, at);
    }
    draw.apply(this, arguments);
    if (!PEEK.busy) PEEK.last = peekSnap(); // where you are, as the page has drawn it (a page sets its own month, bucket …)
    peekMenu();
    peekUI();
  };
}
// behind the pop-up the menu and the top tabs show where you came from (owner: "where did I last stop?")
function peekMenu() {
  if (!PEEK.stack.length) return;
  const o = PEEK.stack[0].nav,
    now = peekSnap(),
    cm = CURMOD,
    lm = { ...LASTM },
    bc = ['modcod', 'modadj', 'moddata'].map((c) => document.body.classList.contains(c));
  PEEK_K.forEach((k) => (ST[k] = o[k]));
  try {
    renderMods();
  } finally {
    PEEK_K.forEach((k) => (ST[k] = now[k]));
    CURMOD = cm;
    Object.keys(LASTM).forEach((k) => delete LASTM[k]);
    Object.assign(LASTM, lm);
    ['modcod', 'modadj', 'moddata'].forEach((c, i) => document.body.classList.toggle(c, bc[i]));
  }
}
// back to a place you were: the page, its scroll and the row (lit for 3 s, then a mark until your next click)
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
      // the keyboard comes back to the row – after the table has drawn its last part (a redraw replaces the row)
      setTimeout(() => {
        const r1 = document.querySelector(`#tb tr[data-k="${CSS.escape(s.row)}"]`);
        if (!r1 || (document.activeElement && document.activeElement.closest && document.activeElement.closest('#peekbar, #drawer')))
          return;
        const f = r1.querySelector('a[href], button, input');
        if (f) f.focus({ preventScroll: true });
        else {
          r1.setAttribute('tabindex', '-1');
          r1.focus({ preventScroll: true });
        }
      }, 350);
    };
    lit();
  });
}
// the row you came back to: a style rule, so a redraw of the table keeps it – yellow for 3 s, then an orange mark on its left
function peekHl() {
  const h = PEEK.hl;
  let st = $('peekhlS');
  if (!h) return st && st.remove();
  if (!st) {
    st = document.createElement('style');
    st.id = 'peekhlS';
    document.head.appendChild(st);
  }
  const r = `#tb tr[data-k="${CSS.escape(h.k)}"]`;
  st.textContent =
    `${r} td:first-child{box-shadow:inset 4px 0 0 #D97706!important}` + (h.mark ? '' : `${r} td{background:#FFF3C4!important}`);
  clearTimeout(PEEK.hlT);
  if (!h.mark)
    PEEK.hlT = setTimeout(
      () => {
        h.mark = 1;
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
// one status line for screen readers, made once (a line made with its text is often not read)
const peekLive = () => {
  let s = $('peeklive');
  if (!s) {
    s = document.createElement('span');
    s.id = 'peeklive';
    s.className = 'sr';
    s.setAttribute('role', 'status');
    document.body.appendChild(s);
  }
  return s;
};
function peekUI() {
  const on = PEEK.stack.length > 0,
    grew = PEEK.stack.length > PEEK.n;
  PEEK.n = PEEK.stack.length;
  document.body.classList.toggle('peek', on);
  let b = $('peekbar');
  if (on) {
    if (!b) {
      b = document.createElement('div');
      b.id = 'peekbar';
      b.setAttribute('role', 'region');
      b.setAttribute('aria-label', 'Drill-down pop-up');
      $('phrow').before(b);
    }
    const o = PEEK.stack[0],
      crumbs = PEEK.stack.map(
        (s, i) =>
          `<button class="pkcb" data-peek="${i}" title="Back to ${esc(s.title)}">${esc(s.title)}${s.what && s.what !== s.title ? ' · ' + esc(s.what) : ''}</button>`
      );
    const html = `<button data-peek="back" title="One level back (Esc)" aria-label="One level back (Esc)">‹</button><span class="pkc">${crumbs.join('<i>›</i>')}<i>›</i><b>${esc(peekTitle(true))}</b></span><span class="pkhint">Esc = one level back</span><span class="sp"></span><button data-peek="undo" title="Undo (Ctrl+Z)"${undo.length ? '' : ' disabled'}>↶ Undo</button><button data-peek="page" title="Leave the pop-up and keep this page – a ‹ Back to ${esc(o.title)} button stays in the top bar">⤢ Full page</button><button data-peek="close" title="Back to ${esc(o.title)}">✕ Close</button>`;
    if (html !== PEEK.html) {
      const fk = document.activeElement && b.contains(document.activeElement) ? document.activeElement.dataset.peek : null;
      b.innerHTML = PEEK.html = html;
      if (fk) (b.querySelector(`[data-peek="${fk}"]`) || b).focus({ preventScroll: true });
    }
    // the side drawer opens under the bar, so ✕ / Undo / Full page stay in reach
    document.body.style.setProperty('--pkb', Math.round(b.getBoundingClientRect().bottom) + 'px');
    if (grew) {
      peekLive().textContent = `Pop-up: ${peekTitle(true)}. Esc or ‹ goes one level back, ✕ Close goes back to ${o.title}.`;
      b.querySelector('[data-peek="back"]').focus({ preventScroll: true });
    }
  } else if (b) {
    b.remove();
    PEEK.html = '';
  }
  let k = $('peekback');
  if (PEEK.back && !on) {
    if (!k) {
      k = document.createElement('button');
      k.id = 'peekback';
      $('cmdbar').insertBefore(k, $('cmdbar').querySelector('.sp'));
    }
    k.textContent = '‹ Back to ' + PEEK.back.title + (PEEK.back.what && PEEK.back.what !== PEEK.back.title ? ' · ' + PEEK.back.what : '');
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
    render(); // the menu shows this page again
  } else {
    // a crumb: back to that level
    const i = +a,
      s = PEEK.stack[i];
    PEEK.stack = PEEK.stack.slice(0, i);
    peekGo(s);
  }
});
// Esc: one level back. The drawer, a box or a menu that is open closes first (their own Esc), and only that.
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape' || !PEEK.stack.length) return;
    if (
      $('drawer').classList.contains('open') ||
      e.target.closest('input, select, textarea') ||
      document.querySelector('.fpop:not([hidden]), #asm, #pop.show')
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    peekStep();
  },
  true
);
globalThis.__PEEK = PEEK;
