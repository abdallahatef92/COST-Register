// =====================================================================================  Indirect presets: SAP GL → PKG "Indirect" + indirect cost element (template codes); fills empty codes only
const IND_GL = {
  'SF-01': '30301100 30301200 30301500 30301400',
  'SF-02': '30301300',
  'SF-03': '30605900',
  'SE-03': '10020',
  'SE-11': '10019',
  'SP-01': '30602400',
  'SP-02': '30606000 30604500 30606100',
  'SP-09': '30601600 30602100 32000039',
  'SP-14': '30603300 32000045',
  'SP-15': '30602000 30604400 32000048 32000057 32000056',
  'SP-16': '30601200',
  'SP-17': '30603500 30605200 30604800',
  'SP-18': '30605600',
  'SP-19': '30602800 30601400',
  'SP-28': '30605100 31001600 32000055 30604300 30605700 32000085',
  'TR-01': '30103000 30302500 30101700 32000006 10028 10029',
  'TR-02': '30201400',
  'SE-12': '30605800',
  'SE-13': '30601900',
  'SE-16': '30602300',
  'SE-17': '30101900 30602600 30602200 30602500 30101800 32000008 10021',
  'SE-18': '30101310 30101320 30103200 30101300 32000003',
  'SE-19': '30101200 30601300 30101600',
  'SS-01': '30603600 30605500 30605400',
  'CO-01': '30605300',
  Sponsorship: '30701100 32000092 32000069 30604200 31201200 31301800 31001500 32000083 30606200 32000084 31001200 32000019',
};
// the list in use: yours (Mapping rules › GL list / Indirect, kept with your codes) or the built-in one
const indGl = () => ST.indgl || IND_GL;
let IND_MK = null,
  IND_MC = null;
const indMap = () => {
  const g = indGl();
  if (IND_MK !== g) {
    IND_MC = new Map();
    Object.entries(g).forEach(([c, gl]) =>
      String(gl)
        .split(' ')
        .filter(Boolean)
        .forEach((x) => IND_MC.set(x, c))
    );
    IND_MK = g;
  }
  return IND_MC;
};
// what a line is coded by: its ZINTC1 charge type (Generator Cost, Loader Cost …) when the list has it, else its SAP GL
const CHARGE_NAMES = {
  10019: 'Generator Cost',
  10020: 'Loader Cost',
  10021: 'Tractor Cost',
  10028: 'Microbus Rental',
  10029: 'Bus Rental',
};
const indKey = (i) => {
  const z = L.zce ? S[L.zce[i]] || '' : '';
  return /^\d{5}$/.test(z) && indMap().has(z) ? z : S[L.ce[i]] || '';
};
const IND_BK = ['G&A', 'Equipment / fuel', 'Fleet / transportation', 'House rent', 'Asset depreciation'];
const eqCode = (t) => {
  t = String(t || '').toLowerCase();
  return /loader|forklift|لودر|كلارك/.test(t)
    ? 'SE-03'
    : /generator|مولد/.test(t)
      ? 'SE-11'
      : /truck|trailer|تريلا|قلاب/.test(t)
        ? 'SE-07'
        : /crane|ونش|كرين/.test(t)
          ? 'SE-01'
          : /bobcat|بوبكات/.test(t)
            ? 'SE-05'
            : /compressor|vibrator|welding|كمبروسر|هزاز|لحام/.test(t)
              ? 'SE-08'
              : 'SE-17';
};
// the indirect code an item gets: from the SAP GL that carries most of its cost (equipment orders by their name)
function indPreset(it) {
  const b = BK[it.bi];
  if (!IND_BK.includes(b.id)) return null;
  let best = '',
    bv = -1;
  const m = new Map();
  for (let i = 0; i < N; i++)
    if (L.b[i] === it.bi && L.it[i] === it.ii) {
      const g = indKey(i);
      m.set(g, (m.get(g) || 0) + Math.abs(L.amt[i]));
    }
  m.forEach((v, g) => {
    if (v > bv) {
      bv = v;
      best = g;
    }
  });
  let ce = best === '30103100' ? eqCode(itemDesc(it) + ' ' + itemCode(it)) : indMap().get(best);
  if (!ce) return null;
  return { gl: best, ce, mnl: ['Equipment / fuel', 'Fleet / transportation'].includes(b.id) ? 'EQU' : 'OTHER' };
}
function indPresetChanges() {
  if (ST.indOff) return [];
  const ch = [];
  BK.forEach((b) => {
    if (!IND_BK.includes(b.id)) return;
    b.items.forEach((it) => {
      const p = indPreset(it);
      if (!p) return;
      if (!it.pkg) ch.push({ t: 'item', bi: it.bi, ii: it.ii, f: 'pkg', v: IND_PKG });
      if (!it.ce && (!it.pkg || isIndPkg(it.pkg))) ch.push({ t: 'item', bi: it.bi, ii: it.ii, f: 'ce', v: p.ce });
      if (!it.mnl) ch.push({ t: 'item', bi: it.bi, ii: it.ii, f: 'mnl', v: p.mnl });
    });
  });
  return ch;
}
