'use strict';
// The one-workbook Register (master-data/Handover.md): one row per coding unit, found again next month by its Row ID.
// A coding cell a person has filled is never written again; nothing is deleted from their sheet.
// No file system here: the command line (registerbook.js) and the Steps preview (app/register-entry.js) both use it.
const JSZip = require('jszip');
const { r2, str } = require('./util');

const COLUMNS = [
  'Month',
  'Bucket',
  'Part',
  'WBS element',
  'GL',
  'GL description',
  'Description',
  'Amount',
  'PKG',
  'MNL',
  'Cost element code',
  'Include',
  'Status',
  'Source',
  'Posting date',
  'Document type',
  'Document number',
  'Line text',
  'Header text',
  'Material',
  'Qty',
  'Unit',
  'PO',
  'Subcontractor',
  'Service',
  'Order',
  'Order description',
  'Activity type',
  'Business partner',
  'Row ID',
];
const CODING = ['PKG', 'MNL', 'Cost element code', 'Include'];
const DATA = COLUMNS.filter((c) => !CODING.includes(c) && c !== 'Status' && c !== 'Row ID');
const WATCHED = ['Amount', 'WBS element', 'GL', 'Bucket', 'Month']; // a change here is told to the user
const GONE = 'Not in SAP any more';
const PICK = { MNL: '"MAT,SUB,LAB,EQU,OTHER"', Include: '"Yes,No"' };
// the look agreed on the mock-up: Work and Coding fit one screen, Detail (Source … Business partner) folded
const WIDE = {
  Month: 9,
  Bucket: 14,
  Part: 14,
  'WBS element': 17,
  GL: 10,
  'GL description': 19,
  Description: 33,
  Amount: 14,
  PKG: 12,
  MNL: 8,
  'Cost element code': 12,
  Include: 9,
  Status: 12,
  'Line text': 30,
  'Header text': 30,
  'Row ID': 34,
};
const HEAD_NOTE = {
  PKG: 'Type the package. Indirect for site overheads.',
  MNL: 'Pick from the list: MAT, SUB, LAB, EQU or OTHER.',
  'Cost element code': 'Type the cost element code. Status turns Coded when PKG, MNL and this are filled.',
  Include: 'No = leave this row out of the cost.',
};
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const divider = { right: { style: 'medium', color: { argb: 'FF555555' } } };
const MARK = 'Changed by the last update'; // notes the tool writes start with this; people's own notes are never touched
const noteText = (cell) => {
  const n = cell.note;
  return !n ? '' : typeof n === 'string' ? n : (n.texts || []).map((t) => t.text).join('');
};
const LAST_ROW = 100000; // how far down the colour rules reach

const PART = {
  Material: 'Materials',
  Subcontractor: 'Subcontractors',
  'Subcontractor deductions': 'Subcontractors',
  'Other direct cost': 'G&A / Finance',
  Labor: 'G&A / Finance',
  'G&A': 'G&A / Finance',
  'Asset depreciation': 'Assets',
  'Equipment / fuel': 'Internal orders',
  'Fleet / transportation': 'Internal orders',
  'House rent': 'Internal orders',
  Revenue: 'Excluded',
};

const cents = (x) => Math.round((Number(x) || 0) * 100);
// a row the Steps preview adds on top of CJI3 (pending invoice, VAT, depreciation out …): its Source says so
const isAdj = (source) => String(source).startsWith('Adjustment');

function sourceOf(l) {
  const id = String(l.id);
  if (/^Z?ADJ\|/.test(id)) return 'Difference';
  if (id.startsWith('Z|')) return 'Order breakdown';
  return l.source === 'Certificate' || l.source === 'Opening certificate' ? 'Subcontractor service' : 'CJI3 line';
}

