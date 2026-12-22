'use strict';
// SAP files (and last month's Register workbook) → the Register workbook.
//   node tools/register.js --cji3 a.xlsx[,b.xlsx] [--zscprg01 f] [--zscsrv1 f] [--zintc1 a[,b]] [--mb52 f] [--prev old.xlsx] --out new.xlsx
const { prepare } = require('../src/prepare');
const { writeRegister } = require('../src/registerbook');

const opts = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) opts[argv[i].replace(/^--/, '')] = argv[i + 1];
if (!opts.cji3 || !opts.out) {
  console.error('Usage: node tools/register.js --cji3 file[,file] [--zscprg01 f] [--zintc1 f] [--prev old.xlsx] --out new.xlsx');
  process.exit(2);
}
for (const k of ['cji3', 'zintc1', 'zscprg01']) if (opts[k]) opts[k] = opts[k].split(',');
const { prev, out, ...files } = opts;

(async () => {
  const res = await writeRegister({ prepared: prepare({ ...files }), prev, out });
  console.log(`Written ${out}: ${res.rows} rows from SAP · ${res.added} new · ${res.changed} changed · ${res.gone} gone`);
  console.log(`Difference to CJI3: ${res.diff}`);
  if (res.left.length) console.log(`Not in these files, left as they were: ${res.left.join(', ')} (not part of that difference)`);
  console.log(
    'Not coded by month: ' +
      (Object.entries(res.uncoded)
        .sort()
        .map(([m, n]) => `${m}: ${n}`)
        .join(' · ') || 'none')
  );
  if (res.warnings.length) console.log(`Warnings: ${res.warnings.length} (hidden sheet "Warnings")`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
