// =====================================================================================  the live Excel register (steps preview only)
// Owner, 16 Dec 2026: the Excel register is the base people trust – live with formulas like the old tools. Change the cut date on
// Summary (B4) and every sheet follows; type a code on a Coding sheet and Lines / Expenses / WBS / Summary follow. The workbook is
// written by src/liveexport.js (Engine.liveBook); this part hands it the lines, the items and the tool's decisions as plain data.
// Only when SUI – the live Tool's export is unchanged. Read back: importCodes (Coding sheets, the Line columns, B4 = the cut date).
const LIVE_XL = SUI;
function liveData() {
  const MI = (lab) => {
      const [mn, yy] = lab.split('-');
      return (2000 + +yy) * 100 + MON.indexOf(mn) + 1;
    },
    perKey = PER.map((p, k) => (k === 0 ? 0 : k === NP - 1 ? 999999 : MI(p))),
    mk = (m) => (m === 0 ? 0 : m < 0 || m >= NP - 1 ? 999999 : perKey[m]),
    iso = (d) => (d ? String(d).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : '');
  const part = (b, bi, sheet) => ({
    name: bkName(b.id),
    sheet: sheet ? codingSheet(b.id) : null,
    cols: b.cols,
    qty: !!b.qty,
    names: bi === MATI,
    items: b.items.map((it) => ({
      k: it.k,
      vals: it.vals,
      pkg: it.pkg || '',
      mnl: it.mnl || '',
      ce: it.ce || '',
      inc: it.inc ?? 'Yes',
      code: itemCode(it),
      desc: itemDesc(it),
      // coded by its WBS: every line has its codes from a WBS rule (the Status stays Coded in Excel)
      wbsAll: it.n > 0 && it.nw === it.n,
      names: bi === MATI ? (it.names || []).map((x) => x[0]).join(' · ') : '',
    })),
  });
  const parts = BK.map((b, bi) => part(b, bi, true));
  // client deductions kept with revenue: their lines are in the CJI3 total, so they go on Lines (no Coding sheet while not counted)
  if (HASCD && BK.length <= CDI) parts.push(part(CDB, CDI, false));
  const lines = [];
  for (let i = 0; i < N; i++) {
    const b = L.b[i],
      it = BK[b].items[L.it[i]];
    let adj = 'In',
      kind = 'CJI3';
    if (UNS[i]) {
      const v = b === SUBI ? 'c' : 'o';
      adj = R.keyOnL(v, i, L.m[i] > 0 ? String(L.m[i]) : 'a') ? 'In' : 'Not added';
      kind = 'Not in CJI3';
    } else if (b === DEPI && R.depOffL(L.m[i] >= 0 ? String(L.m[i]) : 'a', it.k)) adj = 'Depreciation out';
    if (!UNS[i] && HASOWN && ownOn(i) && ST.own[it.k] > 0) kind = 'Owner material';
    lines.push({
      p: b,
      i: L.it[i],
      date: iso(L.d[i]),
      mk: mk(L.m[i]),
      amt: R.amt[i],
      sap: UNS[i] ? 0 : L.amt[i],
      vat: R.vin[i],
      qty: L.qty[i] || 0,
      ov: OVR[L.id[i]] || null,
      wc: WBC[i] || null,
      adj,
      kind,
      desc: S[L.desc[i]],
      name: S[L.name[i]],
      po: S[L.po[i]],
      sup: S[L.sup[i]],
      doc: S[L.doc[i]],
      ty: S[L.ty[i]],
      gl: S[L.ce[i]],
      gln: S[L.cen[i]],
      wbs: S[L.wbs[i]],
      id: L.id[i],
    });
  }
  if (HASCD) {
    const ix = new Map(CDB.items.map((it, ii) => [it.k, ii]));
    REV.forEach((x, j) => {
      if (x[3]) return;
      const gl = S[x[4]] || '',
        on = BK.length > CDI && R.cdOnL(x[1] >= 0 ? String(x[1]) : 'a', gl);
      lines.push({
        p: CDI,
        i: ix.get('CD:' + gl),
        date: iso(x[0]),
        mk: mk(x[1]),
        amt: x[2],
        sap: x[2],
        vat: 0,
        qty: 0,
        ov: null,
        wc: null,
        adj: on ? 'In' : 'With revenue',
        kind: 'Client deduction',
        desc: S[x[10]],
        name: '',
        po: '',
        sup: '',
        doc: S[x[8]],
        ty: S[x[7]],
        gl,
        gln: S[x[5]],
        wbs: S[x[6]],
        id: 'REV-' + (j + 1),
      });
    });
  }
  // PKG summary: the rows of the tool's report (its groups); the amounts become formulas
  const PD = psData(),
    blank = (v) => (/^\(no (MNL|cost element)\)$/.test(v) ? '' : v),
    dRow = (code, r, s2) => ({
      code,
      name: psName(code, r, s2),
      mnl: [...r.m].map(([m, mv]) => ({
        k: blank(m),
        ces: [...mv.m].map(([ce, cv]) => ({ k: blank(ce), name: ceName(cv, ce, code) })),
      })),
    }),
    iRow = (ce, r, s2) => ({ ce: blank(ce), name: psName(ce, r, s2), mnl: [...r.m.keys()].map(blank) });
  const ps = {
    direct: PD.cfg.direct.map((g) => ({
      n: g.n,
      rows: g.c.filter((c) => PD.rows.has('D|' + c)).map((c) => dRow(c, PD.rows.get('D|' + c), 'D')),
    })),
    dirOther: [...PD.rows].filter(([k]) => k.startsWith('U|')).map(([k, r]) => dRow(k.slice(2), r, 'U')),
    indirect: PD.cfg.indirect.map((g) => ({
      n: g.n,
      rows: g.c.filter((c) => PD.rows.has('I|' + c)).map((c) => iRow(c, PD.rows.get('I|' + c), 'I')),
    })),
    indOther: [...PD.rows].filter(([k]) => k.startsWith('J|')).map(([k, r]) => iRow(k.slice(2), r, 'J')),
  };
  // the drop-down lists of the Coding sheets: the codes in use (and the PKG names you gave)
  const used = { pkg: new Set(), mnl: new Set(), ce: new Set() };
  parts.forEach((p) => p.items.forEach((it) => ['pkg', 'mnl', 'ce'].forEach((f) => it[f] && used[f].add(String(it[f])))));
  Object.values(OVR).forEach((o) => ['pkg', 'mnl', 'ce'].forEach((f) => o[f] && used[f].add(String(o[f]))));
  Object.keys(psPk()).forEach((c) => used.pkg.add(c));
  const srt = (s) => [...s].sort((a, b) => a.localeCompare(b));
  return {
    project: META.project,
    ver: '__VER__',
    exported: new Date().toLocaleString(),
    cut: ST.cut,
    cuts: CUTS,
    vat: ST.vat + (ST.vat === 'Include VAT before date' ? ' ' + ST.vatFrom : ''),
    periods: PER.map((lab, k) => ({ lab, key: perKey[k] })),
    cost: META.cost,
    tool: {
      toDate: R.toDate,
      thisM: R.thisM,
      pend: R.pend,
      excl: R.excl,
      diff: R.diff,
      dupes: META.dupes || 0,
      unclassified: META.unclassified || 0,
      typed: [...R.hand].reduce((s, v) => s + v, 0),
    },
    parts,
    lines,
    wbsNames: META.wbsNames || {},
    ps,
    lists: { pkg: srt(used.pkg).map((c) => [c, pkgLabel(c)]), mnl: srt(used.mnl), ce: srt(used.ce) },
  };
}
// the live workbook (its sheets first); the export adds the value sheets – the trail – after them
const liveBook = () => Engine.liveBook(ExcelJS, liveData());
// for the checks (test/run.js 9b): the cut dates, the CJI3 cost, a recompute at another cut, the names
globalThis.__XL = { cuts: () => CUTS, cost: () => META.cost, compute: () => compute(), codingSheet, pkgLabel };