function rowOf(l, id) {
  const source = sourceOf(l),
    service = source === 'Subcontractor service';
  return {
    Month: l.ym || '',
    Bucket: l.bucket,
    Part: PART[l.bucket] || 'Not in a part',
    'WBS element': l.wbs || '',
    GL: l.ce || '',
    'GL description': l.cen || '',
    // two certificates of the same service look alike: the certificate number goes first (owner)
    Description:
      (service && l.cert ? 'Cert ' + l.cert + ' · ' : '') + (l.matDesc || l.desc || l.poText || l.name || l.header || l.cen || ''),
    Amount: l.amt,
    Source: source,
    'Posting date': l.date || '',
    'Document type': l.type || '',
    'Document number': l.doc || '',
    'Line text': l.poText || l.name || '',
    'Header text': l.header || '',
    Material: l.mat || '',
    Qty: l.qty || 0,
    Unit: l.unit || '',
    PO: l.po && l.po !== l.order && l.po !== '(no PO)' ? l.po : '',
    Subcontractor: l.sup || '',
    Service: service ? l.svc || '' : '',
    Order: l.order || '',
    'Order description': l.orderName || '',
    'Activity type': l.act || '',
    'Business partner': l.bpn || '',
    'Row ID': id,
    // revenue and client deductions are in the sheet but not in the cost
    Include: PART[l.bucket] === 'Excluded' ? 'No' : '',
    _ids: [String(l.id)], // the lines behind the row (not a column)
  };
}

// the lines of prepare() → Register rows. Lines not yet in CJI3 (uns) are left out: the Register ties to CJI3.
function registerRows(lines) {
  const single = [],
    repeated = new Map(), // one certificate line on several rows: number them by content, not by file order
    orders = new Map();
  for (const l of lines) {
    if (l.uns) continue;
    const id = String(l.id);
    if (id.startsWith('Z|')) {
      const what = l.act || [l.zce, l.bpn].join('|'),
        key = ['ORD', l.order, what, l.svcYm].join('|');
      (orders.get(key) || orders.set(key, []).get(key)).push(l);
    } else if (sourceOf(l) === 'Subcontractor service') {
      const base = id.replace(/#\d+$/, '');
      (repeated.get(base) || repeated.set(base, []).get(base)).push(l);
    } else single.push(rowOf(l, id));
  }
  for (const [base, ls] of repeated) {
    const content = (l) => [l.wbs, cents(l.amt), l.qty, l.header].join('|');
    ls.sort((a, b) => (content(a) < content(b) ? -1 : content(a) > content(b) ? 1 : 0));
    ls.forEach((l, i) => single.push(rowOf(l, i ? base + '#' + (i + 1) : base)));
  }
  for (const [key, ls] of orders) {
    const rows = ls.map((l) => rowOf(l, key)),
      one = { ...rows[0] };
    for (const c of DATA) if (rows.some((r) => r[c] !== one[c])) one[c] = '';
    one.Amount = r2(ls.reduce((s, l) => s + l.amt, 0));
    one.Include = rows[0].Include;
    one._ids = ls.map((l) => String(l.id));
    one.Qty = one.Unit ? Math.round(ls.reduce((s, l) => s + (l.qty || 0), 0) * 1e6) / 1e6 : 0;
    single.push(one);
  }
  const seen = new Set();
  for (const r of single) {
    if (seen.has(r['Row ID'])) throw new Error('Register: two rows have the Row ID ' + r['Row ID']);
    seen.add(r['Row ID']);
  }
  return single.sort(
    (a, b) => (a.Month < b.Month ? -1 : a.Month > b.Month ? 1 : 0) || (a['Row ID'] < b['Row ID'] ? -1 : a['Row ID'] > b['Row ID'] ? 1 : 0)
  );
}

// what a cell says, whatever Excel made of it
function text(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== 'object') return str(v);
  if (v.richText)
    return v.richText
      .map((t) => t.text)
      .join('')
      .trim();
  if (v.formula !== undefined || v.sharedFormula !== undefined) return text(v.result);
  return str(v.text !== undefined ? text(v.text) : v.error);
}
const amountOf = (v) => (v && typeof v === 'object' ? Number(v.result) || 0 : Number(v) || 0);

