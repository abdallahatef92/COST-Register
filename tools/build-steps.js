#!/usr/bin/env node
'use strict';
// Builds the Cost Register page of the /steps/ address: one offline HTML file from app/steps/ and the calculation in src/.
// usage: node tools/build-steps.js [out file]
const fs = require('fs'),
  path = require('path'),
  esbuild = require('esbuild'),
  { excelJs } = require('./build-app.js');
const ROOT = path.join(__dirname, '..'),
  rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\n$/, '');
function stepsPage() {
  const worker = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'app/steps/worker.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    external: ['xlsx'],
    minify: true,
    write: false,
  }).outputFiles[0].text;
  const put = {
    '/*__CSS__*/': rd('app/steps/style.css'),
    '/*__XLSX__*/': fs.readFileSync(require.resolve('xlsx/dist/xlsx.full.min.js'), 'utf8'),
    '/*__EXCELJS__*/': excelJs(),
    '/*__WORKER__*/': worker,
    '/*__APP__*/': rd('app/steps/app.js'),
    __ICON__: 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'app/brand/mark.png')).toString('base64'),
  };
  for (const [k, v] of Object.entries(put)) if (/<\/script/i.test(v)) throw new Error(`build-steps: ${k} holds a closing script tag`);
  let html = rd('app/steps/page.html');
  for (const [k, v] of Object.entries(put)) html = html.replace(k, () => v);
  return html.replace(/__VER__/g, 'v' + rd('VERSION').trim()) + '\n';
}
if (require.main === module) {
  const out = process.argv[2] || path.join(ROOT, 'out', 'Cost_Register.html'),
    html = stepsPage();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${out}: ${(html.length / 1e6).toFixed(2)} MB`);
}
module.exports = { stepsPage };
