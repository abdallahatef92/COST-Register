'use strict';
// A small .xlsx writer for the Register Builder: shared strings, a fixed style sheet, Excel tables (with a saved filter),
// formulas with their cached result, data-validation lists, conditional formats, hidden sheets. Streams strings, so a
// register of a few hundred thousand lines is written in seconds (ExcelJS keeps every cell as an object).
const JSZip = require('jszip');

const colL = (n) => {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const esc = (s) => String(s).replace(BAD, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// style ids (cellXfs order below)
const S = {
  def: 0,
  head: 1,
  input: 2,
  amt: 3,
  date: 4,
  qty: 5,
  title: 6,
  note: 7,
  amtB: 8,
  headIn: 9,
  int: 10,
  pick: 11,
  bold: 12,
  amtIn: 13,
  pct: 14,
  sub: 15,
  intB: 16,
  warn: 17,
  textB: 18,
  month: 19,
  preset: 20,
  subAmt: 21,
  totAmt: 22,
  warnAmt: 23,
  totTxt: 24,
  headM: 25,
};
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="5"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy"/><numFmt numFmtId="166" formatCode="#,##0.###"/><numFmt numFmtId="167" formatCode="#,##0;[Red]-#,##0"/><numFmt numFmtId="168" formatCode="mmm yyyy"/></numFmts>
<fonts count="8"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="14"/><color rgb="FF1F3864"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF1F3864"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF9A5B00"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="11"/><color rgb="FF7A5C00"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBF8F00"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDE5F3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF1D6"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBF8F00"/></left><right style="thin"><color rgb="FFBF8F00"/></right><top style="thin"><color rgb="FFBF8F00"/></top><bottom style="thin"><color rgb="FFBF8F00"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF1F3864"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="26">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="167" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="5" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="167" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="6" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="168" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="49" fontId="7" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="167" fontId="5" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="167" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="167" fontId="6" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="168" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="2"><dxf><font><b/><color rgb="FFC0392B"/></font><fill><patternFill><bgColor rgb="FFFDE2E1"/></patternFill></fill></dxf><dxf><font><b/><color rgb="FF1E7B34"/></font></dxf></dxfs>
<tableStyles count="0" defaultTableStyle="TableStyleLight1" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

// Excel day number of an ISO date (yyyy-mm-dd)
const serial = (iso) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 + 25569 : null;
};

class Sheet {
  constructor(book, name, o = {}) {
    this.book = book;
    this.name = name;
    this.o = o; // { tab, state: 'hidden', freeze: {x, y}, cols: [width…], zoom }
    this.parts = [];
    this.maxC = 1;
    this.maxR = 0;
    this.hiddenRows = new Set();
    this.tables = [];
    this.vals = [];
    this.cfs = [];
    this.merges = [];
    this.af = null;
  }
  // a row: array of cells; a cell is null, a string, a number, or { v, s, f, t: 'd' (ISO date) }
  row(r, cells, o = {}) {
    // o.lvl: outline level (Excel's + / − fold), o.collapsed: this summary row's detail is folded
    let x = `<row r="${r}"${o.hidden ? ' hidden="1"' : ''}${o.ht ? ` ht="${o.ht}" customHeight="1"` : ''}${o.lvl ? ` outlineLevel="${o.lvl}"` : ''}${o.collapsed ? ' collapsed="1"' : ''}>`;
    if (o.lvl > (this.lvlR || 0)) this.lvlR = o.lvl;
    for (let i = 0; i < cells.length; i++) {
      let c = cells[i];
      if (c === null || c === undefined || c === '') {
        if (o.s !== undefined && o.fill) x += `<c r="${colL(i + 1)}${r}" s="${o.s}"/>`;
        continue;
      }
      if (typeof c !== 'object') c = { v: c };
      const ref = colL(i + 1) + r,
        s = c.s !== undefined ? c.s : o.s !== undefined ? o.s : (o.st && o.st[i]) || 0,
        sa = s ? ` s="${s}"` : '';
      if (c.f) {
        const v = c.v;
        if (typeof v === 'number' && Number.isFinite(v)) x += `<c r="${ref}"${sa}><f>${esc(c.f)}</f><v>${v}</v></c>`;
        else if (v === undefined || v === null || v === '') x += `<c r="${ref}"${sa} t="str"><f>${esc(c.f)}</f><v></v></c>`;
        else x += `<c r="${ref}"${sa} t="str"><f>${esc(c.f)}</f><v>${esc(v)}</v></c>`;
      } else if (c.t === 'd') {
        const n = serial(c.v);
        if (n !== null) x += `<c r="${ref}"${s ? sa : ` s="${S.date}"`}><v>${n}</v></c>`;
      } else if (typeof c.v === 'number') {
        if (Number.isFinite(c.v)) x += `<c r="${ref}"${sa}><v>${c.v}</v></c>`;
      } else if (c.v instanceof Date) {
        x += `<c r="${ref}"${s ? sa : ` s="${S.date}"`}><v>${c.v.getTime() / 864e5 + 25569}</v></c>`;
      } else {
        x += `<c r="${ref}"${sa} t="s"><v>${this.book.ss(String(c.v))}</v></c>`;
      }
    }
    if (cells.length > this.maxC) this.maxC = cells.length;
    if (r > this.maxR) this.maxR = r;
    if (o.hidden) this.hiddenRows.add(r);
    if (this.parts.length && r <= this.parts[this.parts.length - 1][0]) this.unsorted = true;
    this.parts.push([r, x + '</row>']);
    return this;
  }
  // an Excel table over header row r0 and n data rows; cols: [{ name, f (calculated column formula) }]; filter: [{ col, blank | notEqual }]
  table(name, r0, c0, cols, n, filter = []) {
    const ref = `${colL(c0)}${r0}:${colL(c0 + cols.length - 1)}${r0 + Math.max(n, 1)}`;
    this.tables.push({ name, ref, cols, filter });
    return ref;
  }
  validation(sqref, formula) {
    this.vals.push({ sqref, formula });
  }
  // red when the cell is not 0 (± half a cent)
  redIfNot0(sqref) {
    this.cfs.push(
      `<conditionalFormatting sqref="${sqref}"><cfRule type="cellIs" dxfId="0" priority="${this.cfs.length + 1}" operator="notBetween"><formula>-0.005</formula><formula>0.005</formula></cfRule></conditionalFormatting>`
    );
  }
  // red when the cell is above 0
  redIfAbove0(sqref) {
    this.cfs.push(
      `<conditionalFormatting sqref="${sqref}"><cfRule type="cellIs" dxfId="0" priority="${this.cfs.length + 1}" operator="greaterThan"><formula>0</formula></cfRule></conditionalFormatting>`
    );
  }
  merge(ref) {
    this.merges.push(ref);
  }
  xml(tableRids) {
    const o = this.o,
      fr = o.freeze;
    let pane = '';
    if (fr && (fr.x || fr.y)) {
      const tl = colL((fr.x || 0) + 1) + ((fr.y || 0) + 1),
        ap = fr.x && fr.y ? 'bottomRight' : fr.y ? 'bottomLeft' : 'topRight';
      pane = `<pane${fr.x ? ` xSplit="${fr.x}"` : ''}${fr.y ? ` ySplit="${fr.y}"` : ''} topLeftCell="${tl}" activePane="${ap}" state="frozen"/><selection pane="${ap}" activeCell="${tl}" sqref="${tl}"/>`;
    }
    // a column: a width, or { w, lvl (outline level), hidden, collapsed }
    let lvlC = 0;
    const cols = (o.cols || [])
      .map((c, i) => {
        if (!c) return '';
        const k = typeof c === 'object' ? c : { w: c };
        if (k.lvl > lvlC) lvlC = k.lvl;
        return `<col min="${i + 1}" max="${i + 1}" width="${k.w || 10}" customWidth="1"${k.hidden ? ' hidden="1"' : ''}${k.lvl ? ` outlineLevel="${k.lvl}"` : ''}${k.collapsed ? ' collapsed="1"' : ''}/>`;
      })
      .join('');
    const outl = this.lvlR || lvlC;
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetPr>${o.tab ? `<tabColor rgb="FF${o.tab}"/>` : ''}${outl ? '<outlinePr summaryBelow="0" summaryRight="1"/>' : ''}</sheetPr>` +
      `<dimension ref="A1:${colL(this.maxC)}${Math.max(this.maxR, 1)}"/>` +
      `<sheetViews><sheetView workbookViewId="0"${o.grid === false ? ' showGridLines="0"' : ''}${o.active ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="15"${this.lvlR ? ` outlineLevelRow="${this.lvlR}"` : ''}${lvlC ? ` outlineLevelCol="${lvlC}"` : ''}/>` +
      (cols ? `<cols>${cols}</cols>` : '') +
      `<sheetData>${(this.unsorted ? [...this.parts].sort((a, b) => a[0] - b[0]) : this.parts).map((p) => p[1]).join('')}</sheetData>` +
      (this.af ? `<autoFilter ref="${this.af}"/>` : '') +
      (this.merges.length
        ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
        : '') +
      this.cfs.join('') +
      (this.vals.length
        ? `<dataValidations count="${this.vals.length}">${this.vals.map((v) => `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${v.sqref}"><formula1>${esc(v.formula)}</formula1></dataValidation>`).join('')}</dataValidations>`
        : '') +
      `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>` +
      (tableRids.length
        ? `<tableParts count="${tableRids.length}">${tableRids.map((id) => `<tablePart r:id="${id}"/>`).join('')}</tableParts>`
        : '') +
      `</worksheet>`
    );
  }
}

class Book {
  constructor() {
    this.sheets = [];
    this.sst = new Map();
    this.sstList = [];
  }
  ss(s) {
    let i = this.sst.get(s);
    if (i === undefined) {
      i = this.sstList.length;
      this.sst.set(s, i);
      this.sstList.push(s);
    }
    return i;
  }
  sheet(name, o) {
    const s = new Sheet(this, name, o);
    this.sheets.push(s);
    return s;
  }
  async toBuffer(type = 'nodebuffer') {
    const z = new JSZip(),
      ws = this.sheets;
    let tId = 0;
    const ct = [],
      wbRels = [];
    ws.forEach((s, i) => {
      const n = i + 1,
        rids = [];
      let rels = '';
      s.tables.forEach((t, k) => {
        tId++;
        rids.push('rId' + (k + 1));
        rels += `<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${tId}.xml"/>`;
        const fc = t.filter
          .map(
            (f) =>
              `<filterColumn colId="${f.col}">${f.blank ? '<filters blank="1"/>' : `<customFilters><customFilter operator="notEqual" val="${esc(f.notEqual)}"/></customFilters>`}</filterColumn>`
          )
          .join('');
        z.file(
          `xl/tables/table${tId}.xml`,
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${tId}" name="${t.name}" displayName="${t.name}" ref="${t.ref}" totalsRowShown="0"><autoFilter ref="${t.ref}">${fc}</autoFilter><tableColumns count="${t.cols.length}">${t.cols
            .map(
              (c, j) =>
                `<tableColumn id="${j + 1}" name="${esc(c.name)}"${c.f ? `><calculatedColumnFormula>${esc(c.f)}</calculatedColumnFormula></tableColumn>` : '/>'}`
            )
            .join(
              ''
            )}</tableColumns><tableStyleInfo name="TableStyleLight1" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`
        );
        ct.push(
          `<Override PartName="/xl/tables/table${tId}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>`
        );
      });
      z.file(`xl/worksheets/sheet${n}.xml`, s.xml(rids));
      if (rels)
        z.file(
          `xl/worksheets/_rels/sheet${n}.xml.rels`,
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
        );
      ct.push(
        `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      );
      wbRels.push(
        `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`
      );
    });
    const N = ws.length,
      act = Math.max(
        0,
        ws.findIndex((s) => s.o.active)
      );
    z.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${ct.join('')}</Types>`
    );
    z.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`
    );
    z.file(
      'docProps/app.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>`
    );
    z.file(
      'docProps/core.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Register Builder</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`
    );
    z.file(
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="${act}"/></bookViews><sheets>${ws
        .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.o.state ? ` state="${s.o.state}"` : ''} r:id="rId${i + 1}"/>`)
        .join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`
    );
    z.file(
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels.join('')}<Relationship Id="rId${N + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${N + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`
    );
    z.file('xl/styles.xml', STYLES);
    const sx = [];
    for (const s of this.sstList) sx.push(`<si><t xml:space="preserve">${esc(s)}</t></si>`);
    z.file(
      'xl/sharedStrings.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.sstList.length}" uniqueCount="${this.sstList.length}">${sx.join('')}</sst>`
    );
    return z.generateAsync({ type, compression: 'DEFLATE', compressionOptions: { level: 6 } });
  }
}
module.exports = { Book, S, colL, serial };
