// =====================================================================================  start
$('hsub').textContent = META.project;
$('hsub').parentNode.title = `CJI3 ${META.cji3} · ${N.toLocaleString('en-US')} lines · built ${META.built}`;
restore();
ST.tab = 'sum';
if (REG) {
  // back to the same place after a rebuild; a new register opens on Split
  const was = sessionStorage.getItem('crTab');
  ST.tab = sessionStorage.getItem('crJob') ? 'tsplit' : was || 'tfiles';
}
ST.next = true;
if (ST.bk < 0) ST.bk = 0;
const NRULE = applyCRules(true);
if (NRULE) {
  setDirty(DIRTY + 1);
  persist();
  setTimeout(() => toast(NRULE + ' new item' + (NRULE > 1 ? 's' : '') + ' coded by your coding rules'), 600);
}
$('cut').value = ST.cut;
$('vat').value = ST.vat;
$('vatFrom').value = ST.vatFrom;
$('vatFrom').style.display = ST.vat === 'Include VAT before date' ? '' : 'none';
compute();
render();
{
  const ch = indPresetChanges();
  if (ch.length) {
    const d0 = DIRTY;
    AS.boot = true;
    change(ch, 'Indirect presets (SAP GL → indirect code)');
    AS.boot = false;
    setDirty(d0);
    persist();
    render();
    // a first open stays quiet: the fill is in the Changes log (Ctrl+Z undoes it)
  }
}
{
  const ch = [];
  BK.forEach((b) =>
    b.items.forEach((it) =>
      CODEF.forEach((f) => {
        const v = it[f];
        if (typeof v === 'string' && v && canon(f, v) !== v) ch.push({ t: 'item', bi: it.bi, ii: it.ii, f, v: canon(f, v) });
      })
    )
  ); // codes typed in lowercase before: in capitals once
  const ix = new Map();
  L.id.forEach((id, i) => ix.set(String(id), i));
  Object.entries(OVR).forEach(([id, o]) =>
    ['pkg', 'mnl', 'ce'].forEach((f) => {
      const v = o && o[f];
      if (typeof v === 'string' && v && canon(f, v) !== v && ix.has(id)) ch.push({ t: 'line', i: ix.get(id), f, v: canon(f, v) });
    })
  );
  canonCfg();
  if (ch.length) {
    const d0 = DIRTY;
    AS.boot = true;
    change(ch, 'Codes in capitals (e.g. sf-02 → SF-02)');
    AS.boot = false;
    setDirty(d0);
    persist();
    render();
    // quiet: in the Changes log
  }
}
asStart();
(async () => {
  let pend = null;
  try {
    pend = await idbGet('pendImport');
    if (pend) await idbSet('pendImport', null);
  } catch (e) {
    /* nothing waiting */
  }
  if (!pend || !pend.length) return;
  const said = [];
  for (const p of pend) said.push(await importCodes(new File([p.data], p.name)));
  if (said.length > 1) toast('Last reports read – ' + said.join(' · '));
})();
if (sessionStorage.getItem('crJob')) {
  sessionStorage.removeItem('crJob');
  if (!REG) setTimeout(() => jobOpen(true), 400); // the Cost Register opens on its steps instead
}
$('bNew').onclick = () => {
  if (REG) {
    if (!confirm(`Start another project?\n\nThis browser keeps one register: creating the new one replaces ${META.project}. Download the Cost Register of ${META.project} first.`))
      return;
    picked.length = 0;
  }
  DBF.db = null;
  DBF.h = null;
  DBF.pendH = null;
  DBF.skip = false;
  showStart(true);
}; // a new project: its own data file
$('bHelp').onclick = () => {
  GUIDE_OFF = !GUIDE_OFF;
  toast(GUIDE_OFF ? 'Coding guide hidden' : 'Coding guide on – it shows on the Coding page');
  try {
    localStorage.setItem('crt:guideOff', GUIDE_OFF ? '1' : '0');
  } catch (e) {
    /* none */
  }
  if (!GUIDE_OFF && ST.tab !== 'cod') {
    ST.tab = 'cod';
    render();
  } else renderGuide();
};
}
