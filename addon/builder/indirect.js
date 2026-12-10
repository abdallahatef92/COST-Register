'use strict';
// Register Builder – indirect mapping: the company template of the Cost Register Tool (copied from app/js/12-indirect-presets.js and
// app/js/08-pkg-summary.js, which stay unchanged). Indirect buckets get PKG "Indirect", MNL OTHER / EQU and an indirect code from their GL.
const IND_PKG = 'Indirect';
const IND_BK = ['G&A', 'Equipment / fuel', 'Fleet / transportation', 'House rent', 'Asset depreciation'];
const EQ_GL = '30103100'; // Inhouse Charge EQ: the code comes from the equipment name
const NAMES = {
  'SF-01': 'Staff Salaries',
  'SF-01-01': 'Company Labor',
  'SF-02': 'In-Direct Labor',
  'SF-03': 'Arab Fees & Site Guarding',
  'SP-01': 'Moblization /De-Mob',
  'SP-02': 'Staff / Labor Accomodation',
  'SP-03': 'Temporary Roads & Leveling',
  'SP-09': 'Offices Furniture (Inc. Air Conditions) -DEP',
  'SP-10': 'Water & Wastewater Networks (Pipes, Fittings, Plumbing Tanks, etc..)',
  'SP-11': 'Power & Lighting Networks (Cables, Wires, Panel Boards, etc..)',
  'SP-14': 'Project Sign Boards/Temporary Fences / Marketing',
  'SP-15': 'IT Expense (Laptops-Maintenance-Etc)',
  'SP-16': 'Office Consumables & Stationary (Inc. Computers Consumables)',
  'SP-17': 'Hospitality & Walfare',
  'SP-18': 'Medical Expenses -First Aid',
  'SP-20': 'Safety Gear & Tools',
  'SP-19': 'Monthly Consumption (Water, Power, Telephone, Internet, etc..)',
  'SP-28': 'Tips & Other Expenses',
  'SP-29': 'Printing/Papers/Maintenances of printers /Toners/ink',
  'TR-01': 'Transportation Expenses',
  'TR-02': 'Material Transportation',
  'SE-01': 'Tower Cranes /Mobile Cranes',
  'SE-03': 'Loaders /Forklift',
  'SE-05': 'Buckets /Bobcat',
  'SE-07': 'Trucks /Trailer',
  'SE-08': 'Vibrators /Welding machine /Air Compressors',
  'SE-11': 'Generators',
  'SE-12': 'Surveying Equipment',
  'SE-13': 'Light Scaffolding',
  'SE-17': 'Other Equipment/ Tools & Consumables',
  'SE-18': 'Fuel & Oils',
  'SE-19': 'Spare Parts & Maintenance Costs',
  'SE-16': "FW/Steel workshop Equipment's",
  'SS-01': 'Design fees / Shop Drawings / Consultancy',
  'SS-02': 'Laboratory',
  'SS-03': 'Geotechnical Reports / Soil Investigation / Tests',
  'CO-01': 'Client & Engineer Expenses',
  'CO-02': 'Owner / Consultant Deductions ( Overtime - Absenses .. Etc )',
  'CO-03': 'Client Mobilization',
  Sponsorship: 'Sponsorship',
};
const GROUPS = [
  ['Personnel and Manning', ['SF-01', 'SF-01-01', 'SF-02', 'SF-03']],
  [
    'Site Preliminaries',
    ['SP-01', 'SP-02', 'SP-03', 'SP-09', 'SP-10', 'SP-11', 'SP-14', 'SP-15', 'SP-16', 'SP-17', 'SP-18', 'SP-20', 'SP-19', 'SP-28', 'SP-29'],
  ],
  ['Transportation', ['TR-01', 'TR-02']],
  [
    'Equipment, Vehicles, Tools, & Transportation',
    ['SE-01', 'SE-03', 'SE-05', 'SE-07', 'SE-08', 'SE-11', 'SE-12', 'SE-13', 'SE-17', 'SE-18', 'SE-19', 'SE-16'],
  ],
  ['Engineering / Site Support Services', ['SS-01', 'SS-02', 'SS-03']],
  ['Owner / Consultant Expenses', ['CO-01', 'CO-02', 'CO-03']],
  ['Sponsorship', ['Sponsorship']],
];
const GL = {
  'SF-01': '30301100 30301200 30301500 30301400',
  'SF-02': '30301300',
  'SF-03': '30605900',
  'SP-02': '30606000 30604500 30606100 30602400',
  'SP-09': '30601600 30602100 32000039',
  'SP-14': '30603300 32000045',
  'SP-15': '30602000 30604400 32000048 32000057 32000056',
  'SP-16': '30601200',
  'SP-17': '30603500 30605200 30604800',
  'SP-18': '30605600',
  'SP-19': '30602800 30601400',
  'SP-28': '30605100 31001600 32000055 30604300 30605700 32000085',
  'TR-01': '30103000 30302500 30101700 32000006',
  'TR-02': '30201400',
  'SE-12': '30605800',
  'SE-13': '30601900',
  'SE-16': '30602300',
  'SE-17': '30101900 30602600 30602200 30602500 30101800 32000008',
  'SE-18': '30101310 30101320 30103200 30101300 32000003',
  'SE-19': '30101200 30601300 30101600',
  'SS-01': '30603600 30605500 30605400',
  'CO-01': '30605300',
  Sponsorship: '30701100 32000092 32000069 30604200 31201200 31301800 31001500 32000083 30606200 32000084 31001200 32000019',
};
// the template as rows of the Indirect sheet: { code, name, group, gls }
const TEMPLATE = GROUPS.flatMap(([g, cs]) =>
  cs.map((c) => ({
    code: c,
    name: NAMES[c] || c,
    group: g,
    gls: c === 'SE-11' || c === 'SE-03' || c === 'SE-01' || c === 'SE-05' || c === 'SE-07' || c === 'SE-08' ? '' : GL[c] || '',
  }))
);
// equipment (GL 30103100): the code from the equipment name – same words as the Tool
function eqCode(t) {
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
}
const isIndPkg = (p) =>
  String(p || '')
    .trim()
    .toLowerCase() === 'indirect';
