'use strict';
// Browser entry of the Register Builder (bundled by tools/build-builder.js; XLSX is a global of the page)
const E = require('./engine');
const X = require('./export');
globalThis.Builder = {
  VERSION: E.VERSION,
  KIND_LABEL: E.KIND_LABEL,
  NO_MAP: E.NO_MAP,
  ymLong: E.ymLong,
  sapDate: E.sapDate,
  readFile(f) {
    try {
      return E.readFile(f);
    } catch (e) {
      return { name: f.name, kind: 'ignore', err: String(e.message || e), rows: 0 };
    }
  },
  plan: E.plan,
  exportBook: (P) => X.exportBook(P, 'blob'),
  exportMaps: (P) => X.exportMaps(P, 'blob'),
};
