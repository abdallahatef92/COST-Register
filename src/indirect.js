'use strict';
// Indirect cost: SAP cost element (GL) → PKG "Indirect" + indirect cost element (the template codes). It only fills an empty
// code – your own code wins. The app carries the same list in app/js/12-indirect-presets.js; the test checks they stay equal.
const IND_GL = {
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
// equipment charged by order (30103100) has no cost element of its own: it comes from the equipment's name
const EQ_GL = '30103100';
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
module.exports = { IND_GL, EQ_GL, eqCode, glMap };
