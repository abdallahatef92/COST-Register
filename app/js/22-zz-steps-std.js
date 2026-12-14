// =====================================================================================  steps preview: the UI standard (test/ui-standard.md)
// Owner, 12 Dec 2026, after the first consistency audit: one table look, one colour per bucket, one name per thing.
// Only when SUI – the live Tool and its Excel export are unchanged. The names are set on screen after each drawing; when the
// preview becomes the Tool, these words move into the source strings.
if (SUI) {
  // Month: the coding ways with the Code names and colours (Previous report · By hand · To code)
  const mp = Object.fromEntries(MON_P.map((x) => [x[0], x]));
  Object.assign(mp.old, { 1: 'Previous report', 2: '#4F46E5' });
  Object.assign(mp.newc, { 1: 'Coded this month', 2: '#16A34A' });
  Object.assign(mp.hand, { 1: 'By hand – lines', 2: '#DB2777' });
  Object.assign(mp.new, { 1: 'To code – new this month', 2: '#F59E0B' });
  Object.assign(mp.back, { 1: 'To code – older', 2: '#D97706' });
  // the 5 parts of Split and the Files cards: the colour of their main bucket, as on Summary
  STP_PARTS.forEach((p) => {
    const i = p.b.map((n) => BK.findIndex((b) => b.id === n)).find((x) => x >= 0) ?? -1; // the part's first-named bucket
    if (i >= 0) p.c = bkColor(i);
  });
  // one table look: light-grey header, GL list bands neutral (red = errors, gold = the cut month only)
  const st = document.createElement('style');
  st.textContent = `#mainrow table th,#peek table th{background:#F3F5F8!important;color:#374151!important;border-color:#D9DEE7!important}
.mrglg tr.gh td{background:#E8ECF3!important;color:#1F2937!important}
body.peek #dtabs,body.peek #stpw,body.peek #bUndo,body.peek #bRedo,body.peek #cmdNav{display:none!important}
#phd .kp > .stdkh{display:none!important}.stdneg{color:#b42318!important}
.phd .r1{flex-wrap:wrap;row-gap:4px}
.phd .r1>span:not(.kp){display:none}
.phd .r1 .kp{margin:0 0 0 6px;gap:0;flex-wrap:wrap}
.phd .r1 .kp>div{display:flex;gap:5px;align-items:baseline;padding:0 10px;border-left:1px solid #E5E7EB}
.phd .r1 .kp div span{display:inline;font-size:12px}
.phd .r1 .kp b{font-size:15px}
#stpw{display:flex;flex-wrap:wrap;align-items:flex-end;column-gap:14px}
#stpw>.stabs:first-child{flex:none;margin-right:0}
#stpw>.stphb{flex:1;min-width:220px;margin:0 18px 6px 0}
#stpw>.stabs.l3{flex-basis:100%}
#tools .sgrp{margin:0 6px;white-space:nowrap}
#tools .sgrp select{max-width:160px}
#codmiss:not(.stdshow){display:none!important}
.stdchip{border:0;border-radius:12px;padding:3px 10px;font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer;background:#FEE2E2;color:#B42318}
.stdchip.ok{background:#DCFCE7;color:#166534}
#tools .stdxi{min-width:32px;padding:4px 8px}
#stpfb{display:none}
body.stpfocus #phrow,body.stpfocus #dtabs,body.stpfocus #stpw{display:none!important}
body.stpfocus #stpfb{display:flex;align-items:center;gap:10px;min-height:36px;padding:0 18px;background:#14254A;color:#fff;font-size:13px}
#stpfb select{border:0;border-radius:4px;padding:2px 6px;font-weight:700;font-size:13px}
#stpfb .way{background:#16A34A;color:#fff}
#stpfb .fg{color:#CBD5E1;white-space:nowrap}#stpfb .fg b{color:#fff}
#stpfb button{background:none;color:#fff;border:1px solid #fff;border-radius:4px;padding:2px 10px;cursor:pointer}
#bFocus{white-space:nowrap}
/* Excel-like rows (owner, 13 Dec 2026): 22 px rows, 12.5 px font, code boxes look like cells */
#tbl,#tbl td,#tbl th{font-size:12.5px}
#tb tr:not(.sp)>td{height:22px!important;max-height:22px;padding-top:0!important;padding-bottom:0!important;line-height:20px!important;white-space:nowrap;overflow:hidden}
#tb tr:not(.sp){height:22px!important}
#tb td input:not([type=checkbox]),#tb td select{height:20px!important;min-height:0!important;padding:0 4px!important;font-size:12.5px!important;line-height:18px!important;border:1px solid transparent!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}
#tb td input:not([type=checkbox]):hover{border-color:#C9D3E3!important}
#tb td input:not([type=checkbox]):focus{border:2px solid #217346!important;background:#fff!important;outline:none}
#tb td input[type=checkbox]{width:13px;height:13px;margin:0}
#tb td span,#tb td b,#tb td i,#tb td em{line-height:16px}
#tb td .pill,#tb td [class*=pill],#tb td .chip,#tb td .u{padding-top:0!important;padding-bottom:0!important}
#th th{height:24px!important;padding-top:2px!important;padding-bottom:2px!important;font-size:12px}
#pages table:not(#tbl) td{padding-top:3px;padding-bottom:3px}
body.stpfocus #sbar{display:none!important}
#tools #cnt .tie{display:none}
#tools #q{width:170px}
#tools .ts{display:none}
#bClr.clr:not(.on){display:none!important}
.stdxb{display:flex;justify-content:flex-end;margin:4px 0}
.stdxb button,#tools button[data-stdx]{font-size:12px}
th .stdfv{cursor:pointer;color:#6b7280;padding:0 3px;font-weight:400}
th .stdfv.on{color:#2f5597;font-weight:800}
.stdfm{position:fixed;z-index:9999;background:#fff;border:1px solid #D9DEE7;box-shadow:0 6px 18px rgba(0,0,0,.15);padding:6px;max-height:320px;overflow:auto;font-size:12px;min-width:180px}
.stdfm label{display:block;white-space:nowrap;padding:1px 2px}
.stdfm .b{display:flex;gap:6px;margin-bottom:4px}`;
  document.head.appendChild(st);
  // one name per thing (whole words only; Arabic and SAP texts never match)
  const NAMES = [
    [/\bNot coded yet\b/g, 'To code'],
    [/\bnot coded yet\b/g, 'to code'],
    [/\bNot coded\b/g, 'To code'],
    [/\bFrom earlier coding\b/g, 'Previous report'],
    [/\bHand-coded lines\b/g, 'By hand – lines'],
    [/\bHand-coded\b/g, 'By hand'],
    [/\bUnclassified lines\b/gi, 'Unmapped lines'],
    [/\bLines with no bucket\b/g, 'Unmapped lines'],
    [/\bLabour\b/g, 'Labor'],
    [/\bFleet \/ transportation\b/g, 'Fleet'],
    [/\bFleet \/ transport\b/g, 'Fleet'],
    [/\bEquipment \/ fuel\b/g, 'Equipment'],
    [/\bSubcontractor deductions\b/g, 'Sub. deductions'],
    [/\bSub deductions\b/g, 'Sub. deductions'],
    [/\b[Nn]ot in CJI3 yet\b/g, 'Pending'],
    [/\b[Nn]ot yet in CJI3\b/g, 'pending'],
    [/\bTaken out\b/g, 'Left out'],
    [/\bData adjustment\b/g, 'Adjust'],
    [/\bCoding rules\b/g, 'Unique list'],
    [/\bCoding\b/g, 'Code'],
    [/\bCut off Date\b/gi, 'Cut date'],
    [/\bEGP\b/g, 'LE'],
    [/\bExport this page\b/g, 'Export this table'],
    [/\bClient-Deductions\b/g, 'Client deductions'],
    [/\bUnclassified\b/g, 'Unmapped'],
    [/\bOwner-supplied material\b/g, 'Owner material'],
    [/\bCount as cost\b/g, 'Add'],
    [/\bWaiting\b/g, 'Pending'],
    [/\btyped over\b/g, 'coded by hand'],
    [/\bhand-coded\b/g, 'by hand'],
    [/\btaken out of the cost\b/g, 'left out of the cost'],
    [/\bTAKEN OUT\b/g, 'LEFT OUT'],
    [/\bthe backlog\b/g, 'the older ones to code'],
    [/\bExclude all\b/g, 'Leave out all'],
    [/\bCount all\b/g, 'Add all'],
    [/\bcut-off date\b/gi, 'cut date'],
    [/\bUpdate SAP files\b/g, 'Upload files'],
  ];
  const fix = (t) => NAMES.reduce((s, [re, to]) => s.replace(re, to), t);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT']);
  function stdWalk(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !SKIP.has(n.parentElement.tagName) && !n.parentElement.isContentEditable ? 1 : 2),
    });
    for (let n; (n = w.nextNode()); ) {
      const v = n.nodeValue;
      if (!/[A-Za-z]/.test(v)) continue;
      // the totals row: one name
      if (/^\s*(TOTAL|Total)\s*$/.test(v) && n.parentElement.closest('td,th')) {
        n.nodeValue = 'Σ Total';
        continue;
      }
      const f = fix(v);
      if (f !== v) n.nodeValue = f;
    }
    root.querySelectorAll('[title]').forEach((e) => {
      const v = e.getAttribute('title'),
        f = fix(v);
      if (f !== v) e.setAttribute('title', f);
    });
  }
  // ---- one table standard on every table (audit 2): dates · negatives · ▾ filter · Export this table
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const vis = (e) => !!(e && e.offsetParent);
  // the text of a cell as a person reads it: the pieces apart (not glued), no ▾ ⓘ or +/− fold marks
  const leafTxt = (el) => {
    const a = [],
      w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) {
      if (n.parentElement.closest('.tg, svg, option, script, style')) continue;
      const t = n.nodeValue.trim();
      if (t) a.push(t);
    }
    return a.join(' ').replace(/[▾ⓘ]/g, '').replace(/\s+/g, ' ').trim();
  };
  const cellTxt = (td) => {
    const i = td.querySelector('input:not([type=checkbox]),select');
    if (i) return i.tagName === 'SELECT' ? (i.selectedOptions[0] ? i.selectedOptions[0].textContent.trim() : i.value) : i.value;
    const t = leafTxt(td);
    if (t) return t;
    const c = td.querySelector('input[type=checkbox]');
    return c && c.checked ? '✓' : '';
  };
  function stdCells(root) {
    // one text in the cell (maybe inside a <b> or <span>): a date or a negative number
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) {
      // inside any text (cards, notes, date ranges): ISO dates read as 3 May 2026, a minus is a real minus sign
      const pe = n.parentElement;
      if (pe && !SKIP.has(pe.tagName) && /\d/.test(n.nodeValue)) {
        const f = n.nodeValue
          .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (x, y, m, d) => (+m >= 1 && +m <= 12 ? +d + ' ' + MN[+m - 1] + ' ' + y : x))
          .replace(/(^|[\s(:·=+])-(\d)/g, '$1−$2');
        if (f !== n.nodeValue) n.nodeValue = f;
      }
      const v = n.nodeValue.trim();
      if (!v || !/^[-−\d]/.test(v)) continue;
      const td = n.parentElement && n.parentElement.closest('td');
      if (!td || td.textContent.trim() !== v) continue;
      let m;
      if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v))) n.nodeValue = +m[3] + ' ' + MN[+m[2] - 1] + ' ' + m[1];
      else if (/^-\d[\d,]*(\.\d+)?[KM%]?$/.test(v)) {
        n.nodeValue = n.nodeValue.replace('-', '−');
        td.classList.add('stdneg');
      } else if (/^−\d/.test(v)) td.classList.add('stdneg');
    }
  }
  // the table's own rows to Excel – the whole filtered list for the main table (not only the rows drawn on screen)
  async function stdExport(tbl) {
    const main = tbl.id === 'tbl';
    const hr = stdHead(tbl);
    let trs;
    if (main && R.disp) {
      const t = document.createElement('tbody');
      t.innerHTML = R.disp.map((f) => f()).join('');
      trs = [...t.children];
    } else trs = [...stdBody(tbl), ...tbl.querySelectorAll('tfoot tr')].filter((r) => r.style.display !== 'none');
    trs = trs.filter((r) => !r.classList.contains('sp'));
    const name = ((stpTitle()[0] || 'Table') + (tbl && tbl.dataset && tbl.dataset.ttk ? ttFltName(tbl.dataset.ttk) : '')).replace(
      /[\\/?*[\]:]/g,
      ' '
    ); // a filtered tree table says its filter (Division M03)
    const wb = new ExcelJS.Workbook(),
      ws = wb.addWorksheet(name.slice(0, 31));
    // a cell as Excel wants it: real numbers (1.2M, 45%, (300), −12 too), codes with a leading 0 stay text
    const num = (v) => {
      const s = v
        .replace(/^−/, '-')
        .replace(/,/g, '')
        .replace(/^\((.+)\)$/, '-$1')
        .trim();
      const m = /^(-?\d+(?:\.\d+)?)\s?([KM%])?$/.exec(s);
      if (!m || /^-?0\d/.test(s) || m[1].replace(/\D/g, '').length > 15) return null;
      const x = +m[1];
      return m[2] === '%'
        ? { v: x / 100, f: '0.0%' }
        : m[2] === 'M'
          ? { v: x * 1e6, f: '#,##0.0,,"M"' }
          : m[2] === 'K'
            ? { v: x * 1e3, f: '#,##0.0,"K"' }
            : { v: x, f: Number.isInteger(x) ? '#,##0;[Red]-#,##0' : '#,##0.00;[Red]-#,##0.00' };
    };
    const spread = (r) => {
      const a = [];
      [...r.children].forEach((td) => {
        a.push(td);
        for (let k = 1; k < (td.colSpan || 1); k++) a.push(null);
      });
      return a;
    };
    const head = hr ? spread(hr).map((td) => (td ? cellTxt(td) : '')) : [];
    const nc = head.length;
    if (nc) ws.addRow(head).font = { bold: true };
    const sums = head.map(() => 0),
      kinds = head.map(() => new Set());
    let hasTot = false;
    trs.forEach((r) => {
      const cells = spread(r),
        grp = r.classList.contains('grp') || (nc && r.children.length < nc && cells.length === nc),
        row = ws.addRow([]);
      const first = cells.map((td) => (td ? cellTxt(td) : '')).find((x) => x) || '';
      const tot = /^Σ|^Total\b|^TOTAL\b/.test(first);
      if (tot) hasTot = true;
      cells.forEach((td, j) => {
        if (!td) return;
        const v = cellTxt(td),
          x = num(v),
          c = row.getCell(j + 1);
        if (x) {
          c.value = x.v;
          c.numFmt = x.f;
          if (!grp && !tot) {
            sums[j] += x.v;
            kinds[j].add(x.f);
          }
        } else {
          c.value = fix(v); // the screen's names in the file too
          if (v && !/^[–—-]$/.test(v) && !grp && !tot) kinds[j].add('t');
        }
      });
      if (grp || tot) row.font = { bold: true };
    });
    // Σ Total under a table that has none: only plain amounts (not %, rates, quantities or row numbers)
    const SKIPC = /^#|%|rate|qty|quantity|average|avg|latest|share|vs\b|year|trend|range|status/i,
      AMT =
        /amount|cost|to date|pending|in the cost|^AC$|budget|forecast|revenue|^[A-Z][a-z]{2}-\d{2}$|opening|left out|added|cji3|difference/i;
    const sumCols = head.map(
      (h, j) => AMT.test(h) && !SKIPC.test(h) && kinds[j].size && [...kinds[j]].every((k) => k.startsWith('#,##0')) && j > 0
    );
    // not on Files: its rows are different SAP reports – adding their amounts means nothing
    if (!hasTot && trs.length > 1 && sumCols.some(Boolean) && modNow().k !== 'data') {
      const row = ws.addRow([]);
      const lab = head.findIndex((h, j) => !sumCols[j] && j < sumCols.indexOf(true));
      row.getCell((lab < 0 ? 0 : lab) + 1).value = 'Σ Total';
      sumCols.forEach((on, j) => {
        if (!on) return;
        const c = row.getCell(j + 1);
        c.value = Math.round(sums[j] * 100) / 100;
        c.numFmt = '#,##0;[Red]-#,##0';
      });
      row.font = { bold: true };
      row.border = { top: { style: 'thin' } };
    }
    ws.columns.forEach((c, j) => {
      let w = String(head[j] || '').length;
      c.eachCell({ includeEmpty: false }, (x) => {
        if (typeof x.value === 'string') w = Math.max(w, Math.min(x.value.length, 48));
      });
      c.width = Math.max(10, Math.min(50, w + 2));
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    dl(
      new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `${META.project}_${name.replace(/[^\w.-]+/g, '_')}_${stamp()}.xlsx`
    );
  }
  const hasX = (box) =>
    [...box.querySelectorAll('button')].some(
      (b) => /Export this table/.test(b.textContent + (b.getAttribute('aria-label') || '')) && vis(b)
    );
  const XB = '<button data-stdx title="This table as shown on screen, as an Excel file">⇩ Export this table</button>';
  // ▾ filter on a table that has none: tick the values to keep; Σ / total rows always stay
  const STDF = {};
  const tKey = (tbl, k) => (stpTitle()[0] || '') + '|' + k;
  function stdApply(tbl) {
    const f = STDF[tbl.dataset.stdk] || {},
      n = stdHead(tbl).children.length;
    stdBody(tbl).forEach((r) => {
      const c = r.children,
        t0 = c[0] ? c[0].textContent : '';
      // Σ / total rows and group heads (fewer cells than the header) always stay
      const keep = /Σ|Total/.test(t0) || c.length !== n || Object.entries(f).every(([j, set]) => !c[j] || set.has(cellTxt(c[j])));
      r.style.display = keep ? '' : 'none';
    });
    tbl.querySelectorAll('th .stdfv').forEach((v) => v.classList.toggle('on', !!f[v.dataset.j]));
  }
  const stdHead = (tbl) => {
    const h = [...tbl.querySelectorAll('thead tr')].pop();
    if (h) return h;
    const f = tbl.querySelector('tr');
    return f && f.children.length > 1 && [...f.children].every((c) => c.tagName === 'TH') ? f : null;
  };
  const stdBody = (tbl) => {
    const h = stdHead(tbl);
    return [...tbl.querySelectorAll('tbody tr')].filter((r) => r !== h);
  };
  // ---- compact page head on every step (owner 12 Dec 2026, option A): one title line, one toolbar row
  // the head stays one line: when the figures do not fit, hide the least needed first – a zero that is not a warning,
  // then Difference to CJI3 (always in the footer), then from the end; at least 2 stay. Hidden ones keep their place.
  function stdFitKp() {
    const r1 = document.querySelector('#phd .r1'),
      kp = r1 && r1.querySelector(':scope > .kp'),
      h2 = r1 && r1.querySelector('h2');
    if (!kp || !h2 || !vis(kp)) return;
    const fs = [...kp.children];
    fs.forEach((f) => f.classList.remove('stdkh'));
    const fits = () =>
      Math.abs(kp.getBoundingClientRect().top - h2.getBoundingClientRect().top) < 12 && kp.scrollWidth <= kp.clientWidth + 1;
    if (fits()) return;
    const val = (f) => (f.querySelector('b') || f).textContent.trim();
    const order = [
      ...fs.filter((f, i) => i && /^0$|^0\.00$/.test(val(f)) && !f.querySelector('b.w, b.r, b.bad')),
      ...fs.filter((f) => /Difference to CJI3/.test(f.textContent)),
      ...fs.slice().reverse(),
    ];
    for (const f of order) {
      if (fits() || fs.filter((x) => !x.classList.contains('stdkh')).length <= 2) break;
      f.classList.add('stdkh');
    }
  }
  addEventListener('resize', () => SUI && requestAnimationFrame(stdFitKp));
  function stdCompact() {
    const r1 = document.querySelector('#phd .r1'),
      kp = document.querySelector('#phd > .kp');
    if (r1 && kp) r1.appendChild(kp);
    stdFitKp();
    const tl = $('tools');
    // the Group picker of a bucket: into the table's toolbar
    const g = document.querySelector('#phd .sgrp, #mcs .sgrp, #tabs .sgrp');
    if (g && tl && vis(tl)) {
      const q = $('q');
      q ? q.before(g) : tl.appendChild(g);
    }
    if (tl) {
      // Export this table as an icon in the main toolbar
      tl.querySelectorAll('[data-stdx], #bXpX').forEach((b) => {
        if (b.classList.contains('stdxi')) return;
        b.classList.add('stdxi');
        b.textContent = '⇩';
        b.title = 'Export this table – ' + (b.title || 'as an Excel file');
        b.setAttribute('aria-label', 'Export this table');
      });
      // the "still to code" banner: a chip; a click shows the full banner
      const cm = $('codmiss');
      let ch = tl.querySelector('.stdchip');
      if (cm && !cm.hidden && cm.textContent.trim()) {
        if (!ch) {
          ch = document.createElement('button');
          ch.className = 'stdchip';
          const c = $('cnt');
          c ? c.before(ch) : tl.appendChild(ch);
        }
        const b = cm.querySelector('b'),
          t = cm.textContent.replace(/\s+/g, ' ').trim(),
          ok = cm.classList.contains('ok');
        ch.classList.toggle('ok', ok);
        const v =
          (ok ? '✓ ' : '⚠ ') +
          (b ? b.textContent.trim() : t.slice(0, 40)).replace(/ items? still to code/, ' to code') +
          (cm.classList.contains('stdshow') ? ' ▴' : ' ▾');
        if (ch.textContent !== v) ch.textContent = v;
        ch.title = t;
      } else if (ch) ch.remove();
    }
    stdFocusBar();
  }
  // ---- Focus (owner, option B): on Code everything above the table folds into one line
  function stdFocusBar() {
    const onCod = SUI && ST.tab !== 'more' && modNow().k === 'cod';
    let fb = $('bFocus');
    if (onCod && !fb && $('cmdbar')) {
      fb = document.createElement('button');
      fb.id = 'bFocus';
      fb.title = 'Fold everything above the table into one line – more rows to code (Esc to come back)';
      fb.textContent = '⤢ Focus';
      $('bUndo').before(fb);
    } else if (!onCod && fb) fb.remove();
    if (!onCod) document.body.classList.remove('stpfocus');
    let bar = $('stpfb');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'stpfb';
      ($('stpw') || $('dtabs')).after(bar);
    }
    if (!document.body.classList.contains('stpfocus')) return;
    const bks = [...document.querySelectorAll('#dtabs [data-mgo]:not(.lk)')],
      ways = [...document.querySelectorAll('#stpw [data-stpw]')],
      txt = (e) =>
        [...e.childNodes]
          .map((n) => n.textContent.trim())
          .filter(Boolean)
          .join(' '),
      figs = [...document.querySelectorAll('#phd .kp > div')]
        .map((d) => `<span class="fg">${esc(txt(d.querySelector('span')))} <b>${esc(txt(d.querySelector('b')))}</b></span>`)
        .join('');
    const html =
      `<b>Code</b>›<select data-fbk aria-label="Bucket">${bks.map((b, i) => `<option value="${i}" ${b.classList.contains('on') ? 'selected' : ''}>${esc(txt(b))}</option>`).join('')}</select>›` +
      `<select data-fwy class="way" aria-label="Way to code">${ways.map((b, i) => `<option value="${i}" ${b.classList.contains('on') ? 'selected' : ''} ${b.disabled ? 'disabled' : ''}>${esc(txt(b))}</option>`).join('')}</select>` +
      figs +
      `<span style="flex:1"></span><button data-fu title="Undo (Ctrl+Z)">↶</button><button data-fr title="Redo (Ctrl+Y)">↷</button><button data-fx title="Show the tabs and figures again (Esc)">⤡ Exit focus</button>`;
    if (bar.dataset.h !== html) {
      bar.dataset.h = html;
      bar.innerHTML = html;
    }
  }
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('#stpfb [data-fbk]')) [...document.querySelectorAll('#dtabs [data-mgo]:not(.lk)')][+t.value].click();
    else if (t.matches('#stpfb [data-fwy]')) [...document.querySelectorAll('#stpw [data-stpw]')][+t.value].click();
  });
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      document.body.classList.contains('stpfocus') &&
      !document.body.classList.contains('peek') &&
      !e.target.closest('input,select,textarea')
    ) {
      document.body.classList.remove('stpfocus');
      stdCompact();
    }
  });
  // ---- paste a block from Excel into the code boxes (owner, 13 Dec 2026: work like Excel)
  // lines fill down the rows as listed; tab-separated columns fill across (PKG · MNL · Cost el.); one Undo for the lot
  document.addEventListener(
    'paste',
    (e) => {
      const t = e.target;
      if (!t.matches || !t.matches('#tb input[data-f]')) return;
      const txt = (e.clipboardData || window.clipboardData).getData('text') || '';
      const lines = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
      if (lines.length < 2 && !lines[0].includes('\t')) return; // one value: a normal paste
      e.preventDefault();
      const tr = t.closest('tr.it'),
        r0 = tr && rowOf(tr);
      if (!r0) return;
      const fs = [...tr.querySelectorAll('input[data-f]')].map((i) => i.dataset.f),
        f0 = fs.indexOf(t.dataset.f),
        k0 = R.rows.findIndex((r) => selKey(r) === selKey(r0)),
        rows = R.rows.slice(k0).filter((r) => r.it || r.i !== undefined),
        ch = [];
      lines.forEach((ln, j) => {
        const r = rows[j];
        if (!r) return;
        ln.split('\t').forEach((v, c) => {
          const f = fs[f0 + c];
          v = v.trim();
          if (!f || !v) return;
          ch.push(r.i !== undefined ? { t: 'line', i: r.i, f, v } : { t: 'item', bi: r.it.bi, ii: r.it.ii, f, v });
        });
      });
      if (!ch.length) return;
      const n = Math.min(lines.length, rows.length);
      change(ch, 'Pasted from Excel · ' + n + ' rows');
      toast(
        n +
          ' rows pasted from Excel' +
          (lines.length > rows.length ? ' (' + (lines.length - rows.length) + ' more lines than rows – left out)' : '') +
          ' · Ctrl+Z to undo'
      );
    },
    true
  );
  function stdTables() {
    const pg = $('pages');
    if (!pg) return;
    // the main list: an Export this table in its toolbar when it has none
    const tl = $('tools'),
      w = $('wrap');
    if (vis(w) && tl && vis(tl) && !hasX(tl) && !tl.querySelector('[data-stdx]')) {
      const r = tl.querySelector('.rgt') || tl;
      r.insertAdjacentHTML('beforeend', XB);
    }
    [...pg.querySelectorAll('table'), ...[...document.querySelectorAll('#peek table')]].forEach((tbl, k) => {
      if (tbl.id === 'tbl' || !vis(tbl) || tbl.closest('#sum .sc, .tmcard, table.tt')) return; // team cards: short lists · tt: its own
      const body = stdBody(tbl);
      if (body.length < 5) return;
      // Export this table, when the page has none for it
      const box = tbl.closest('#pages > *') || pg; // the whole page: one Export this table per table
      if (!tbl.dataset.stdxd && !hasX(box)) {
        tbl.dataset.stdxd = 1;
        tbl.insertAdjacentHTML('beforebegin', '<div class="stdxb">' + XB + '</div>');
      }
      // ▾ filter, only on a plain table (one header cell per column) that has no filter of its own
      const hr = stdHead(tbl);
      if (!hr || tbl.dataset.stdk || /▾/.test(hr.textContent) || hr.querySelector('input,select')) return;
      const n = hr.children.length;
      if ([...hr.children].some((th) => th.colSpan > 1) || !body.some((r) => r.children.length === n)) return;
      tbl.dataset.stdk = tKey(tbl, k);
      [...hr.children].forEach((th, j) =>
        th.insertAdjacentHTML('beforeend', `<span class="stdfv" data-j="${j}" title="Filter this column">▾</span>`)
      );
      if (STDF[tbl.dataset.stdk]) stdApply(tbl);
    });
  }
  // a header word wider than its column (a ▾ added, a short name like Share): widen that column to fit, once per draw
  function stdFitHeads() {
    document.querySelectorAll('#pages table').forEach((tbl) => {
      if (!vis(tbl)) return;
      const cols = [...tbl.querySelectorAll(':scope > colgroup > col')];
      if (!cols.length) return;
      // the header rows (thead, or the first rows made only of th) laid on a grid – rowspan / colspan aware
      const hrs = tbl.tHead ? [...tbl.tHead.rows] : [];
      if (!hrs.length)
        for (const r of tbl.rows) {
          if (r.children.length && [...r.children].every((c) => c.tagName === 'TH')) hrs.push(r);
          else break;
        }
      const taken = [];
      let grow = 0;
      hrs.forEach((r, ri) => {
        let j = 0;
        [...r.children].forEach((th) => {
          while (taken[ri] && taken[ri][j]) j++;
          const cs = th.colSpan || 1,
            rs = th.rowSpan || 1;
          for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) (taken[ri + a] = taken[ri + a] || [])[j + b] = 1;
          const over = th.scrollWidth - th.clientWidth;
          if (cs === 1 && over > 2 && th.textContent.trim() && cols[j]) {
            cols[j].style.width = Math.ceil((parseFloat(cols[j].style.width) || th.clientWidth) + over + 8) + 'px';
            grow += over + 8;
          }
          j += cs;
        });
      });
      if (!grow || !tbl.style.width) return;
      // the table keeps its width: the widest column gives the room
      const ws = cols.map((c) => parseFloat(c.style.width) || 0),
        k = ws.indexOf(Math.max(...ws));
      if (ws[k] - grow > 160) cols[k].style.width = ws[k] - Math.ceil(grow) + 'px';
      else tbl.style.width = parseFloat(tbl.style.width) + Math.ceil(grow) + 'px';
    });
  }
  function stdMenu(v) {
    document.querySelectorAll('.stdfm').forEach((m) => m.remove());
    const tbl = v.closest('table'),
      j = +v.dataset.j,
      key = tbl.dataset.stdk,
      f = (STDF[key] = STDF[key] || {});
    const vals = [
      ...new Set(
        [...tbl.querySelectorAll('tbody tr')].map((r) => (r.children[j] ? cellTxt(r.children[j]) : '')).filter((x) => !/^Σ/.test(x))
      ),
    ].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const m = document.createElement('div');
    m.className = 'stdfm';
    m.innerHTML =
      '<div class="b"><button data-a="all">All</button><button data-a="none">None</button><span style="flex:1"></span><button data-a="x">✕</button></div>' +
      vals
        .map(
          (x) => `<label><input type="checkbox" ${!f[j] || f[j].has(x) ? 'checked' : ''} value="${esc(x)}"> ${esc(x) || '(blank)'}</label>`
        )
        .join('');
    const r = v.getBoundingClientRect();
    m.style.left = Math.min(r.left, innerWidth - 220) + 'px';
    m.style.top = r.bottom + 2 + 'px';
    document.body.appendChild(m);
    const upd = () => {
      const on = [...m.querySelectorAll('input')].filter((i) => i.checked).map((i) => i.value);
      if (on.length === vals.length) delete f[j];
      else f[j] = new Set(on);
      stdApply(tbl);
    };
    m.addEventListener('change', upd);
    m.addEventListener('click', (e) => {
      const a = e.target.dataset && e.target.dataset.a;
      if (a === 'x') return m.remove();
      if (a) {
        m.querySelectorAll('input').forEach((i) => (i.checked = a === 'all'));
        upd();
      }
    });
  }
  document.addEventListener(
    'click',
    (e) => {
      const v = e.target.closest('th .stdfv');
      if (v) {
        e.stopPropagation();
        e.preventDefault();
        stdMenu(v);
        return;
      }
      if (!e.target.closest('.stdfm')) document.querySelectorAll('.stdfm').forEach((m) => m.remove());
      const ch = e.target.closest('.stdchip');
      if (ch) {
        e.stopPropagation();
        $('codmiss').classList.toggle('stdshow');
        stdCompact();
        return;
      }
      const fo = e.target.closest('#bFocus, #stpfb [data-fx]');
      if (fo) {
        e.stopPropagation();
        document.body.classList.toggle('stpfocus');
        stdCompact();
        return;
      }
      if (e.target.closest('#stpfb [data-fu]')) return $('bUndo').click();
      if (e.target.closest('#stpfb [data-fr]')) return $('bRedo').click();
      const x = e.target.closest('[data-stdx]');
      if (x) {
        e.stopPropagation();
        const bar = x.closest('.stdxb');
        const nx = bar && bar.nextElementSibling;
        stdExport(nx ? (nx.tagName === 'TABLE' ? nx : nx.querySelector('table')) : $('tbl')); // a table in a scroll box too
        return;
      }
      // a report page whose Export this table had no exporter: the table as shown
      if (e.target.closest('#bXpX') && !['xpm', 'sub', 'own', 'adjl', 'uns'].includes(ST.tab)) {
        e.stopPropagation();
        stdExport($('tbl'));
      }
    },
    true
  );
  let pend = false;
  const obs = new MutationObserver(() => {
    if (pend) return;
    pend = true;
    requestAnimationFrame(() => {
      pend = false;
      obs.disconnect();
      stdWalk(document.body);
      stdCells(document.body);
      stdTables();
      stdFitHeads();
      stdCompact();
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}
