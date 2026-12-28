#!/usr/bin/env node
'use strict';
// Builds the Cost Register TOOL: one offline HTML page that reads the SAP files itself (no data inside).
// usage: node tools/build-app.js [out file]   – version from the VERSION file (v01, v02 …), shown in the Tool and in its file name
const fs = require('fs'),
  path = require('path');
const esbuild = require('esbuild');
// the page = app/register.html (skeleton) + app/css/register.css + app/js/*.js in file-name order (one script, as before:
// parts 01–18 sit inside function boot(), so they share its scope – read them as chapters of one file, not as modules)
function assemble() {
  const A = path.join(__dirname, '..', 'app'),
    rd = (f) => fs.readFileSync(f, 'utf8').replace(/\n$/, '');
  const js = fs
    .readdirSync(path.join(A, 'js'))
    .filter((f) => /^\d\d-.*\.js$/.test(f))
    .sort()
    .map((f) => rd(path.join(A, 'js', f)))
    .join('\n');
  const html = rd(path.join(A, 'register.html'))
    .replace('__LOGO__', () => 'data:image/png;base64,' + fs.readFileSync(path.join(A, 'brand', 'logo.png')).toString('base64'))
    .replace('__MARK__', () => 'data:image/png;base64,' + fs.readFileSync(path.join(A, 'brand', 'mark.png')).toString('base64'));
  // A copy saved from the browser (Save Page As) holds the screen as it was, so the script would start on a used page.
  // The page keeps its own clean body and puts it back when it finds it has run before.
  const mark = '<script>/*__FRESH__*/</script>';
  const clean = html.slice(html.indexOf('<body>') + '<body>'.length, html.indexOf(mark));
  if (!html.includes('<body>') || !html.includes(mark)) throw new Error('build-app: register.html lost <body> or /*__FRESH__*/');
  const fresh = `(() => {
  const d = document.documentElement,
    b = document.body;
  if (d.hasAttribute('data-ran')) {
    [...b.children].forEach((e) => e.tagName !== 'SCRIPT' && e.remove());
    b.className = '';
    b.insertAdjacentHTML('afterbegin', ${JSON.stringify(clean).replace(/</g, '\\u003c')});
  }
  d.setAttribute('data-ran', '');
})();`;
  return (
    html
      .replace('/*__CSS__*/', () => rd(path.join(A, 'css', 'register.css')))
      .replace('/*__FRESH__*/', () => fresh)
      .replace('/*__APP__*/', () => js) + '\n'
  );
}
// ExcelJS with the three corrections every page needs
function excelJs() {
  const xl0 = fs.readFileSync(require.resolve('exceljs/dist/exceljs.min.js'), 'utf8');
  // ExcelJS writes <pageSetUpPr> before <outlinePr> inside <sheetPr>; Excel wants the other order and "repairs" the sheet (PKG summary: fit to page + outline).
  // Swap the two calls in the library text; stop the build if the library changed and the text is not found.
  const XL_BAD =
    /(\w=this\.map\.pageSetUpPr\.render\(\w,\w\.pageSetup\)\|\|\w),(\w=this\.map\.outlinePr\.render\(\w,\w\.outlineProperties\)\|\|\w)/;
  if (!XL_BAD.test(xl0))
    throw new Error('build-app: the ExcelJS sheetPr order fix no longer matches the library – check <sheetPr> order by hand');
  // ExcelJS marks every grouped row collapsed="1" (its level ≥ the sheet's outlineLevelRow, 0 by default): Excel then shows "+" on open
  // groups and LibreOffice hides lines. The rows are never hidden, so write them as open.
  const XL_COLL = 'get collapsed(){return!!(this._outlineLevel&&this._outlineLevel>=this._worksheet.properties.outlineLevelRow)}';
  if (!xl0.includes(XL_COLL)) throw new Error('build-app: the ExcelJS row "collapsed" fix no longer matches the library');
  // ExcelJS collects a sheet's XML as millions of small strings and joins them at the end: gigabytes on a big project.
  // Join them every 30,000 pieces (never while a part may still be taken back).
  const XL_END = 't.push(">")),this.open=!1,this.leaf=!1}',
    XL_GET = 'get xml(){return this.closeAll(),this._xml.join("")}';
  if (xl0.split(XL_END).length !== 2 || xl0.split(XL_GET).length !== 2)
    throw new Error('build-app: the ExcelJS memory fix no longer matches the library');
  return xl0
    .replace(XL_BAD, '$2,$1')
    .replace(XL_COLL, 'get collapsed(){return!1}')
    .replace(
      XL_END,
      () => XL_END.slice(0, -1) + ',t.length>3e4&&!this._rollbacks.length&&((this._done||(this._done=[])).push(t.join("")),t.length=0)}'
    )
    .replace(XL_GET, () => 'get xml(){return this.closeAll(),(this._done?this._done.join(""):"")+this._xml.join("")}');
}
function page(dataJs, opt = {}) {
  const engine = esbuild.buildSync({
    entryPoints: [path.join(__dirname, '..', 'app', 'engine-entry.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    external: ['xlsx'],
    minify: true,
    write: false,
  }).outputFiles[0].text;
  const VER =
    'v' +
    fs
      .readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8')
      .trim()
      .padStart(2, '0');
  const tpl = assemble().replace(/__VER__/g, VER);
  const lib = fs.readFileSync(require.resolve('xlsx/dist/xlsx.full.min.js'), 'utf8'),
    xl = excelJs();
  // SQLite (sql.js, WebAssembly) for the data file on the user's computer: the library and its .wasm, inside the page (offline)
  const sqljs =
    fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.js'), 'utf8') +
    '\nconst SQLWASM_B64 = "' +
    fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm')).toString('base64') +
    '";';
  return tpl
    .replace('/*__SQLJS__*/', () => (opt.register ? '' : sqljs))
    .replace('/*__XLSX__*/', () => lib)
    .replace('/*__EXCELJS__*/', () => xl)
    .replace('/*__ENGINE__*/', () => engine)
    .replace('/*__DATA__*/', () => (dataJs || 'const DATA0 = null;') + (opt.register ? '\nconst REGISTER_UI = true;' : ''));
}
if (require.main === module) {
  const VER =
      'v' +
      fs
        .readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8')
        .trim()
        .padStart(2, '0'),
    REGISTER = process.argv.includes('--register'), // the Cost Register: five steps, published on the /steps/ page
    out =
      process.argv.filter((a) => !a.startsWith('--'))[2] || (REGISTER ? 'out/Cost_Register.html' : `out/Cost_Register_Tool_${VER}.html`),
    html = page(null, { register: REGISTER });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${out}: ${(html.length / 1e6).toFixed(2)} MB (no data inside – drop the SAP files)`);
}
module.exports = { page, excelJs };