function cellValue(col, v) {
  if (v === '' || v === undefined) return null;
  return col === 'Posting date' ? new Date(v + 'T00:00:00Z') : v;
}

function newBook(ExcelJS) {
  const wb = new ExcelJS.Workbook(),
    ws = wb.addWorksheet('Register', { views: [{ state: 'frozen', ySplit: 1, xSplit: 8 }], properties: { outlineLevelCol: 1 } });
  ws.addRow(COLUMNS);
  ws.getRow(1).height = 32;
  const first = COLUMNS.indexOf('Source'),
    lastDetail = COLUMNS.indexOf('Business partner');
  COLUMNS.forEach((c, i) => {
    const col = ws.getColumn(i + 1),
      head = ws.getCell(1, i + 1);
    col.width = WIDE[c] || 14;
    if (c === 'Amount') col.numFmt = '#,##0.00';
    if (c === 'Posting date') col.numFmt = 'yyyy-mm-dd';
    if (i >= first && i <= lastDetail) {
      col.outlineLevel = 1;
      col.hidden = true;
    }
    head.style = {
      font: { bold: true },
      alignment: { wrapText: true, vertical: 'bottom' },
      fill: fill(CODING.includes(c) ? 'FFBDD7EE' : 'FFE8EAED'),
      ...(c === 'Amount' ? { border: divider } : {}),
    };
    if (HEAD_NOTE[c]) head.note = HEAD_NOTE[c];
  });
  const letter = (c) => ws.getColumn(COLUMNS.indexOf(c) + 1).letter,
    status = letter('Status'),
    equals = (value, color, back, priority) => ({
      type: 'expression',
      formulae: [`$${status}2="${value}"`],
      priority,
      style: { font: { color: { argb: color } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: back } } },
    });
  // rules, not fixed colours: they follow the Status while people type
  ws.addConditionalFormatting({
    ref: `${status}2:${status}${LAST_ROW}`,
    rules: [
      equals('Coded', 'FF137333', 'FFE6F4EA', 1),
      equals('Not coded', 'FF8A5300', 'FFFEF7E0', 2),
      equals('Not in SAP', 'FFA50E0E', 'FFFCE8E6', 3),
      equals('Excluded', 'FF5F6368', 'FFE8EAED', 4),
    ],
  });
  ws.addConditionalFormatting({
    ref: `A2:${letter('Include')}${LAST_ROW}`,
    rules: [{ type: 'expression', formulae: [`$${status}2="Not in SAP"`], priority: 5, style: { font: { color: { argb: 'FF8A8F98' } } } }],
  });
  return wb;
}

// the fixed look of one new data row (what people changed on their own rows stays)
function styleRow(row, at) {
  for (const c of CODING) row.getCell(at[c]).style = { fill: fill('FFF3F8FD') };
  row.getCell(at.Amount).style = { numFmt: '#,##0.00', border: divider };
}

// ExcelJS cannot write what a filter is set to: add "Month = …" to the saved file, the way Excel stores it
async function setFilter(data, colId, month) {
  const zip = await JSZip.loadAsync(data),
    book = await zip.file('xl/workbook.xml').async('string'),
    rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const rid = book.match(/<sheet [^>]*name="Register"[^>]*r:id="([^"]+)"/)[1],
    target = rels.match(/<Relationship [^>]*>/g).find((r) => r.includes(`Id="${rid}"`));
  const part = 'xl/' + target.match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/, ''),
    xml = await zip.file(part).async('string');
  const done = xml.replace(
    /<autoFilter ref="([^"]+)"\s*\/>/,
    `<autoFilter ref="$1"><filterColumn colId="${colId}"><filters><filter val="${month}"/></filters></filterColumn></autoFilter>`
  );
  if (done === xml) throw new Error('Register: could not set the month filter');
  zip.file(part, done);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

