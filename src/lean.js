'use strict';
// A big Data sheet written as text. ExcelJS holds every cell as several objects until the file is written – gigabytes on a
// project of tens of thousands of lines. Here each finished row is turned into its XML at once, kept as bytes and dropped
// from the workbook; when ExcelJS has written the file (everything but those rows), they are put back into the sheet.
// The cells, styles and formulas are the same; only the text cells are written "in line" instead of through the shared list.

const ENC = new TextEncoder(),
  DEC = new TextDecoder();
const able = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

const colL = (n) => {
  let s = '';
  for (; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
// eslint-disable-next-line no-control-regex
const BAD = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xml = (s) =>
  String(s)
    .replace(BAD, '')
    .replace(/[&<>"']/g, (c) => ESC[c]);
const serial = (d) => d.getTime() / 86400000 + 25569; // Excel's day number

// one cell: the value as ExcelJS would write it; s is a stand-in ("@3") until the real style numbers are known
function cellXml(ref, v, s) {
  const open = `<c r="${ref}"${s}`;
  if (v === null || v === undefined) return s ? open + '/>' : '';
  if (typeof v === 'number') return Number.isFinite(v) ? `${open}><v>${v}</v></c>` : open + '/>';
  if (typeof v === 'string') return `${open} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  if (typeof v === 'boolean') return `${open} t="b"><v>${v ? 1 : 0}</v></c>`;
  if (v instanceof Date) return `${open}><v>${serial(v)}</v></c>`;
  if (v.formula !== undefined) {
    const f = `<f>${xml(v.formula)}</f>`,
      r = v.result;
    if (r === undefined || r === null) return `${open}>${f}</c>`;
    if (typeof r === 'string') return `${open} t="str">${f}<v>${xml(r)}</v></c>`;
    if (typeof r === 'boolean') return `${open} t="b">${f}<v>${r ? 1 : 0}</v></c>`;
    return `${open}>${f}<v>${r instanceof Date ? serial(r) : r}</v></c>`;
  }
  if (v.richText) return cellXml(ref, v.richText.map((x) => x.text).join(''), s);
  return cellXml(ref, String(v.text !== undefined ? v.text : v), s);
}

// the value getter leaves an empty result out: ask the cell for it
const valueOf = (cell) => {
  const v = cell.value;
  return v && v.formula !== undefined ? { formula: v.formula, result: cell.result } : v;
};

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crcAdd = (crc, b) => {
  for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 255] ^ (crc >>> 8);
  return crc;
};
const through = async (stream, how) => new Uint8Array(await new Response(stream.pipeThrough(how)).arrayBuffer());
const streamOf = (b) =>
  new ReadableStream({
    start(c) {
      c.enqueue(b);
      c.close();
    },
  });

// the zip ExcelJS wrote: its entries with their packed bytes as they are
function unzip(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let e = buf.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('lean: not a zip');
  const out = [];
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i; i--) {
    const nl = v.getUint16(p + 28, true),
      at = v.getUint32(p + 42, true),
      csize = v.getUint32(p + 20, true),
      from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out.push({
      name: DEC.decode(buf.subarray(p + 46, p + 46 + nl)),
      method: v.getUint16(p + 10, true),
      crc: v.getUint32(p + 16, true),
      usize: v.getUint32(p + 24, true),
      data: buf.subarray(from, from + csize),
    });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
// the pieces of a zip file, in order – the entries' bytes are not copied
function zipParts(entries) {
  const parts = [],
    dir = [];
  let at = 0;
  const rec = (size, fill) => {
    const b = new Uint8Array(size),
      v = new DataView(b.buffer);
    fill(v, b);
    return b;
  };
  for (const x of entries) {
    const name = ENC.encode(x.name);
    const common = (v, o) => {
      v.setUint16(o, 0x0800, true); // names in UTF-8
      v.setUint16(o + 2, x.method, true);
      v.setUint32(o + 4, 0x00210000, true); // 1-Jan-1980
      v.setUint32(o + 8, x.crc >>> 0, true);
      v.setUint32(o + 12, x.data.length, true);
      v.setUint32(o + 16, x.usize, true);
      v.setUint16(o + 20, name.length, true);
    };
    const head = rec(30 + name.length, (v, b) => {
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      common(v, 6);
      b.set(name, 30);
    });
    const from = at;
    dir.push(
      rec(46 + name.length, (v, b) => {
        v.setUint32(0, 0x02014b50, true);
        v.setUint16(4, 20, true);
        v.setUint16(6, 20, true);
        common(v, 8);
        v.setUint32(42, from, true);
        b.set(name, 46);
      })
    );
    parts.push(head, x.data);
    at += head.length + x.data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0);
  const end = rec(22, (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, entries.length, true);
    v.setUint16(10, entries.length, true);
    v.setUint32(12, size, true);
    v.setUint32(16, at, true);
  });
  return [...parts, ...dir, end];
}
function zip(entries) {
  const parts = zipParts(entries),
    all = new Uint8Array(parts.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of parts) {
    all.set(b, o);
    o += b.length;
  }
  return all;
}
// files [{name, data}] into one download: stored as they are (an Excel file is already packed)
const zipFiles = (files) =>
  zipParts(files.map((f) => ({ name: f.name, data: f.data, method: 0, usize: f.data.length, crc: (crcAdd(-1, f.data) ^ -1) >>> 0 })));

// the rows of one sheet, put back where they were: before the first row ExcelJS wrote after them
async function fill(entry, sheet, styleOf) {
  const text = DEC.decode(entry.method ? await through(streamOf(entry.data), new DecompressionStream('deflate-raw')) : entry.data);
  // the marker row tells which style number each stand-in got, then goes
  const m = new RegExp(`<row r="${sheet.mark}"[^>]*>(.*?)</row>`, 's').exec(text),
    ids = [];
  if (m) for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"(?: s="(\d+)")?/g)) ids.push(c[2] || '0');
  let body = m ? text.slice(0, m.index) + text.slice(m.index + m[0].length) : text;
  const last = Math.max(sheet.last, ...[...body.matchAll(/<row r="(\d+)"/g)].map((x) => +x[1]));
  body = body.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:${colL(sheet.cols)}${last}"/>`);
  let cut = body.indexOf('</sheetData>');
  for (const r of body.matchAll(/<row r="(\d+)"/g))
    if (+r[1] > sheet.first) {
      cut = r.index;
      break;
    }
  const head = body.slice(0, cut),
    tail = body.slice(cut);
  let i = -1,
    crc = -1,
    usize = 0;
  const source = new ReadableStream({
    pull(c) {
      let b;
      if (i < 0) b = ENC.encode(head);
      else if (i < sheet.chunks.length) {
        b = ENC.encode(DEC.decode(sheet.chunks[i]).replace(/ s="@(\d+)"/g, (_, n) => ` s="${ids[+n]}"`));
        sheet.chunks[i] = null;
      } else b = ENC.encode(tail);
      crc = crcAdd(crc, b);
      usize += b.length;
      c.enqueue(b);
      if (++i > sheet.chunks.length) c.close();
    },
  });
  const data = await through(source, new CompressionStream('deflate-raw'));
  return { name: entry.name, method: 8, crc: (crc ^ -1) >>> 0, usize, data };
}

function wrap(wb) {
  const io = wb.xlsx,
    write = io.writeBuffer.bind(io);
  io.writeBuffer = async (opt) => {
    for (const s of wb.__lean) {
      s.flush();
      if (!s.first) continue;
      s.drop();
      s.mark = Math.max(s.ws.rowCount, s.last) + 2;
      [...s.styles.values()].forEach((x, i) => {
        const c = s.ws.getCell(s.mark, i + 1);
        c.value = 0;
        c.style = x.style;
      });
    }
    const raw = await write(opt),
      entries = unzip(new Uint8Array(raw.buffer || raw, raw.byteOffset || 0, raw.byteLength));
    for (const s of wb.__lean) {
      if (!s.first) continue;
      const i = entries.findIndex((x) => x.name === `xl/worksheets/sheet${s.ws.id}.xml`);
      entries[i] = await fill(entries[i], s, s.styles);
    }
    const out = zip(entries);
    return typeof Buffer === 'function' && Buffer.from ? Buffer.from(out.buffer) : out;
  };
}

// lean(wb, ws).row(r): row r is complete – nothing reads or changes its cells after this. Rows are given in order, no gaps.
function lean(wb, ws) {
  if (!able()) return { row() {} };
  if (!wb.__lean) {
    wb.__lean = [];
    wrap(wb);
  }
  let parts = [];
  const s = {
    ws,
    first: 0,
    last: 0,
    cols: 1,
    styles: new Map(),
    chunks: [],
    drop() {
      if (s.last) delete ws._rows[s.last - 1];
    },
    flush() {
      if (parts.length) s.chunks.push(ENC.encode(parts.join('')));
      parts = [];
    },
    row(r) {
      const row = ws.getRow(r);
      let x = `<row r="${r}"`;
      if (row.height) x += ` ht="${row.height}" customHeight="1"`;
      if (row.hidden) x += ' hidden="1"';
      if (row.outlineLevel) x += ` outlineLevel="${row.outlineLevel}"`;
      x += '>';
      row._cells.forEach((cell) => {
        if (!cell) return;
        const col = +cell.col,
          key = JSON.stringify(cell.style || {});
        let st = s.styles.get(key);
        if (!st) s.styles.set(key, (st = { n: s.styles.size, style: cell.style }));
        x += cellXml(colL(col) + r, valueOf(cell), key === '{}' ? '' : ` s="@${st.n}"`);
        if (col > s.cols) s.cols = col;
      });
      parts.push(x + '</row>');
      // the row before goes now: the newest stays, so that a sheet filled with addRow() still knows where the next one goes
      s.drop();
      if (!s.first) s.first = r;
      s.last = r;
      if (parts.length >= 500) s.flush();
    },
  };
  wb.__lean.push(s);
  return s;
}
// a sheet of more than a few thousand cells, in a workbook made for a download (wb.leanOn); a small one stays as it is
const slimSheet = (ws, cells) => (ws.workbook.leanOn && cells > 4000 ? lean(ws.workbook, ws) : null);
module.exports = { lean, slimSheet, zipFiles, unzip, zip, crcAdd };
