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
body.peek #dtabs,body.peek #stpw,body.peek #bUndo,body.peek #bRedo,body.peek #cmdNav{display:none!important}`;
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
  let pend = false;
  const obs = new MutationObserver(() => {
    if (pend) return;
    pend = true;
    requestAnimationFrame(() => {
      pend = false;
      obs.disconnect();
      stdWalk(document.body);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}