function headerOf(ws) {
  const at = {};
  ws.getRow(1).eachCell((c, i) => {
    const k = text(c.value);
    if (k && !at[k]) at[k] = i;
  });
  const missing = COLUMNS.filter((c) => !at[c]);
  if (missing.length) throw new Error('Register: the sheet lost the column(s) ' + missing.join(', '));
  return at;
}

function statusCell(row, at) {
  const ref = (c) => row.getCell(at[c]).address,
    coded = ['PKG', 'MNL', 'Cost element code'].every((c) => text(row.getCell(at[c]).value) !== ''),
    gone = text(row.getCell(at.Source).value) === GONE,
    excluded = text(row.getCell(at.Include).value).toLowerCase() === 'no';
  row.getCell(at.Status).value = {
    formula: `IF(${ref('Source')}="${GONE}","Not in SAP",IF(${ref('Include')}="No","Excluded",IF(AND(${ref('PKG')}<>"",${ref('MNL')}<>"",${ref('Cost element code')}<>""),"Coded","Not coded")))`,
    result: gone ? 'Not in SAP' : excluded ? 'Excluded' : coded ? 'Coded' : 'Not coded',
  };
  return coded || excluded; // nothing left to do on this row
}

// drop-down lists on the columns with a fixed set of values
function pickLists(row, at) {
  for (const [c, list] of Object.entries(PICK))
    row.getCell(at[c]).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [list],
      showErrorMessage: true,
      errorTitle: c,
      error: 'Pick a value from the list.',
    };
}

