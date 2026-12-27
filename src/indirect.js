'use strict';
// Indirect cost: SAP cost element (GL) → PKG "Indirect" + indirect cost element (the template codes). It only fills an empty
// code – your own code wins. The app carries the same list in app/js/12-indirect-presets.js; the test checks they stay equal.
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
// equipment charged by order (30103100) has no cost element of its own: it comes from the equipment's name
const EQ_GL = '30103100';
// ZINTC1 "Cost Element Description" of an order charge (Generator Cost, Loader Cost …): its own 5-digit code, so the list can
// name it directly; it wins over the SAP cost element
const isCharge = (g) => /^\d{5}$/.test(String(g));
const CHARGE_NAMES = {
  10019: 'Generator Cost',
  10020: 'Loader Cost',
  10021: 'Tractor Cost',
  10028: 'Microbus Rental',
  10029: 'Bus Rental',
};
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
// GL → cost element code, for a mapping in the shape of IND_GL (code → GLs)
const glMap = (map = IND_GL) => {
  const m = new Map();
  for (const [c, l] of Object.entries(map))
    String(l)
      .split(' ')
      .filter(Boolean)
      .forEach((g) => m.set(g, c));
  return m;
};
// the template's cost element names (app/js/08-pkg-summary.js carries the same list; the test checks they stay equal)
const CE_NAMES = {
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
// the indirect heads and their cost elements, as the PKG summary starts with them (yours replace them)
const IND_HEADS = [
  ['Personnel and Manning', ['SF-01', 'SF-01-01', 'SF-02', 'SF-03']],
  [
    'SITE PRELIMIARIES',
    ['SP-01', 'SP-02', 'SP-03', 'SP-09', 'SP-10', 'SP-11', 'SP-14', 'SP-15', 'SP-16', 'SP-17', 'SP-18', 'SP-20', 'SP-19', 'SP-28', 'SP-29'],
  ],
  ['TRANSPORTATION', ['TR-01', 'TR-02']],
  [
    'Equipment, Vehicles, Tools, & Transportation',
    ['SE-01', 'SE-03', 'SE-05', 'SE-07', 'SE-08', 'SE-11', 'SE-12', 'SE-13', 'SE-17', 'SE-18', 'SE-19', 'SE-16'],
  ],
  ['Engineering /Site Support Services', ['SS-01', 'SS-02', 'SS-03']],
  ['Owner / Consultant Expenses', ['CO-01', 'CO-02', 'CO-03']],
  ['Sponsorship', ['Sponsorship']],
].map(([n, c]) => ({ n, c }));
module.exports = { IND_GL, EQ_GL, isCharge, CHARGE_NAMES, eqCode, glMap, CE_NAMES, IND_HEADS };
