'use strict';
// Links from the Cost Register to the source files in the same folder (owner, 29 Dec 2026). ExcelJS cannot write them, so
// the parts Excel needs are added to the written file: one "external link" per source file. A formula names the n-th file
// of the list as '[n]Data'!$A:$A.

const { unzip, zip, crcAdd } = require('./lean');

const ENC = new TextEncoder(),
  DEC = new TextDecoder();
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// the file name as Excel writes it: spaces and other letters as %xx, but & stays as it is (G&A)
const fileUri = (name) => encodeURI(name).replace(/#/g, '%23');
const stored = (name, text) => {
  const data = ENC.encode(text);
  return { name, method: 0, usize: data.length, crc: (crcAdd(-1, data) ^ -1) >>> 0, data };
};
const textOf = async (e) => {
  if (!e.method) return DEC.decode(e.data);
  const s = new Response(e.data).body.pipeThrough(new DecompressionStream('deflate-raw'));
  return DEC.decode(await new Response(s).arrayBuffer());
};

// buf: the .xlsx ExcelJS wrote; names: the linked files, in the order the formulas count them; sheet: the sheet read in each
async function addLinks(buf, names, sheet = 'Data') {
  if (!names || !names.length) return buf;
  const entries = unzip(new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength));
  const edit = async (name, change) => {
    const i = entries.findIndex((e) => e.name === name);
    if (i < 0) throw new Error(`links: ${name} is not in the workbook`);
    const before = await textOf(entries[i]),
      after = change(before);
    if (after === before) throw new Error(`links: could not add to ${name}`);
    entries[i] = stored(name, after);
  };
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  names.forEach((file, i) => {
    const n = i + 1;
    entries.push(
      stored(
        `xl/externalLinks/externalLink${n}.xml`,
        `${HEAD}<externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><externalBook xmlns:r="${R}" r:id="rId1">` +
          `<sheetNames><sheetName val="${xml(sheet)}"/></sheetNames><sheetDataSet><sheetData sheetId="0"/></sheetDataSet></externalBook></externalLink>`
      ),
      stored(
        `xl/externalLinks/_rels/externalLink${n}.xml.rels`,
        `${HEAD}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/externalLinkPath" Target="${xml(fileUri(file))}" TargetMode="External"/></Relationships>`
      )
    );
  });
  const ids = names.map((_, i) => `rIdLink${i + 1}`);
  await edit('xl/_rels/workbook.xml.rels', (t) =>
    t.replace(
      '</Relationships>',
      ids.map((id, i) => `<Relationship Id="${id}" Type="${R}/externalLink" Target="externalLinks/externalLink${i + 1}.xml"/>`).join('') +
        '</Relationships>'
    )
  );
  // Excel wants the list right after the sheets
  await edit('xl/workbook.xml', (t) =>
    t.replace(
      '</sheets>',
      `</sheets><externalReferences>${ids.map((id) => `<externalReference r:id="${id}"/>`).join('')}</externalReferences>`
    )
  );
  await edit('[Content_Types].xml', (t) =>
    t.replace(
      '</Types>',
      names
        .map(
          (_, i) =>
            `<Override PartName="/xl/externalLinks/externalLink${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/>`
        )
        .join('') + '</Types>'
    )
  );
  return zip(entries);
}

module.exports = { addLinks };