const DETAIL = { 'Subcontractor service': 'ZSCPRG01', 'Order breakdown': 'ZINTC1' };
const baseId = (id) => id.replace(/#\d+$/, '');

// One certificate line on several rows is numbered #2, #3 … by content, so a new or corrected row can renumber it.
// Here each new row takes the Row ID of the old row it really is: same WBS and amount, else same WBS, else same amount.
function keepNumbers(rows, old) {
  const group = (list) => {
    const m = new Map();
    for (const x of list) (m.get(baseId(x.id)) || m.set(baseId(x.id), []).get(baseId(x.id))).push(x);
    return m;
  };
  const service = rows.filter((r) => r.Source === 'Subcontractor service'),
    now = group(service.map((r) => ({ id: r['Row ID'], r }))),
    before = group([...old].filter(([, o]) => o.Source === 'Subcontractor service' || o.Source === GONE).map(([id, o]) => ({ id, o })));
  for (const [base, ns] of now) {
    const os = (before.get(base) || []).slice();
    if (!os.length || (ns.length === 1 && os.length === 1)) continue;
    const todo = new Set(ns),
      taken = new Set(os.map((x) => x.id));
    const same = [
      (n, o) => n['WBS element'] === o['WBS element'] && cents(n.Amount) === o.cents,
      (n, o) => n['WBS element'] === o['WBS element'],
      (n, o) => cents(n.Amount) === o.cents,
    ];
    for (const eq of same)
      for (const n of todo) {
        const i = os.findIndex((x) => eq(n.r, x.o));
        if (i < 0) continue;
        n.r['Row ID'] = os.splice(i, 1)[0].id;
        todo.delete(n);
      }
    let k = 1;
    for (const n of todo) {
      let id = base;
      while (taken.has(id)) id = base + '#' + ++k;
      taken.add(id);
      n.r['Row ID'] = id;
    }
  }
}

// A CJI3 line coded earlier whose order / certificate detail has now arrived: its row drops to 0 and the detail rows
// carry the money. When the detail adds up to the line, and the old codes agree, the detail rows start with them.
function carryCodes(gone, fresh, at, warnings) {
  for (const [field, source] of [
    ['Order', 'Order breakdown'],
    ['PO', 'Subcontractor service'],
  ]) {
    const groups = new Map();
    for (const g of gone) {
      if (g.Source !== 'CJI3 line' || !g[field] || !CODING.some((c) => c !== 'Include' && g.codes[c])) continue;
      const k = g.Month + '|' + g[field];
      (groups.get(k) || groups.set(k, []).get(k)).push(g);
    }
    for (const gs of groups.values()) {
      const to = fresh.filter(
        (f) => (f.r.Source === source || f.r.Source === 'Difference') && f.r.Month === gs[0].Month && f.r[field] === gs[0][field]
      );
      const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
      if (!to.some((f) => f.r.Source === source)) continue;
      if (Math.abs(sum(to, (f) => cents(f.r.Amount)) - sum(gs, (g) => g.cents)) >= 100) continue;
      if (CODING.some((c) => new Set(gs.map((g) => g.codes[c])).size > 1)) continue;
      for (const f of to) {
        for (const c of CODING) f.row.getCell(at[c]).value = gs[0].codes[c] || null;
        statusCell(f.row, at);
        warnings.push({ type: 'Codes carried over', id: f.r['Row ID'], month: f.r.Month, note: 'from ' + gs.map((g) => g.id).join(', ') });
      }
    }
  }
}

// A pending invoice or unsettled order added as an adjustment (Row ID "AJ|…") and now posted in CJI3: its codes move
// to the posted row, which has the same Row ID without "AJ|".
function carryPosted(gone, fresh, at, warnings) {
  const byId = new Map(fresh.map((f) => [f.r['Row ID'], f]));
  for (const g of gone) {
    const f = g.id.startsWith('AJ|') && byId.get(g.id.slice(3));
    if (!f || !['PKG', 'MNL', 'Cost element code'].some((c) => g.codes[c])) continue;
    for (const c of CODING) if (g.codes[c]) f.row.getCell(at[c]).value = g.codes[c];
    statusCell(f.row, at);
    warnings.push({ type: 'Codes carried over', id: f.r['Row ID'], month: f.r.Month, note: 'from ' + g.id });
  }
}

// Changes must be seen on the one sheet, not only in the hidden Warnings: a note on the Amount of each such row.
// A run that brings nothing new keeps the last notes, so importing the same files twice loses nothing.
function markChanges(ws, at, warnings) {
  const rows = new Map();
  ws.eachRow((row, n) => {
    if (n === 1) return;
    rows.set(text(row.getCell(at['Row ID']).value), row);
    const cell = row.getCell(at.Amount);
    if (noteText(cell).startsWith(MARK)) delete cell._comment; // ExcelJS has no call to remove a note
  });
  const said = new Map();
  for (const w of warnings)
    if (['Changed', 'Possible reversal', GONE].includes(w.type))
      (said.get(w.id) || said.set(w.id, []).get(w.id)).push(`${w.type}: ${w.note}`);
  for (const [id, lines] of said) {
    const cell = rows.get(id).getCell(at.Amount);
    if (!noteText(cell)) cell.note = [MARK, ...lines].join('\n'); // a person's own note stays
  }
}

// Puts this month's rows into the workbook (a new one, or last month's with the people's codes). Returns what changed.
function updateRegister(wb, rows) {
  const ws = wb.getWorksheet('Register');
  if (!ws) throw new Error('Register: the workbook has no "Register" sheet');
  const at = headerOf(ws),
    byId = new Map(),
    copies = [],
    warnings = [];
  let last = 1,
    noId = 0;
  ws.eachRow((row, n) => {
    if (n === 1) return;
    last = Math.max(last, n);
    const id = text(row.getCell(at['Row ID']).value);
    if (!id) noId++;
    else if (byId.has(id)) copies.push(`${id} (rows ${byId.get(id).number} and ${n})`);
    else byId.set(id, row);
  });
  if (copies.length) throw new Error('Register: these Row IDs are on more than one row (a copied row?): ' + copies.slice(0, 5).join(', '));
  if (noId) warnings.push({ type: 'Row without a Row ID', id: '', note: noId + ' row(s) added by hand – left as they are, not counted' });

  const old = new Map(); // what the rows said before this run
  for (const [id, row] of byId) {
    const o = { id, codes: {}, cents: cents(amountOf(row.getCell(at.Amount).value)) };
    for (const c of ['Month', 'Source', 'WBS element', 'Order', 'PO']) o[c] = text(row.getCell(at[c]).value);
    for (const c of CODING) o.codes[c] = text(row.getCell(at[c]).value);
    old.set(id, o);
  }
  // only the months from the first to the last these SAP files hold can lose a row
  const span = rows
      .filter((r) => !isAdj(r.Source))
      .map((r) => r.Month)
      .sort(),
    inSpan = (m) => m >= span[0] && m <= span[span.length - 1];
  // detail rows of a month with no detail at all in the new files: a part download, not a real loss
  for (const [source, file] of Object.entries(DETAIL)) {
    const have = new Set(rows.filter((r) => r.Source === source).map((r) => r.Month)),
      lost = [...old.values()].filter((o) => o.Source === source && o.cents && inSpan(o.Month) && !have.has(o.Month));
    if (lost.length)
      throw new Error(
        `Register: ${file} has nothing for ${[...new Set(lost.map((o) => o.Month))].sort().join(', ')} but last month's register has – download ${file} for all months`
      );
  }
  rows = rows.map((r) => ({ ...r }));
  keepNumbers(rows, old);
  const before = byId.size,
    ids = new Set(rows.map((r) => r['Row ID'])),
    fresh = [],
    lostRows = [];
  const opposite = new Map(); // WBS | GL | material | amount of the rows already there, to point at reversals
  const likeKey = (wbs, gl, mat, c) => [wbs, gl, mat, c].join('|');
  for (const [id, row] of byId) {
    const g = (c) => text(row.getCell(at[c]).value);
    if (!isAdj(g('Source')))
      opposite.set(likeKey(g('WBS element'), g('GL'), g('Material'), cents(amountOf(row.getCell(at.Amount).value))), id);
  }
  let added = 0,
    changed = 0,
    gone = 0;
  for (const r of rows) {
    let row = byId.get(r['Row ID']);
    if (row) {
      const diffs = [];
      for (const c of WATCHED) {
        const cell = row.getCell(at[c]).value,
          was = c === 'Amount' ? cents(amountOf(cell)) : text(cell),
          now = c === 'Amount' ? cents(r[c]) : str(r[c]);
        if (was !== now)
          diffs.push(c === 'Amount' ? `Amount ${was / 100} → ${now / 100}` : `${c} ${was || '(blank)'} → ${now || '(blank)'}`);
      }
      if (diffs.length) {
        changed++;
        warnings.push({ type: 'Changed', id: r['Row ID'], month: r.Month, note: diffs.join('; ') });
      }
      for (const c of DATA) row.getCell(at[c]).value = cellValue(c, r[c]);
      const blank = (c) => text(row.getCell(at[c]).value) === '';
      // codes the tool already has fill blank cells only: what a person typed stays
      for (const c of CODING) if (c !== 'Include' && r[c] && blank(c)) row.getCell(at[c]).value = r[c];
      // revenue rows written as "Yes" before and never touched since
      if (r.Part === 'Excluded' && ['PKG', 'MNL', 'Cost element code'].every(blank)) row.getCell(at.Include).value = 'No';
    } else {
      row = ws.getRow(++last);
      for (const c of DATA) row.getCell(at[c]).value = cellValue(c, r[c]);
      row.getCell(at['Row ID']).value = r['Row ID'];
      styleRow(row, at);
      for (const c of CODING) if (r[c]) row.getCell(at[c]).value = r[c];
      if (!r.Include) row.getCell(at.Include).value = 'Yes';
      fresh.push({ r, row });
      row.getCell(at.Amount).numFmt = '#,##0.00';
      row.getCell(at['Posting date']).numFmt = 'yyyy-mm-dd';
      added++;
      const back = opposite.get(likeKey(r['WBS element'], r.GL, r.Material, -cents(r.Amount)));
      if (back && cents(r.Amount) !== 0 && !isAdj(r.Source))
        warnings.push({ type: 'Possible reversal', id: r['Row ID'], month: r.Month, note: 'same WBS and GL, opposite amount of ' + back });
    }
    statusCell(row, at);
  }
  for (const [id, row] of byId) {
    if (ids.has(id)) continue;
    const month = text(row.getCell(at.Month).value),
      amt = amountOf(row.getCell(at.Amount).value);
    if (!inSpan(month)) continue; // a month these files do not cover: left as it was
    if (text(row.getCell(at.Source).value) !== GONE) {
      gone++;
      warnings.push({ type: GONE, id, month, note: `Amount ${amt} → 0; the row and its codes are kept` });
      row.getCell(at.Amount).value = 0;
      row.getCell(at.Source).value = GONE;
      lostRows.push(old.get(id));
    }
  }
  carryCodes(lostRows, fresh, at, warnings);
  carryPosted(lostRows, fresh, at, warnings);
  const left = [...new Set([...old.values()].map((o) => o.Month).filter((m) => !inSpan(m)))].sort();
  if (left.length) warnings.push({ type: 'Months not in these files', id: '', note: left.join(', ') + ' – left as they were' });
  if (added || changed || gone) markChanges(ws, at, warnings);

  const uncoded = {},
    freshIds = new Set(fresh.map((f) => f.r['Row ID']));
  let total = 0,
    covered = 0,
    included = 0,
    codedRows = 0,
    addedOpen = 0;
  const newest = span[span.length - 1];
  ws.eachRow((row, n) => {
    if (n === 1 || !text(row.getCell(at['Row ID']).value)) return;
    const month = text(row.getCell(at.Month).value),
      c = cents(amountOf(row.getCell(at.Amount).value));
    const adj = isAdj(text(row.getCell(at.Source).value));
    total += c;
    if (inSpan(month) && !adj) covered += c; // the CJI3 tie: the adjustment rows are on top of it
    if (text(row.getCell(at.Include).value).toLowerCase() !== 'no') included += c;
    pickLists(row, at);
    row.hidden = month !== newest; // the sheet opens on the new month
    const done = statusCell(row, at),
      open = !done && text(row.getCell(at.Source).value) !== GONE;
    if (open) uncoded[month] = (uncoded[month] || 0) + 1;
    if (open && freshIds.has(text(row.getCell(at['Row ID']).value))) addedOpen++;
    if (done && text(row.getCell(at.Include).value).toLowerCase() !== 'no') codedRows++;
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: ws.columnCount } };

  const stale = wb.getWorksheet('Warnings');
  if (stale) wb.removeWorksheet(stale.id);
  const wsW = wb.addWorksheet('Warnings', { state: 'hidden' });
  wsW.addRow(['Warning', 'Row ID', 'Month', 'What']);
  for (const w of warnings) wsW.addRow([w.type, w.id, w.month || '', w.note]);
  [22, 36, 10, 70].forEach((w, i) => (wsW.getColumn(i + 1).width = w));

  return {
    before,
    added,
    changed,
    gone,
    warnings,
    uncoded,
    total: total / 100,
    covered: covered / 100,
    included: included / 100,
    codedRows,
    addedOpen,
    newest,
    lineIds: new Map(rows.map((r) => [r['Row ID'], r._ids || []])), // Row ID → the lines behind it
    left,
    filter: { colId: at.Month - 1, month: newest },
  };
}

module.exports = { COLUMNS, CODING, GONE, PART, registerRows, newBook, headerOf, updateRegister, setFilter, isAdj, text };