// GL → code from the Indirect rows in use
function glMap(rows) {
  const m = new Map();
  rows.forEach((r) =>
    String(r.gls || '')
      .split(/[\s,;]+/)
      .filter(Boolean)
      .forEach((g) => m.has(g) || m.set(g, r.code))
  );
  return m;
}
// what the rule gives a line (null = not an indirect line); eqName: the equipment text of the line (order activity / names)
function preset(l, gm, eqName) {
  if (!IND_BK.includes(l.bucket)) return null;
  const code = l.ce === EQ_GL ? eqCode(eqName) : gm.get(l.ce) || '';
  return { pkg: IND_PKG, mnl: ['Equipment / fuel', 'Fleet / transportation'].includes(l.bucket) ? 'EQU' : 'OTHER', ind: code };
}
// a GL from the SAP GL tree (the Tool's): short name, long text, account group, blocked
const { GL_TREE, GL_GRP } = require('./gltree');
function glInfo(g) {
  const t = GL_TREE[g];
  return t
    ? { name: t[1] || '', long: t[2] || '', ag: t[0] ? t[0] + ' ' + (GL_GRP[t[0]] || '') : '', blk: !!t[3] }
    : { name: '', long: '', ag: '', blk: false };
}
// the Indirect codes list as one row per GL (a code with no GL keeps one row with the GL blank)
const perGl = (rows) =>
  rows.flatMap((x) => {
    const gs = String(x.gls || '')
      .split(/[\s,;]+/)
      .filter(Boolean);
    return (gs.length ? gs : ['']).map((g) => ({ ...x, gl: g }));
  });
module.exports = { IND_PKG, IND_BK, EQ_GL, TEMPLATE, eqCode, isIndPkg, glMap, preset, glInfo, perGl };
