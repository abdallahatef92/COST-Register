#!/usr/bin/env node
'use strict';
// Builds the Register Builder add-on: one offline HTML page (no data inside). Does not touch the Cost Register Tool.
// usage: node tools/build-builder.js   → out/Register_Builder_vX.html and out/builder-site/index.html (the test link …/builder/)
const fs = require('fs'),
  path = require('path'),
  esbuild = require('esbuild');
const A = path.join(__dirname, '..', 'addon', 'builder');
const { VERSION } = require(path.join(A, 'engine.js'));
const js = esbuild.buildSync({
  entryPoints: [path.join(A, 'entry.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  external: ['xlsx'],
  minify: true,
  write: false,
}).outputFiles[0].text;
const lib = fs.readFileSync(require.resolve('xlsx/dist/xlsx.full.min.js'), 'utf8');
const html = fs
  .readFileSync(path.join(A, 'page.html'), 'utf8')
  .replace(/__VER__/g, 'v' + VERSION)
  .replace('/*__XLSX__*/', () => lib)
  .replace('/*__BUILDER__*/', () => js);
const out = path.join(__dirname, '..', 'out');
fs.mkdirSync(path.join(out, 'builder-site'), { recursive: true });
fs.writeFileSync(path.join(out, `Register_Builder_v${VERSION}.html`), html);
fs.writeFileSync(path.join(out, 'builder-site', 'index.html'), html);
console.log(`out/Register_Builder_v${VERSION}.html and out/builder-site/index.html: ${(html.length / 1e6).toFixed(2)} MB (no data inside)`);
