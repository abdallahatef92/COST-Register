// =====================================================================================  top bar: cut date, VAT, undo, import / save / export
const CUTS = (() => {
  let mx = 0;
  for (let i = 0; i < N; i++) if (!UNS[i] && L.d[i] > mx) mx = L.d[i];
  const lim = Math.floor(mx / 100) * 100 + 99;
  const c = META.cuts.filter((x) => +x.replace(/-/g, '') <= lim);
  return c.length ? c : META.cuts;
})(); // no cut date after the last CJI3 posting
if (!CUTS.includes(ST.cut)) ST.cut = CUTS[CUTS.length - 1];
$('cut').innerHTML = CUTS.map((c) => `<option value="${c}">${dLong(c)}</option>`).join('');
$('cut').onchange = (e) => {
  ST.cut = e.target.value;
  after('Cut date ' + e.target.selectedOptions[0].text);
};
$('vat').onchange = (e) => {
  ST.vat = e.target.value;
  $('vatFrom').style.display = ST.vat === 'Include VAT before date' ? '' : 'none';
  after('VAT: ' + ST.vat);
};
$('vatFrom').onchange = (e) => {
  ST.vatFrom = e.target.value;
  after('VAT date ' + ST.vatFrom);
};
$('bUndo').onclick = doUndo;
$('bRedo').onclick = doRedo;
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches('input[type=search]')) {
    e.preventDefault();
    doUndo();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    doRedo();
  }
  if (e.key === '/' && !e.target.matches('input')) {
    e.preventDefault();
    $('q')?.focus();
  }
  if (e.key === 'Escape') {
    sel.clear();
    $('drawer').classList.remove('open');
    $('pop').classList.remove('show');
    render();
  }
});
const norm = (t) =>
  String(t ?? '')
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s*([-+*/()])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
$('bImport').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const fs = [...e.target.files]; // several at once: e.g. the Material report and the Subcontractor report
  e.target.value = '';
  const said = [];
  for (const f of fs) said.push(await importCodes(f));
  if (said.length > 1) toast('Imported – ' + said.join(' · '));
};
// a codes file / a report with Coding sheets (this register's, or the earlier Material / Subcontractor reports) → codes; returns the message
async function importCodes(f) {
  try {
    if (f.name.toLowerCase().endsWith('.json')) {
      const s = JSON.parse(await f.text());
      const n = applySnap(s, true);
      undo = [];
      redo = [];
      after(`Loaded ${f.name}: codes of ${n} items`);
      return `${f.name}: codes of ${n} items`;
    }
    const data = new Uint8Array(await f.arrayBuffer()),
      // a Cost Report of this Tool carries the codes as they were
      own = Engine.reportCodes({ name: f.name, data });
    if (own) {
      const s = JSON.parse(new TextDecoder().decode(own));
      if (
        s.project &&
        s.project !== META.project &&
        !confirm(`${f.name} is a report of project ${s.project} – this register is ${META.project}.\n\nRead its codes anyway?`)
      )
        return f.name + ': another project (' + s.project + ') – not read';
      const n = applySnap(s, true);
      undo = [];
      redo = [];
      after(`Loaded ${f.name}: codes of ${n} items`);
      return `${f.name}: codes of ${n} items`;
    }
    const wb = XLSX.read(data, { type: 'array' }),
      ch = [];
    if (wb.Sheets.Summary && wb.Sheets.Summary.A2 && META.project) {
      const rp = (String(wb.Sheets.Summary.A2.v || '').match(/^([A-Z0-9]{2,8})\b/) || [])[1];
      if (
        rp &&
        rp !== META.project &&
        !confirm(`${f.name} is a report of project ${rp} – this register is ${META.project}.\n\nRead its codes anyway?`)
      )
        return f.name + ': another project (' + rp + ') – not read';
    }
    let matched = 0,
      sheets = 0;
    // the live register (steps preview): its Coding sheets and Lines keep the codes as they were at the export (hidden columns),
    // so a code is read only where it was changed in Excel – not where the tool changed it since. Each difference is kept in
    // ST.xlBack: changed in Excel · in the tool · in both (the Home view of it comes later).
    const xb = { at: new Date().toISOString(), file: f.name, items: [], lines: [] },
      incN = (v) => (/^no$/i.test(v) ? 'No' : /^yes$/i.test(v) ? 'Yes' : v);
    let xbOn = false;
    const both = new Set(); // the changes (index in ch) of codes changed in both Excel and the tool since the export
    // Coding sheets: this register's own export ('<bucket> Coding', 'Coding'), and the reports of the earlier offline tools –
    // Subcontract Cost Report ('Coding': Service, Description, DIV, PKG, MNL, Cost element) and Inventory report ('Coding': Material, CSI = the PKG, MNL, Cost element)
    const hdrOf = (n) => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }),
        hi = rows.findIndex((r) => (r.includes('PKG') || r.includes('CSI')) && r.includes('MNL'));
      return { rows, hi, h: hi >= 0 ? rows[hi].map((x) => String(x).trim()) : [] };
    };
    const old = [];
    // the Data tab of the earlier reports holds the code of every line: an item takes the code that carries most of its amount
    // (the Coding sheet can lag behind the Data tab, or be blank where the lines are coded) – the Coding sheet only where Data has nothing
    const dMain = { mat: null, sub: null };
    let fromData = 0;
    if (wb.SheetNames.includes('Data')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets.Data, { header: 1, defval: '' }),
        h = (rows[0] || []).map((x) => String(x).trim()),
        c = (n) => h.indexOf(n),
        kind = c('PKG') < 0 || c('MNL') < 0 ? '' : c('Material') >= 0 ? 'mat' : c('Service') >= 0 && c('Description') >= 0 ? 'sub' : '';
      if (kind) {
        const acc = new Map(),
          cel = c('Cost element'),
          dv = c('DIV'),
          am = c('Amount');
        for (const r of rows.slice(1)) {
          const o = {
            pkg: String(r[c('PKG')]).trim(),
            mnl: String(r[c('MNL')]).trim(),
            ce: cel >= 0 ? String(r[cel]).trim() : '',
            div: dv >= 0 ? String(r[dv]).trim() : '',
          };
          if (!o.pkg && !o.mnl && !o.ce) continue;
          const k = kind === 'mat' ? String(r[c('Material')]).trim() : String(r[c('Service')]).trim() + '|' + norm(r[c('Description')]),
            v = JSON.stringify(o),
            m = acc.get(k) || new Map();
          m.set(v, (m.get(v) || 0) + Math.abs(+r[am] || 0) + 1e-6);
          acc.set(k, m);
        }
        dMain[kind] = new Map([...acc].map(([k, m]) => [k, JSON.parse([...m].sort((x, y) => y[1] - x[1])[0][0])]));
      }
    }
    BK.forEach((b, bi) => {
      let name = wb.SheetNames.find((n) => n === codingSheet(b.id) || n === b.short + ' Coding'); // full name (5.39) or the short one of older files
      if (!name && wb.SheetNames.includes('Coding')) {
        const t = hdrOf('Coding');
        if (t.hi >= 0 && ((bi === MATI && t.h.includes('Material')) || (isSub(bi) && t.h.includes('Service') && !t.h.includes('Material'))))
          name = 'Coding';
      }
      if (!name) return;
      const { rows, hi, h } = hdrOf(name);
      if (hi < 0) return;
      sheets++;
      if (name === 'Coding' && !h.includes('Item key')) old.push(b.short);
      const c = (n) => h.indexOf(n),
        cp = c('PKG') >= 0 ? c('PKG') : c('CSI'),
        ce = c('Cost element code') >= 0 ? c('Cost element code') : c('Cost element'),
        byKey = new Map(),
        bySd = new Map(),
        bySvc = new Map(),
        byMat = new Map();
      for (const r of rows.slice(hi + 1)) {
        const o = {
          pkg: String(r[cp] ?? '').trim(),
          mnl: String(r[c('MNL')] ?? '').trim(),
          ce: ce >= 0 ? String(r[ce] ?? '').trim() : '',
          inc: c('Include') >= 0 ? incN(String(r[c('Include')]).trim()) : '',
          div: c('DIV') >= 0 ? String(r[c('DIV')]).trim() : '',
        };
        const xc = (n) => (c(n + ' at export') >= 0 ? String(r[c(n + ' at export')] ?? '').trim() : null);
        if (xc('PKG') !== null) {
          o.x = { pkg: xc('PKG'), mnl: xc('MNL'), ce: xc('Cost element code'), inc: incN(xc('Include')) };
          xbOn = true;
        }
        if (!o.x && !o.pkg && !o.mnl && !o.ce && !o.div) continue;
        if (c('Item key') >= 0 && r[c('Item key')]) byKey.set(String(r[c('Item key')]), o);
        if (isSub(bi) && c('Service') >= 0) {
          const sv = String(r[c('Service')]).trim();
          bySd.set(sv + '|' + norm(r[c('Description')]), o);
          const k = JSON.stringify(o),
            pv = bySvc.get(sv);
          bySvc.set(sv, pv === undefined ? { k, o } : pv && pv.k === k ? pv : null);
        } // one service, one set of codes – else only Service + Description match
        if (bi === MATI && c('Material') >= 0) byMat.set(String(r[c('Material')]).trim(), o);
      }
      b.items.forEach((it) => {
        const sv = isSub(bi) ? bySvc.get(it.vals[1]) : null,
          od =
            bi === MATI && dMain.mat
              ? dMain.mat.get(String(it.vals[3]).trim())
              : isSub(bi) && dMain.sub
                ? dMain.sub.get(it.vals[1] + '|' + norm(it.vals[2]))
                : null,
          o =
            od ||
            byKey.get(it.k) ||
            (isSub(bi)
              ? bySd.get(it.vals[1] + '|' + norm(it.vals[2])) || (sv ? sv.o : null)
              : bi === MATI
                ? byMat.get(String(it.vals[3]).trim())
                : null);
        if (!o) return;
        matched++;
        if (od) fromData++;
        ['pkg', 'mnl', 'ce', 'inc', 'div'].forEach((fl) => {
          if (fl === 'div' && !isSub(bi)) return;
          if (o.x && o.x[fl] !== undefined) {
            // read only what was changed in Excel; a blank never wipes a code
            const cv = (v) => (fl === 'inc' ? incN(v) : canon(fl, v)),
              exp = cv(o.x[fl]),
              xl = cv(o[fl] || ''),
              tool = cv(String(it[fl] ?? ''));
            if (!xl || xl === exp) {
              if (tool !== exp) xb.items.push([b.id, it.k, fl, exp, xl, tool, 'tool']);
              return;
            }
            const isB = tool !== exp && tool !== xl;
            xb.items.push([b.id, it.k, fl, exp, xl, tool, isB ? 'both' : 'excel']);
            if (isB) both.add(ch.length);
          }
          if (o[fl]) ch.push({ t: 'item', bi, ii: it.ii, f: fl, v: o[fl] });
        });
      });
    });
    // the Data sheet of the earlier Material report: one row per issue line with its code (Material doc. + Material).
    // CJI3 keeps the material document in "Ref. document number": a line coded other than its material gets that code on the line.
    let dataLines = 0;
    if (L.ref && MATI >= 0 && wb.SheetNames.includes('Data')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets.Data, { header: 1, defval: '' }),
        h = (rows[0] || []).map((x) => String(x).trim()),
        c = (n) => h.indexOf(n);
      if (c('Material doc.') >= 0 && c('Material') >= 0 && c('PKG') >= 0 && c('MNL') >= 0) {
        const by = new Map(),
          cel = c('Cost element'),
          am = c('Amount');
        for (const r of rows.slice(1)) {
          const o = {
            pkg: String(r[c('PKG')]).trim(),
            mnl: String(r[c('MNL')]).trim(),
            ce: cel >= 0 ? String(r[cel]).trim() : '',
            a: Math.abs(+r[am] || 0),
          };
          if (!o.pkg && !o.mnl && !o.ce) continue;
          const k = String(r[c('Material doc.')]).trim() + '|' + String(r[c('Material')]).trim(),
            pv = by.get(k);
          if (!pv || o.a > pv.a) by.set(k, o); // one material document split over codes: the larger part
        }
        const itemNow = new Map(); // the item codes after this import
        ch.forEach((x) => {
          if (x.t === 'item' && x.bi === MATI) itemNow.set(x.ii + '|' + x.f, x.v);
        });
        const items = BK[MATI].items;
        for (let i = 0; i < N; i++) {
          if (L.b[i] !== MATI || !S[L.ref[i]]) continue;
          const it = items[L.it[i]],
            o = by.get(S[L.ref[i]] + '|' + String(it.vals[3]).trim());
          if (!o) continue;
          let n = 0;
          ['pkg', 'mnl', 'ce'].forEach((fl) => {
            const iv = itemNow.has(it.ii + '|' + fl) ? itemNow.get(it.ii + '|' + fl) : it[fl] || '';
            if (o[fl] && o[fl] !== iv) {
              ch.push({ t: 'line', i, f: fl, v: o[fl] });
              n++;
            }
          });
          if (n) dataLines++;
        }
      }
    }
    // the live register's Lines: the Line columns are your line codes (typed); a code typed over the formula of the PKG / MNL /
    // Cost element code / Include column counts as a line code too
    let liveLines = false;
    if (wb.SheetNames.includes('Lines')) {
      const ws = wb.Sheets.Lines,
        rg = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1'),
        cl = (r, c) => (c === undefined ? null : ws[XLSX.utils.encode_cell({ r, c })] || null),
        tv = (x) => (x && x.v !== undefined && x.v !== null ? String(x.v).trim() : '');
      let hr = -1,
        H = {};
      for (let r = rg.s.r; r <= Math.min(rg.e.r, 12) && hr < 0; r++) {
        const m = {};
        for (let c = rg.s.c; c <= rg.e.c; c++) {
          const t = tv(cl(r, c));
          if (t && m[t] === undefined) m[t] = c;
        }
        if (m['Line ID'] !== undefined && m['Line PKG'] !== undefined) {
          hr = r;
          H = m;
        }
      }
      if (hr >= 0) {
        liveLines = true;
        const ix2 = new Map(L.id.map((id, i) => [id, i]));
        for (let r = hr + 1; r <= rg.e.r; r++) {
          const i = ix2.get(tv(cl(r, H['Line ID'])));
          if (i === undefined) continue;
          const it = BK[L.b[i]].items[L.it[i]],
            cur = lnO(i) || {},
            ov = OVR[L.id[i]] || {};
          [
            ['PKG', 'Line PKG', 'pkg'],
            ['MNL', 'Line MNL', 'mnl'],
            ['Cost element code', 'Line cost element code', 'ce'],
            ['Include', 'Line Include', 'inc'],
          ].forEach(([eh, lh, fl]) => {
            const nv = (v) => (fl === 'inc' ? incN(v) : canon(fl, v)),
              v = nv(tv(cl(r, H[lh]))),
              ex = H[lh + ' at export'] !== undefined ? nv(tv(cl(r, H[lh + ' at export']))) : null,
              tool = nv(String(ov[fl] ?? ''));
            if (ex !== null) xbOn = true;
            if (!v) {
              const e = cl(r, H[eh]);
              if (e && !e.f && tv(e)) {
                const t = nv(tv(e)),
                  now = nv(String(cur[fl] !== undefined ? cur[fl] : (it[fl] ?? '')));
                if (t !== now) {
                  xb.lines.push([L.id[i], fl, ex || '', t, tool, tool !== (ex || '') ? 'both' : 'excel']);
                  if (tool !== (ex || '')) both.add(ch.length);
                  ch.push({ t: 'line', i, f: fl, v: t });
                }
              } else if (ex !== null && tool !== ex) xb.lines.push([L.id[i], fl, ex, '', tool, 'tool']);
              return;
            }
            if (ex !== null && v === ex) {
              if (tool !== ex) xb.lines.push([L.id[i], fl, ex, v, tool, 'tool']);
              return;
            }
            if (ex !== null) {
              xb.lines.push([L.id[i], fl, ex, v, tool, tool !== ex && tool !== v ? 'both' : 'excel']);
              if (tool !== ex && tool !== v) both.add(ch.length);
            }
            ch.push({ t: 'line', i, f: fl, v });
          });
        }
      }
    }
    if (!liveLines && wb.SheetNames.includes('Lines')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets.Lines, { header: 1, defval: '' }),
        hi = rows.findIndex((r) => r.includes('Line ID') && r.includes('Item PKG'));
      if (hi >= 0) {
        const h = rows[hi],
          c = (n) => h.indexOf(n),
          ix2 = new Map(L.id.map((id, i) => [id, i]));
        for (const r of rows.slice(hi + 1)) {
          const i = ix2.get(String(r[c('Line ID')]));
          if (i === undefined) continue;
          [
            ['PKG', 'Item PKG', 'pkg'],
            ['MNL', 'Item MNL', 'mnl'],
            ['Cost element code', 'Item CE', 'ce'],
            ['Include', 'Item Include', 'inc'],
          ].forEach(([n, ni, fl]) => {
            const v = String(r[c(n)]).trim(),
              was = String(r[c(ni)]).trim();
            if (v !== was) ch.push({ t: 'line', i, f: fl, v });
          });
        }
      }
    }
    const lo = wb.SheetNames.includes('Line overrides') ? XLSX.utils.sheet_to_json(wb.Sheets['Line overrides'], { defval: '' }) : [];
    const ix = new Map(L.id.map((id, i) => [id, i]));
    lo.forEach((r) => {
      const i = ix.get(String(r['Line ID']));
      if (i === undefined) return;
      [
        ['PKG', 'pkg'],
        ['MNL', 'mnl'],
        ['Cost element code', 'ce'],
        ['Include', 'inc'],
      ].forEach(([n, fl]) => {
        if (String(r[n]).trim()) ch.push({ t: 'line', i, f: fl, v: String(r[n]).trim() });
      });
    });
    if (!sheets) {
      toast('No Coding sheet found in ' + f.name);
      return f.name + ': no Coding sheet';
    }
    // the live register: Summary B4 is the cut date; the PKG names typed on Lists
    let cutMsg = '',
      cutNew = false,
      names = 0;
    const SM = wb.Sheets.Summary,
      live = !!(SM && /^Cut date/.test(String((SM.A4 || {}).v || '')));
    if (live && SM.B4 && typeof SM.B4.v === 'number') {
      const iso = new Date(Math.round((SM.B4.v - 25569) * 864e5)).toISOString().slice(0, 10);
      if (iso !== ST.cut && CUTS.includes(iso)) {
        ST.cut = iso;
        $('cut').value = iso;
        cutNew = true;
        cutMsg = ', cut date ' + dLong(iso) + ' (Summary B4)';
      } else if (iso !== ST.cut) cutMsg = ', B4 ' + iso + ' is not a cut date of this register – kept ' + dLong(ST.cut);
    }
    if (live && wb.Sheets.Lists) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets.Lists, { header: 1, defval: '' }),
        hi = rows.findIndex((r) => r.includes('PKG name'));
      if (hi >= 0) {
        const cP = rows[hi].indexOf('PKG'),
          cN = rows[hi].indexOf('PKG name');
        rows.slice(hi + 1).forEach((r) => {
          const c = canon('pkg', String(r[cP] ?? '').trim()),
            n = String(r[cN] ?? '').trim();
          if (c && n && n !== pkgLabel(c)) {
            psPk()[c] = { ...(psPk()[c] || {}), n };
            names++;
          }
        });
      }
      if (names) {
        persist();
        logIt('PKG names from ' + f.name + ' (Lists)', names);
        lists();
      }
    }
    if (xbOn) {
      const k = (a, t) => a.filter((x) => x[x.length - 1] === t).length;
      ['excel', 'tool', 'both'].forEach((t) => (xb[t] = k(xb.items, t) + k(xb.lines, t)));
      // a code changed in both: one simple question for all of them – use the Excel codes or keep the tool codes
      xb.win = 'excel';
      if (
        both.size &&
        !confirm(
          `${both.size} code${both.size === 1 ? ' was' : 's were'} changed in both Excel and the tool since the export.\n\nOK = use the Excel codes\nCancel = keep the tool codes`
        )
      ) {
        xb.win = 'tool';
        [...both].sort((x, y) => y - x).forEach((j) => ch.splice(j, 1));
      }
      ST.xlBack = { ...xb, cut: ST.cut };
    }
    change(ch, 'Imported ' + f.name);
    if (cutNew) after('Cut date ' + dLong(ST.cut) + ' (from ' + f.name + ')');
    const msg = `${f.name}${old.length ? ' (earlier ' + old.join(' / ') + ' report)' : ''}: ${matched} items matched on ${sheets} Coding sheet${sheets === 1 ? '' : 's'}${lo.length ? ', ' + lo.length + ' line overrides' : ''}${fromData ? ' (' + fromData + ' coded from its Data tab)' : ''}${dataLines ? ', ' + dataLines + ' lines with their own code from the Data tab' : ''}${cutMsg}${names ? ', ' + names + ' PKG names' : ''}${xbOn ? ` · changed in Excel ${xb.excel}, in the tool ${xb.tool}, in both ${xb.both}${xb.both ? ' (' + (xb.win === 'tool' ? 'tool' : 'Excel') + ' codes kept)' : ''}` : ''}`;
    toast('Imported ' + msg + ' (blank cells never wipe a code)');
    return msg;
  } catch (err) {
    toast('Could not read ' + f.name + ': ' + err.message);
    return f.name + ': could not read';
  }
}
const dl = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
const stamp = () => new Date().toISOString().slice(0, 10);
try {
  localStorage.removeItem('cr-focus');
} catch (e) {}
$('bSave').onclick = () => {
  if (AS.h && AS.st === 'ok') asWrite();
  dl(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }), `CostRegister_codes_${META.project}_${stamp()}.json`);
  setDirty(0);
  renderStatus();
  toast("Codes saved to a file – keep it with this month's files");
};
// ---- light Excel report (values, formatted)
// the full register, from any page; a report page's own table: its 'Export this table' button (#bXpX)
$('bExport').onclick = async () => {
  // the top bar always exports the whole register (owner 5.41); a page's own table has its 'Export this table' button
  try {
    localStorage.setItem(JOBK(), ST.cut); // Monthly job › step 5: the report of this cut was exported
  } catch (e) {
    /* this browser only */
  }
  renderJob(); // step 5 turns Done at once, also with the panel open
  toast('Building the Excel report…');
  await new Promise((r) => setTimeout(r, 30));
  // the steps preview writes the live register (src/liveexport.js) and adds the value sheets below after its own
  const wb = LIVE_XL ? liveBook() : new ExcelJS.Workbook(),
    NAVY = 'FF1F3864',
    GOLD = 'FFBF8F00',
    bd = { style: 'thin', color: { argb: 'FFD9D9D9' } },
    box = { top: bd, bottom: bd, left: bd, right: bd },
    A = 'Arial';
  const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }),
    hx = (c) => 'FF' + c.replace('#', '').toUpperCase(),
    NUM = '#,##0;[Red]-#,##0;"-"',
    NUM2 = '#,##0.00;[Red]-#,##0.00;"-"';
  const title = (ws, t, n) => {
    ws.getCell('A1').value = t;
    ws.getCell('A1').font = { name: A, bold: true, size: 14, color: { argb: NAVY } };
    ws.getCell('A2').value = n;
    ws.getCell('A2').font = { name: A, size: 9, color: { argb: 'FF7F7F7F' } };
  };
  const head = (ws, row, labels, gold = []) => {
    labels.forEach((l, i) => {
      const c = ws.getCell(row, i + 1);
      c.value = l;
      c.font = { name: A, bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      c.fill = fill(gold.includes(l) ? GOLD : NAVY);
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = box;
    });
    ws.getRow(row).height = 30;
  };
  const put = (ws, row, vals, fmts = {}, o = {}) =>
    vals.forEach((v, i) => {
      const c = ws.getCell(row, i + 1);
      c.value = v === '' ? null : v;
      c.border = box;
      c.font = { name: A, size: 10, bold: !!o.bold, color: o.color ? { argb: o.color } : undefined };
      if (fmts[i]) c.numFmt = fmts[i];
      if (o.fill) c.fill = fill(o.fill);
    });
  const note = `Codes in blue can be edited here and imported back into the app (or given to the next build as last report) · ${META.project} · cut date ${ST.cut} (report month ${R.repLab}) · ${ST.vat}${ST.vat === 'Include VAT before date' ? ' ' + ST.vatFrom : ''} · exported ${new Date().toLocaleString()} from the Cost Register Tool __VER__ · ${LIVE_XL ? 'values – the live sheets are Summary, Expenses, GL, WBS, PKG summary, the Coding sheets, Lines and Checks' : 'values (not live)'}`;
  let r;
  // Summary (the live workbook has its own: Summary … Checks are not added again)
  if (!LIVE_XL) {
    const ws = wb.addWorksheet('Summary', { properties: { tabColor: { argb: NAVY } } });
    title(ws, 'Project Cost Register — ' + META.project, note);
    [
      ['Previous', R.toDate - R.thisM],
      ['This month · ' + R.repLab, R.thisM],
      ['To date', R.toDate],
      ['Pending', R.pend],
      ['Excluded', R.excl],
      ['Difference to CJI3', R.diff],
    ].forEach(([l, v], i) => {
      const a = ws.getCell(4, i + 1),
        b2 = ws.getCell(5, i + 1);
      a.value = l;
      a.font = { name: A, bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      a.fill = fill(i === 1 ? GOLD : i === 5 ? 'FFC00000' : NAVY);
      a.alignment = { horizontal: 'center', wrapText: true };
      b2.value = r2(v);
      b2.numFmt = i === 5 ? NUM2 : NUM;
      b2.font = { name: A, bold: true, size: 13, color: { argb: NAVY } };
      b2.alignment = { horizontal: 'center' };
      b2.border = box;
    });
    ws.getRow(4).height = 30;
    r = 7;
    ws.getCell(r, 1).value = 'Cost by bucket';
    ws.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
    r++;
    head(ws, r, ['Bucket', 'Opening', 'Previous', 'This month', 'To date', '% of to date', 'Pending', 'Excluded']);
    r++;
    BK.forEach((b, bi) => {
      const a = R.bkP[bi],
        td = a.slice(0, NP - 1).reduce((s, v) => s + v, 0),
        tm = R.rep > 0 ? a[R.rep] : 0;
      put(ws, r, [b.id, r2(a[0]), r2(td - tm), r2(tm), r2(td), R.toDate ? td / R.toDate : 0, r2(a[NP - 1]), r2(R.bkExc[bi])], {
        1: NUM,
        2: NUM,
        3: NUM,
        4: NUM,
        5: '0.0%',
        6: NUM,
        7: NUM,
      });
      r++;
    });
    put(
      ws,
      r,
      ['Total', r2(R.tot[0]), r2(R.toDate - R.thisM), R.thisM, R.toDate, 1, R.pend, R.excl],
      { 1: NUM, 2: NUM, 3: NUM, 4: NUM, 5: '0.0%', 6: NUM, 7: NUM },
      { bold: true, fill: 'FFDDEBF7' }
    );
    r += 2;
    ws.getCell(r, 1).value = 'Cost per month';
    ws.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
    r++;
    head(ws, r, ['Month', ...BK.map((b) => b.short), 'Total']);
    r++;
    PER.slice(0, NP - 1).forEach((p, k) => {
      if (k > 0 && R.rep > 0 && k > R.rep) return;
      put(
        ws,
        r,
        [p, ...BK.map((b, bi) => r2(R.bkP[bi][k])), r2(R.tot[k])],
        Object.fromEntries(BK.map((b, j) => [j + 1, NUM]).concat([[BK.length + 1, NUM]])),
        k === R.rep ? { fill: 'FFFFF2CC', bold: true } : {}
      );
      r++;
    });
    r++;
    ws.getCell(r, 1).value = 'Reconciliation to CJI3';
    ws.getCell(r, 1).font = { name: A, bold: true, size: 12, color: { argb: NAVY } };
    r++;
    [
      ['CJI3 cost', META.cost],
      ['– To date (counted up to the cut date)', R.toDate],
      ['– Pending', R.pend],
      ['– Excluded', R.excl],
      ...(DEPI >= 0 ? [['– Depreciation excluded', R.depExc]] : []),
      ['– Client deductions', R.cdOut],
      ['+ VAT included', R.vatIn],
      ...(HASUNS
        ? [
            ['+ CJI3 difference: ZINTC1 orders not yet settled, included', R.unsInK.o],
            ['+ CJI3 difference: pending subcontractor invoices, included', R.unsInK.c],
          ]
        : []),
      ['Difference (must be 0)', R.diff],
    ].forEach(([l, v], i, arr) => {
      put(ws, r, [l, r2(v)], { 1: NUM2 }, i === arr.length - 1 ? { bold: true } : {});
      r++;
    });
    ws.getColumn(1).width = 34;
    for (let c = 2; c <= BK.length + 2; c++) ws.getColumn(c).width = 15;
    ws.views = [{ showGridLines: false }];
    // Expenses: PKG › Bucket › Item
    const we = wb.addWorksheet('Expenses', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } });
    title(we, 'Expenses — PKG › Bucket › Item', note);
    head(we, 4, ['PKG / Bucket / Item', 'Description', 'MNL', 'Cost element code', ...PER, 'To date']);
    r = 5;
    const er = [...R.exp.values()].filter((e) => e.p.some((v) => Math.abs(v) > 0.005)),
      pk = [...new Set(er.map((e) => e.pkg))].sort((a, b2) => (a === '') - (b2 === '') || a.localeCompare(b2)),
      nf = Object.fromEntries(PER.map((p, k) => [k + 4, NUM]).concat([[NP + 4, NUM]]));
    const sumP = (es) => {
      const t = new Array(NP).fill(0);
      es.forEach((e) =>
        e.p.forEach((v, k) => {
          t[k] += v;
        })
      );
      return t;
    };
    pk.forEach((p, j) => {
      const es = er.filter((e) => e.pkg === p),
        col = p ? hx(SOFT[j % SOFT.length]) : 'FFFFE699',
        t = sumP(es);
      put(we, r, [p || '(no PKG yet)', '', '', '', ...t.map(r2), r2(t.slice(0, NP - 1).reduce((s, v) => s + v, 0))], nf, {
        bold: true,
        fill: col,
      });
      r++;
      BK.forEach((b, bi) => {
        const eb = es.filter((e) => e.b === bi);
        if (!eb.length) return;
        const tb = sumP(eb);
        put(we, r, ['   ' + b.id, eb.length + ' items', '', '', ...tb.map(r2), r2(tb.slice(0, NP - 1).reduce((s, v) => s + v, 0))], nf, {
          bold: true,
        });
        we.getRow(r).outlineLevel = 1;
        r++;
        eb.sort((x, y) => x.ii - y.ii).forEach((e) => {
          const it = b.items[e.ii];
          put(
            we,
            r,
            [
              '      ' + itemCode(it),
              itemDesc(it) + (e.hand ? '  (hand-coded)' : ''),
              e.mnl,
              e.ce,
              ...Array.from(e.p).map(r2),
              r2(e.p.slice(0, NP - 1).reduce((s, v) => s + v, 0)),
            ],
            nf
          );
          we.getRow(r).outlineLevel = 2;
          r++;
        });
      });
    });
    const tAll = sumP(er);
    put(we, r, ['TOTAL counted', '', '', '', ...tAll.map(r2), r2(tAll.slice(0, NP - 1).reduce((s, v) => s + v, 0))], nf, {
      bold: true,
      fill: 'FFDDEBF7',
    });
    [30, 44, 8, 14].forEach((w, i) => {
      we.getColumn(i + 1).width = w;
    });
    for (let c = 5; c <= NP + 5; c++) we.getColumn(c).width = 13;
    we.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];
  }
  // GL and WBS (values, to the cut date)
  if (!LIVE_XL) {
    const sumP = (a, k0, k1) => {
        let x = 0;
        for (let k = k0; k <= k1; k++) x += a[k];
        return x;
      },
      cols = [...PER, 'To date'];
    const g = new Map();
    for (let i = 0; i < N; i++) {
      if (!R.inc[i]) continue;
      const k = S[L.ce[i]];
      let x = g.get(k);
      if (!x) g.set(k, (x = { name: S[L.cen[i]], p: new Float64Array(NP), bk: new Set() }));
      x.p[R.per[i]] += R.amt[i];
      x.bk.add(BK[L.b[i]].short);
    }
    const wg = wb.addWorksheet('GL', { properties: { tabColor: { argb: NAVY } } });
    title(wg, 'GL overview – cost by cost element', note);
    head(wg, 4, ['Cost element', 'Cost element name', 'Bucket(s)', ...cols]);
    let rr = 5;
    [...g]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .forEach(([k, x]) => {
        put(
          wg,
          rr,
          [k, x.name, [...x.bk].join(', '), ...Array.from(x.p).map(r2), r2(sumP(x.p, 0, NP - 2))],
          Object.fromEntries(cols.map((c, j) => [j + 3, NUM]))
        );
        rr++;
      });
    const tg = new Array(NP).fill(0);
    g.forEach((x) =>
      x.p.forEach((v, k) => {
        tg[k] += v;
      })
    );
    put(
      wg,
      rr,
      ['TOTAL cost', '', '', ...tg.map(r2), r2(tg.slice(0, NP - 1).reduce((a, v) => a + v, 0))],
      Object.fromEntries(cols.map((c, j) => [j + 3, NUM])),
      { bold: true, fill: 'FFDDEBF7' }
    );
    [14, 30, 26].forEach((wd, i) => {
      wg.getColumn(i + 1).width = wd;
    });
    for (let c = 4; c <= NP + 4; c++) wg.getColumn(c).width = 13;
    wg.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: false }];
    const anc = (code) => {
      const i = code.indexOf('.');
      if (i < 0) return [code];
      const out = [code.slice(0, i)],
        re = /[.\-]/g;
      re.lastIndex = i + 1;
      let mm;
      while ((mm = re.exec(code))) out.push(code.slice(0, mm.index));
      out.push(code);
      return [...new Set(out)];
    };
    const nodes = new Map();
    for (let i = 0; i < N; i++) {
      if (!R.inc[i]) continue;
      const a = anc(S[L.wbs[i]] || '(no WBS)');
      a.forEach((c, d) => {
        let x = nodes.get(c);
        if (!x) nodes.set(c, (x = { d: d + 1, p: new Float64Array(NP), kids: new Set() }));
        x.p[R.per[i]] += R.amt[i];
        if (d) nodes.get(a[d - 1]).kids.add(c);
      });
    }
    const ww = wb.addWorksheet('WBS', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } });
    title(ww, 'WBS overview – cost by WBS element (each level includes everything below it)', note);
    head(ww, 4, ['WBS element', 'Name', ...cols]);
    rr = 5;
    const walk = (c) => {
      const x = nodes.get(c);
      put(
        ww,
        rr,
        ['   '.repeat(x.d - 1) + c, META.wbsNames[c] || '', ...Array.from(x.p).map(r2), r2(sumP(x.p, 0, NP - 2))],
        Object.fromEntries(cols.map((cc, j) => [j + 2, NUM])),
        x.d <= 2 ? { bold: true, fill: x.d === 1 ? 'FFDCE6F2' : 'FFE9EFF7' } : {}
      );
      ww.getRow(rr).outlineLevel = Math.min(7, x.d - 1);
      rr++;
      [...x.kids].sort().forEach(walk);
    };
    [...nodes]
      .filter(([, x]) => x.d === 1)
      .map(([c]) => c)
      .sort()
      .forEach(walk);
    [34, 40].forEach((wd, i) => {
      ww.getColumn(i + 1).width = wd;
    });
    for (let c = 3; c <= NP + 3; c++) ww.getColumn(c).width = 13;
    ww.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];
  }
  {
    const wr = wb.addWorksheet('Your rules', { properties: { tabColor: { argb: 'FFC55A11' } } });
    wr.addRow(['Cost element', 'Cost element name', 'Document type', 'WBS starts with', 'Bucket', 'G&A sub-group']);
    ST.rules.forEach((x) => wr.addRow([x.ce || '', x.cen || '', x.type || '', x.wbs || '', x.bucket || '', x.sub || '']));
    wr.getRow(1).font = { name: A, bold: true };
    [14, 26, 12, 18, 22, 22].forEach((wd, i) => {
      wr.getColumn(i + 1).width = wd;
    });
  }
  // Material groups by month
  if (MATI >= 0 && hasFam(BK[MATI])) {
    const wf = wb.addWorksheet('Material groups', {
      properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } },
    });
    title(wf, 'Material – families › groups, cost per month', note);
    const cols = [...PER.slice(0, NP - 1), 'To date'];
    head(wf, 4, ['Family / group', 'Items', ...cols]);
    let rr = 5;
    const its = BK[MATI].items.filter((x) => x.inc !== 'No'),
      F = new Map();
    its.forEach((it) => {
      const f = famOf(it.grp);
      const e = F.get(f) || F.set(f, new Map()).get(f);
      (e.get(it.grp) || e.set(it.grp, []).get(it.grp)).push(it);
    });
    const sumP = (a) => {
        const t = new Array(NP - 1).fill(0);
        a.forEach((it) => {
          for (let k = 0; k < NP - 1; k++) t[k] += it.p[k];
        });
        return t;
      },
      nfm = Object.fromEntries(cols.map((c, j) => [j + 3, NUM]));
    [...F]
      .sort(
        (a, b) => sumP([...b[1].values()].flat()).reduce((x, y) => x + y, 0) - sumP([...a[1].values()].flat()).reduce((x, y) => x + y, 0)
      )
      .forEach(([f, gm]) => {
        const all = [...gm.values()].flat(),
          t = sumP(all);
        put(wf, rr, [f, all.length, ...t.map(r2), r2(t.reduce((x, y) => x + y, 0))], nfm, { bold: true, fill: 'FFE4EAF3' });
        rr++;
        [...gm]
          .sort((a, b) => sumP(b[1]).reduce((x, y) => x + y, 0) - sumP(a[1]).reduce((x, y) => x + y, 0))
          .forEach(([g, a]) => {
            const tg = sumP(a);
            put(wf, rr, ['   ' + grpTail(g), a.length, ...tg.map(r2), r2(tg.reduce((x, y) => x + y, 0))], nfm);
            wf.getRow(rr).outlineLevel = 1;
            rr++;
          });
      });
    wf.getColumn(1).width = 36;
    wf.getColumn(2).width = 8;
    for (let c = 3; c <= cols.length + 2; c++) wf.getColumn(c).width = 13;
    wf.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];
  }
  // Subcontractor packages (the Review) and work-item rates
  if (SUBI >= 0) {
    const D0 = pkData(),
      P = pkRates(),
      list = D0.list,
      wp = wb.addWorksheet('PKG names', { properties: { tabColor: { argb: NAVY } } });
    title(wp, 'Subcontractor packages – review', note);
    head(wp, 4, ['Package', 'Name', 'POs', 'Work items', 'To date', 'This month', 'Last month', 'Coded %', 'Work items with spread ≥ 10%']);
    let rr = 5;
    [...list.map((x) => [x.c, x.n]), ['', 'Not allocated']].forEach(([c, n]) => {
      const ps = D0.pos.filter((p) => (c ? p.codes.includes(c) : p.code === '')),
        m = P.get(c);
      put(
        wp,
        rr,
        [
          c || '–',
          n || '',
          ps.length,
          m ? m.size : 0,
          r2(ps.reduce((x, p) => x + p.amt, 0)),
          r2(ps.reduce((x, p) => x + p.sep, 0)),
          r2(ps.reduce((x, p) => x + p.prv, 0)),
          c ? pkCoded(m) / 100 : '',
          c && m ? [...m.values()].filter((w) => w.sp >= 10).length : '',
        ],
        { 4: NUM, 5: NUM, 6: NUM, 7: '0%' }
      );
      rr++;
    });
    [12, 26, 8, 11, 15, 14, 14, 10, 14].forEach((w, i) => {
      wp.getColumn(i + 1).width = w;
    });
    wp.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
    const wr2 = wb.addWorksheet('Subcontractor rates', { properties: { tabColor: { argb: NAVY } } });
    title(wr2, 'Subcontractor – rate per work item and package (invoiced rate, every PO)', note);
    head(
      wr2,
      4,
      [
        'Package',
        'Type of works',
        'Service',
        'Work item',
        'Unit',
        'Qty',
        'POs',
        'Average',
        'Lowest',
        'Highest',
        'Spread',
        'Final',
        'MNL',
        'Cost element',
        'Status',
      ],
      ['MNL', 'Cost element']
    );
    rr = 5;
    [...P]
      .sort((a, b) => (a[0] === '') - (b[0] === '') || String(a[0]).localeCompare(String(b[0])))
      .forEach(([c, m]) =>
        [...m.values()]
          .filter((w) => w.np)
          .sort((x, y) => y.amt - x.amt)
          .forEach((w) => {
            put(
              wr2,
              rr,
              [
                c || '–',
                String(w.it.vals[0]).replace(/^مقاولين-\s?/, ''),
                w.it.vals[1],
                w.it.vals[2],
                w.it.vals[3],
                w.q,
                w.np,
                w.avg,
                w.mn,
                w.mx,
                w.sp / 100,
                w.lr,
                w.it.mnl || '',
                w.it.ce || '',
                statusOf(w.it),
              ],
              { 5: '#,##0.###', 7: NUM2, 8: NUM2, 9: NUM2, 10: '0%', 11: NUM2 }
            );
            rr++;
          })
      );
    [10, 22, 12, 44, 7, 12, 6, 12, 12, 12, 9, 12, 10, 8, 14, 11].forEach((w, i) => {
      wr2.getColumn(i + 1).width = w;
    });
    wr2.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
    wr2.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(5, rr - 1), column: 16 } };
  }
  // Material group rates (a dot per material in the Tool)
  if (MATI >= 0) {
    const last = R.rep > 0 ? R.rep : NM,
      G = new Map(),
      GN = META.grpNames || {};
    BK[MATI].items.forEach((it) => {
      if (it.inc === 'No') return;
      let q = 0,
        a = 0;
      for (let p = 1; p <= last; p++)
        if (it.q[p] > 1e-9 && it.p[p] > 0) {
          q += it.q[p];
          a += it.p[p];
        }
      if (!q) return;
      const k = (it.vals[2] || '(none)') + '|' + (it.vals[5] || '');
      const g = G.get(k) || G.set(k, { code: it.vals[2] || '(none)', u: it.vals[5] || '', grp: it.grp, r: [], q: 0, a: 0 }).get(k);
      g.r.push(a / q);
      g.q += q;
      g.a += a;
    });
    const wm = wb.addWorksheet('Material rates', { properties: { tabColor: { argb: NAVY } } });
    title(wm, 'Material – rate per material group (rate to date of each material in it)', note);
    head(wm, 4, [
      'Material group',
      'Name',
      'Division',
      'Unit',
      'Materials',
      'Qty to date',
      'Average',
      'Lowest',
      'Highest',
      'Spread',
      'Mixed items',
      'To date',
    ]);
    let rr = 5;
    [...G.values()]
      .sort((x, y) => y.a - x.a)
      .forEach((g) => {
        const mn = Math.min(...g.r),
          mx = Math.max(...g.r),
          mixed = g.r.length > 1 && mn > 0 && mx / mn > 5;
        put(
          wm,
          rr,
          [
            g.code,
            GN[g.code] || '',
            grpTail(g.grp),
            g.u,
            g.r.length,
            g.q,
            g.a / g.q,
            mn,
            mx,
            mixed ? '' : g.r.length > 1 && mn > 0 ? mx / mn - 1 : '',
            mixed ? 'yes' : '',
            r2(g.a),
          ],
          { 5: '#,##0.###', 6: NUM2, 7: NUM2, 8: NUM2, 9: '0%', 11: NUM }
        );
        rr++;
      });
    [14, 28, 24, 7, 10, 13, 12, 12, 12, 9, 10, 15].forEach((w, i) => {
      wm.getColumn(i + 1).width = w;
    });
    wm.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
    wm.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(5, rr - 1), column: 12 } };
  }
  if (!LIVE_XL) {
    const wp2 = wb.addWorksheet('PKG summary', { properties: { tabColor: { argb: NAVY }, outlineProperties: { summaryBelow: false } } }),
      D = psData(),
      T = R.toDate || 1,
      th = { style: 'thin', color: { argb: 'FF9AA5B5' } },
      md = { style: 'medium', color: { argb: 'FF1B2A41' } },
      bx = { top: th, bottom: th, left: th, right: th };
    const cell = (r, c, v, o = {}) => {
      const x = wp2.getCell(r, c);
      x.value = v;
      x.font = { name: A, size: 11, bold: !!o.b, color: { argb: o.fc || 'FF1B2A41' }, underline: !!o.u };
      x.border = o.bd || bx;
      if (o.f) x.fill = fill(o.f);
      if (o.n) x.numFmt = o.n;
      x.alignment = {
        horizontal: o.h || (typeof v === 'number' ? 'right' : 'left'),
        vertical: 'middle',
        wrapText: !!o.w,
        indent: o.i || 0,
      };
      return x;
    };
    cell(1, 1, 'Project');
    cell(1, 2, META.project, { b: 1 });
    cell(2, 1, 'Cut off Date');
    cell(2, 2, dLong(ST.cut), { b: 1 });
    wp2.mergeCells(1, 3, 2, 4);
    cell(1, 3, 'Cost Report Grand Summary', { b: 1, h: 'center', fc: 'FF1F3864' });
    wp2.getCell(1, 3).font = { name: A, size: 14, bold: true, color: { argb: 'FF1F3864' } };
    wp2.mergeCells(3, 2, 3, 4);
    cell(3, 1, '');
    cell(3, 2, 'KEY::  AC : Actual Cost – accumulated to the cut-off date, ties to CJI3', { w: 1 });
    wp2.getRow(3).height = 30;
    wp2.getCell(5, 1).value = 'A- Actual Cost to date';
    wp2.getCell(5, 1).font = { name: A, bold: true, underline: true, size: 12 };
    const Y = 'FFFFE9A8';
    wp2.mergeCells(6, 1, 7, 1);
    wp2.mergeCells(6, 2, 7, 2);
    wp2.mergeCells(6, 3, 6, 4);
    cell(6, 1, 'Package', { b: 1, f: Y, h: 'center' });
    cell(6, 2, 'Package', { b: 1, f: Y, h: 'center' });
    cell(6, 3, 'Current Status', { b: 1, f: Y, h: 'center' });
    cell(7, 3, 'AC', { b: 1, f: Y, h: 'center' });
    cell(7, 4, 'Share', { b: 1, f: Y, h: 'center' });
    wp2.getRow(6).height = 24;
    wp2.getRow(7).height = 22;
    let rr = 8;
    const line = (a, b2, v, o, lvl) => {
      cell(rr, 1, a, { b: o.b || o.code, f: o.cf || o.f, fc: o.fc });
      cell(rr, 2, b2, { b: o.b, f: o.f, fc: o.fc, i: o.i });
      cell(rr, 3, r2(v), { b: o.b || o.code, f: o.f, fc: o.fc, n: '#,##0;[Red]-#,##0;"-"' });
      cell(rr, 4, v / T, { b: o.b, f: o.f, fc: o.fc, n: '0.0%;[Red]-0.0%;"-"' });
      if (lvl) wp2.getRow(rr).outlineLevel = lvl;
      rr++;
    };
    const NV = 'FF1F3864',
      GR = 'FFD5D9E0',
      GN = 'FFDCEBD5',
      LG = 'FFF1F7EE';
    const sec = (s2, label, groups) => {
      const ga = groups.map((g) => g.c.reduce((x, c) => x + ((D.rows.get(s2 + '|' + c) || {}).a || 0), 0)),
        sa = ga.reduce((x, y) => x + y, 0);
      line(label, label, sa, { b: 1, f: NV, fc: 'FFFFFFFF' });
      groups.forEach((g, gi) => {
        line('', g.n, ga[gi], { b: 1, f: GR }, 1);
        g.c.forEach((c) => {
          const r = D.rows.get(s2 + '|' + c);
          if (!r && !ST.psAll) return;
          line(c, psName(c, r, s2), r ? r.a : 0, { code: 1, cf: GN }, 2);
          if (r)
            [...r.m].forEach(([m, mv]) => {
              line('   ' + m, '', mv.a, { cf: LG, fc: 'FF595959', i: 1 }, 3);
              if (s2 === 'D')
                [...mv.m].forEach(([ce, cv]) => line('      ' + ce, ceName(cv, ce, c), cv.a, { cf: LG, fc: 'FF7F7F7F', i: 2 }, 4));
            });
        });
      });
      const lp = s2 === 'D' ? 'U|' : 'J|',
        us = [...D.rows].filter(([k]) => k.startsWith(lp));
      if (us.length) {
        const ua = us.reduce((x, y) => x + y[1].a, 0);
        line('', (s2 === 'D' ? 'PKGs' : 'Indirect cost elements') + ' not in a group', ua, { b: 1, f: 'FFFFF1D6' }, 1);
        us.forEach(([k, r]) => line(k.slice(2), psName(k.slice(2), r, lp[0]), r.a, { code: 1, cf: GN }, 2));
        return sa + ua;
      }
      return sa;
    };
    const da = sec('D', 'Direct', D.cfg.direct),
      ia = sec('I', 'Indirect', D.cfg.indirect);
    line('', 'Not allocated – no PKG yet', D.na, { b: 1, f: 'FFFCE4D6', fc: 'FF9B2C2C' });
    line('', 'Total', da + ia + D.na, { b: 1, f: Y, fc: 'FF9B2C2C' });
    for (let c = 1; c <= 4; c++) {
      wp2.getCell(rr - 1, c).border = { ...bx, top: md, bottom: md };
      wp2.getCell(6, c).border = { ...bx, top: md };
      wp2.getCell(7, c).border = { ...bx, bottom: md };
    }
    [16, 80, 22, 12].forEach((w, i) => {
      wp2.getColumn(i + 1).width = w;
    });
    wp2.views = [{ state: 'frozen', ySplit: 7, showGridLines: false }];
    wp2.pageSetup = {
      paperSize: 8,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '6:7',
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    };
  }
  {
    budExport(wb); // Budget: a summary tab and a tab per PKG (when the cost report was read)
    const wl2 = wb.addWorksheet('Your changes', { properties: { tabColor: { argb: 'FF5F6B7A' } } });
    wl2.addRow(['Date', 'Time', 'Change', 'Cells', 'Cut date']);
    ST.log
      .slice()
      .reverse()
      .forEach((x) =>
        wl2.addRow([
          x.at.slice(0, 10),
          new Date(x.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          x.label,
          x.n,
          x.cut || '',
        ])
      );
    wl2.getRow(1).font = { name: A, bold: true };
    [12, 8, 70, 8, 12].forEach((w, i) => {
      wl2.getColumn(i + 1).width = w;
    });
  }
  {
    const wc2 = wb.addWorksheet('Coding rules', { properties: { tabColor: { argb: 'FFC55A11' } } });
    wc2.addRow(['Applies to', 'Group / service', 'PKG', 'MNL', 'Cost element']);
    Object.entries(ST.crules).forEach(([k, r]) =>
      wc2.addRow([k[0] === 'm' ? 'Material group' : 'Subcontractor service', k.slice(2), r.pkg || '', r.mnl || '', r.ce || ''])
    );
    wc2.getRow(1).font = { name: A, bold: true };
    [22, 18, 10, 10, 8, 14].forEach((w, i) => {
      wc2.getColumn(i + 1).width = w;
    });
  }
  // one Coding sheet per bucket (readable as "last report" by the register build)
  if (!LIVE_XL)
    BK.forEach((b, bi) => {
      const wc = wb.addWorksheet(codingSheet(b.id), { properties: { tabColor: { argb: GOLD } } });
      title(wc, bkName(b.id) + ' Coding', note);
      const cf = codeF(bi),
        labs = [
          ...b.cols,
          ...cf.map((f) => (f === 'ce' ? (isSub(bi) ? 'Cost element' : 'Cost element code') : FN[f])),
          'Status',
          'Include',
          ...(b.qty ? ['Qty to date', 'Rate'] : []),
          'To date',
          'This month',
          'Pending',
          'Lines',
          ...(bi === MATI ? ['Names (CJI3)'] : []),
          'Item key',
        ];
      head(wc, 4, labs, ['DIV', 'PKG', 'MNL', 'Cost element', 'Cost element code', 'Include']);
      let rr = 5,
        lastG = null;
      b.items.forEach((it) => {
        const stt = statusOf(it),
          v = [
            ...it.vals,
            ...cf.map((f) => it[f]),
            stt,
            it.inc,
            ...(b.qty ? [r2(it.qtd), Math.abs(it.qtd) > 1e-9 ? it.td / it.qtd : null] : []),
            it.td,
            it.tm,
            it.pe,
            it.n,
            ...(bi === MATI ? [(it.names || []).map((x) => x[0]).join(' · ')] : []),
            it.k,
          ],
          k0 = b.cols.length;
        const fm = {};
        if (b.qty) {
          fm[k0 + cf.length + 2] = '#,##0.00';
          fm[k0 + cf.length + 3] = '#,##0.00';
        }
        const o = k0 + cf.length + 2 + (b.qty ? 2 : 0);
        fm[o] = NUM;
        fm[o + 1] = NUM;
        fm[o + 2] = NUM;
        put(wc, rr, v, fm);
        if (b.tree) wc.getCell(rr, 1).fill = fill(hx(grpCol(it.grp)));
        wc.getCell(rr, k0 + cf.length + 1).fill = fill(stt === 'Coded' ? 'FFE2EFDA' : stt === 'Partly coded' ? 'FFFFF2CC' : 'FFFCE4D6');
        cf.forEach((f, j) => {
          wc.getCell(rr, k0 + j + 1).fill = fill(it[f] ? 'FFEEF3FB' : 'FFFFF0E8');
          wc.getCell(rr, k0 + j + 1).font = { name: A, size: 10, bold: true };
        });
        if (b.tree && it.grp !== lastG) {
          for (let c = 1; c <= labs.length; c++) wc.getCell(rr, c).border = { ...box, top: { style: 'medium', color: { argb: NAVY } } };
          lastG = it.grp;
        }
        wc.getCell(rr, labs.length).font = { name: A, size: 8, color: { argb: 'FF7F7F7F' } };
        rr++;
      });
      labs.forEach((l, i) => {
        wc.getColumn(i + 1).width = /Description|name|Name/.test(l) ? 40 : l === 'Type of works' ? 24 : l === 'Item key' ? 26 : 13;
      });
      wc.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
      wc.autoFilter = { from: { row: 4, column: 1 }, to: { row: rr - 1, column: labs.length } };
    });
  // Lines (all buckets) + line overrides
  if (!LIVE_XL) {
    const wl = wb.addWorksheet('Lines', { properties: { tabColor: { argb: 'FF7F7F7F' } } });
    title(wl, 'Lines — every CJI3 line with its codes', note);
    const LH = [
      'Bucket',
      'Posting date',
      'Period',
      'Item',
      'Description',
      'Name (CJI3)',
      'PO',
      'Subcontractor',
      'Qty',
      'Amount',
      'PKG',
      'MNL',
      'Cost element code',
      'Include',
      'Hand-coded',
      'Document',
      'Type',
      'Cost element',
      'Cost element name',
      'WBS element',
      'Line ID',
      'Item PKG',
      'Item MNL',
      'Item CE',
      'Item Include',
    ];
    head(wl, 4, LH);
    const rowsL = [];
    for (let i = 0; i < N; i++) {
      const b = BK[L.b[i]],
        it = b.items[L.it[i]],
        o = lnO(i) || {},
        g = (f) => (o[f] !== undefined ? o[f] : it[f]);
      rowsL.push([
        b.id,
        L.d[i] ? String(L.d[i]).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : '',
        PER[R.per[i]],
        itemCode(it),
        S[L.desc[i]],
        S[L.name[i]],
        S[L.po[i]],
        S[L.sup[i]],
        L.qty[i] || null,
        r2(R.amt[i]),
        g('pkg'),
        g('mnl'),
        g('ce'),
        g('inc'),
        R.hand[i] ? 'Yes' : '',
        S[L.doc[i]],
        S[L.ty[i]],
        S[L.ce[i]],
        S[L.cen[i]],
        S[L.wbs[i]],
        L.id[i],
        it.pkg,
        it.mnl,
        it.ce,
        it.inc,
      ]);
    }
    wl.addRows(rowsL);
    wl.getColumn(10).numFmt = NUM2;
    wl.getColumn(9).numFmt = '#,##0.###';
    [16, 11, 8, 12, 40, 30, 11, 24, 10, 14, 10, 7, 12, 8, 10, 11, 6, 11, 24, 20, 26, 9, 8, 9, 8].forEach((w, i) => {
      wl.getColumn(i + 1).width = w;
    });
    for (let c = 22; c <= 25; c++) {
      wl.getColumn(c).font = { name: A, size: 8, color: { argb: 'FFA6A6A6' } };
    }
    [11, 12, 13, 14].forEach((c) => {
      wl.getColumn(c).fill = fill('FFEEF3FB');
    });
    wl.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
    wl.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + N, column: LH.length } };
    const wo = wb.addWorksheet('Line overrides', { properties: { tabColor: { argb: 'FFC55A11' } } });
    wo.addRow(['Bucket', 'Line ID', 'PKG', 'MNL', 'Cost element code', 'Include']);
    const ix = new Map(L.id.map((id, i) => [id, i]));
    Object.entries(OVR).forEach(([id, o]) => {
      const i = ix.get(id);
      if (i !== undefined) wo.addRow([BK[L.b[i]].id, id, o.pkg ?? '', o.mnl ?? '', o.ce ?? '', o.inc ?? '']);
    });
    wo.getRow(1).font = { name: A, bold: true };
    [18, 30, 10, 8, 14, 8].forEach((w, i) => {
      wo.getColumn(i + 1).width = w;
    });
  }
  // the trail (owner, 5.39): the file carries what was read, what was decided and every PO – a reviewer needs no Tool to follow it
  {
    const TRAIL = 'FFBF8F00',
      tnote = `${META.project} · cut date ${dLong(ST.cut)} · exported ${dLong(new Date().toISOString())} · difference to CJI3 ${Math.abs(R.diff) < 0.01 ? '0.00 ✓' : fmt2(R.diff)}`,
      trail = (name, t, heads, rows, widths, fmts = {}) => {
        const w = wb.addWorksheet(name, { properties: { tabColor: { argb: TRAIL } }, views: [{ state: 'frozen', ySplit: 4 }] });
        title(w, t, tnote);
        head(w, 4, heads);
        rows.forEach((r, i) => put(w, 5 + i, r, fmts));
        widths.forEach((x, i) => (w.getColumn(i + 1).width = x));
        return w;
      };
    // Data log: every SAP file read, what it covers, how it is merged; then the updates of the data file
    const D = META.dlog || { files: [] },
      KN = {
        cji3: 'CJI3',
        zscprg01: 'ZSCPRG01',
        zscsrv1: 'ZSCSRV1',
        zscd04: 'ZSCD04',
        zintc1: 'ZINTC1',
        mb52: 'MB52',
        me2n: 'ME2N',
        prev: 'Last report',
      };
    const dl = (D.files || []).map((f) => [
      KN[f.src] || f.src,
      f.name || '',
      f.first || '',
      f.last || '',
      f.lastDate ? dLong(f.lastDate) : '',
      f.rows == null ? '' : f.rows,
      f.used == null ? '' : f.used,
      f.cut || '',
      f.merge || '',
    ]);
    if (ST.bud)
      dl.push(['Cost report', ST.bud.file || '', '', '', '', ST.bud.items.length, '', 'Budget', 'read ' + dLong(String(ST.bud.at))]);
    const wdl = trail(
      'Data log',
      'Data log – the SAP reports read',
      ['Report', 'File', 'From', 'To', 'Last posting', 'Rows', 'Rows used', 'Cut type', 'Merged by'],
      dl,
      [12, 40, 10, 10, 14, 10, 10, 14, 44],
      { 5: '#,##0', 6: '#,##0' }
    );
    const bs = typeof dbBuilds === 'function' ? dbBuilds() : [];
    if (bs.length) {
      let r = 6 + dl.length;
      head(wdl, r, ['Updated on', 'Cut date', 'CJI3 cost', 'Files']);
      bs.forEach((b) => put(wdl, ++r, [dLong(b.built), dLong(b.cut), b.cji3_cost || 0, String(b.files || '')], { 2: NUM2 }));
    }
    // Data adjustment: each question, what was decided, what it adds or takes out
    const dec = (m) =>
        !m || m === 'none'
          ? 'not decided'
          : m === 'all'
            ? 'all lines'
            : m === 'pick'
              ? 'the ticked lines'
              : m === 'cut'
                ? 'up to the cut'
                : m,
      adj = [];
    if (HASUNS && R.unsMk && R.unsMk.o.size) adj.push(['Orders not settled (ZINTC1)', dec(ST.uns.mode), R.unsInK.o, 0]);
    if (HASUNS && R.unsMk && R.unsMk.c.size) adj.push(['Pending subcontractor invoices (ZSCPRG01)', dec(ST.unsc.mode), R.unsInK.c, 0]);
    if (HASOWN) {
      const o = ownStats();
      adj.push(['Owner-supplied material', o.noRate ? o.noRate + ' without a rate' : 'every one has a rate', R.ownIn || 0, 0]);
    }
    if (DEPI >= 0) adj.push(['Asset depreciation', dec(ST.depx.mode), 0, R.depExc || 0]);
    if (HASCD)
      adj.push([
        'Client deductions',
        ST.cdx.mode && ST.cdx.mode !== 'none' ? dec(ST.cdx.mode) : 'kept with revenue',
        R.cdIn || 0,
        R.cdOut || 0,
      ]);
    if (R.vatIn) adj.push(['VAT', ST.vat, R.vatIn, 0]);
    if (R.excl) adj.push(['Lines taken out (Coding › Incl. = No)', '', 0, R.excl]);
    if (!adj.length) adj.push(['Nothing to decide this month', '', 0, 0]);
    trail(
      'Data adjustment',
      'Data adjustment – the decisions of the month',
      ['Question', 'Decision', 'Added to the cost', 'Taken out'],
      adj,
      [44, 28, 18, 18],
      { 2: NUM, 3: NUM }
    );
    // PO register: every PO and its status, as on the page (the columns on screen)
    if (SUBI >= 0)
      try {
        const t0 = ST.tab,
          s0 = ST.sub;
        ST.tab = 'sub';
        ST.sub = 'reg';
        let d;
        try {
          d = subDef();
        } finally {
          ST.tab = t0;
          ST.sub = s0;
        }
        const cs = d.cols.filter((c) => c.v && c.k !== 'sel'),
          tx = (v) =>
            typeof v === 'number'
              ? v
              : String(v ?? '')
                  .replace(/<[^>]+>/g, ' ')
                  .trim();
        trail(
          'PO register',
          'PO register – every PO and its status',
          cs.map((c) => c.l),
          d.rows.map((r) => cs.map((c) => tx(c.v(r)))),
          cs.map((c) => Math.max(8, Math.min(40, Math.round((c.w || 90) / 7)))),
          Object.fromEntries(cs.map((c, i) => [i, c.num ? NUM : undefined]).filter((x) => x[1]))
        );
      } catch (e) {
        /* the register can not be built: no PO register sheet */
      }
  }
  // Checks
  if (!LIVE_XL) {
    const wk = wb.addWorksheet('Checks');
    title(wk, 'Checks', note);
    head(wk, 4, ['Check', 'Value']);
    [
      ['Register vs CJI3 cost – difference', R.diff],
      ['Duplicate line keys', META.dupes],
      ['Lines with no bucket', META.unclassified],
      ['Lines typed over', [...R.hand].reduce((s, v) => s + v, 0)],
    ].forEach(([l, v], i) => put(wk, 5 + i, [l, v], { 1: '#,##0.00' }));
    wk.getColumn(1).width = 44;
    wk.getColumn(2).width = 16;
  }
  const buf = await wb.xlsx.writeBuffer();
  dl(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Cost_Register_${META.project}_${R.repLab}_${stamp()}.xlsx`
  );
  toast('Excel report exported (your codes are in it)');
  setDirty(0);
  renderStatus();
};

// Export to Excel of a report page (Expenses 1–4, PO register): the rows and columns as on screen, laid out to read and print.
// A grouped page keeps its heads, each with its items below (outline levels, + / − in Excel); Expenses per month stays a flat list.
document.addEventListener('click', async (e) => {
  if (!e.target.closest('#bXpX') || !(ST.tab === 'xpm' || ST.tab === 'sub' || ST.tab === 'own' || ST.tab === 'adjl' || ST.tab === 'uns'))
    return;
  if (ST.tab === 'adjl') return adjExport(); // a summary sheet and a sheet per kind (owner, 5.28)
  const D = R.D,
    rows = R.rows || [];
  if (!D) return;
  const name =
      ST.tab === 'adjl'
        ? 'Adjustment lines'
        : ST.tab === 'uns'
          ? ST.unsView === 'c'
            ? 'Pending subcontractor invoices'
            : 'Orders not settled'
          : ST.tab === 'own'
            ? 'Owner-supplied material'
            : ST.tab === 'sub'
              ? 'PO register'
              : (XPAGES.find((x) => x[0] === xpPage()) || XPAGES[0])[1],
    tree = !!D.groups && !(ST.tab === 'xpm' && (xpPage() === 'month' || xpPage() === 'lines'));
  const cols = D.cols,
    nC = cols.length,
    F = 'Calibri',
    NAV = 'FF14254A',
    NAV2 = 'FF2F4A7C',
    GOLD = 'FFFFE9A8',
    LINE = 'FFD9DEE7',
    HR = 5; // HR = the column-name row
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cost Register · by A. Atef';
  const PM = ST.tab === 'xpm' && xpPage() === 'month',
    nFz = PM
      ? cols.filter((c) => R.fzL && R.fzL[c.k] !== undefined).length || 1
      : ST.tab === 'uns'
        ? cols.filter((c) => c.fz).length // Add · Month · Invoice / Order stay in view
        : 1;
  const ws = wb.addWorksheet(name.slice(0, 31), {
    views: [{ state: 'frozen', xSplit: nFz, ySplit: HR, showGridLines: false, zoomScale: PM ? 85 : 90 }],
    properties: { tabColor: { argb: NAV }, outlineProperties: { summaryBelow: false } },
    pageSetup: {
      paperSize: 8,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: `${HR - 1}:${HR}`,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: `&L&8${name} – ${META.project}&C&8Page &P of &N&R&8Cost Register · CJI3 is the source` },
  });
  const cut = dLong(ST.cut);
  const txt = (h) =>
    String(h || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }),
    thin = { style: 'thin', color: { argb: LINE } },
    box = { top: thin, bottom: thin, left: thin, right: thin };
  // title block
  ws.mergeCells(1, 1, 1, Math.min(nC, 8));
  const t1 = ws.getCell(1, 1);
  t1.value = PM ? 'Expenses · Per month' : name;
  t1.font = { name: F, size: 18, bold: true, color: { argb: NAV } };
  ws.getRow(1).height = 28;
  ws.mergeCells(2, 1, 2, Math.min(nC, 8));
  const t2 = ws.getCell(2, 1);
  t2.value =
    `${META.project}  ·  cut date ${cut}  ·  ${rows.length.toLocaleString('en-US')} rows  ·  CJI3 is the source  ·  ${PM ? 'adjustments (not in CJI3 yet) in amber italics · the cut month in gold · To date shaded' : D.rpt && D.rpt.hint ? txt(D.rpt.hint) : typeof D.xHint === 'function' ? D.xHint(rows) : D.xHint || ''}`.replace(
      /\s+·\s+$/,
      ''
    );
  t2.font = { name: F, size: 10, color: { argb: 'FF5B6576' } };
  const lf = ST.tab === 'xpm' && xpPage() === 'lines' && ST.xpLF;
  if (lf) {
    ws.mergeCells(3, 1, 3, Math.min(nC, 8));
    const t3 = ws.getCell(3, 1);
    t3.value = 'Lines of ' + ST.xpLF.label;
    t3.font = { name: F, size: 10, bold: true, color: { argb: 'FF8A6D1F' } };
  }
  // two header rows: the period over its Qty / Rate / Amount, then the column names
  const per = HR - 1,
    isCut = (c) => c.th && /cut/.test(c.th),
    isNum = (c) => c.num || c.slot !== undefined;
  const band = cols.some((c) => c.slot !== undefined && c.pl && c.pl !== c.l); // a period row only when there are periods over Qty / Rate / Amount
  cols.forEach((c, j) => {
    const m = c.slot !== undefined,
      a = ws.getCell(per, j + 1),
      b = ws.getCell(HR, j + 1);
    if (band) a.value = m && c.pl && c.pl !== c.l ? c.pl : '';
    if (band) {
      a.font = { name: F, size: 10, bold: true, color: { argb: isCut(c) ? 'FF5C4600' : 'FFFFFFFF' } };
      a.fill = fill(isCut(c) ? GOLD : NAV2);
      a.alignment = { horizontal: 'center', vertical: 'middle' };
    }
    b.value = m && c.sub && c.pl && c.l !== c.pl ? c.sub : c.l;
    b.font = { name: F, size: 10, bold: true, color: { argb: c.code ? 'FF5C4600' : isCut(c) ? 'FF5C4600' : 'FFFFFFFF' } };
    b.fill = fill(c.code ? 'FFFBE7B0' : isCut(c) ? GOLD : NAV);
    b.alignment = { horizontal: isNum(c) ? 'right' : 'left', vertical: 'middle', wrapText: true, indent: isNum(c) ? 0 : 1 };
    b.border = { bottom: { style: 'medium', color: { argb: 'FF0B1730' } } };
    // Per month: each month block framed from the header down
    if (PM && c.slot !== undefined && (j === 0 || cols[j - 1].slot !== c.slot)) {
      const L = { style: 'medium', color: { argb: 'FFFFFFFF' } };
      b.border = { ...b.border, left: L };
      a.border = { left: L };
    }
  });
  if (band)
    for (let j = 0; j < nC; ) {
      const c = cols[j];
      let k = j;
      while (k + 1 < nC && c.slot !== undefined && cols[k + 1].slot === c.slot) k++;
      if (k > j) ws.mergeCells(per, j + 1, per, k + 1);
      j = k + 1;
    }
  ws.getRow(per).height = band ? 18 : 8;
  ws.getRow(HR).height = 30;
  const nf = (c) =>
    c.k === 'sh'
      ? '0.0%;[Red]-0.0%;"–"'
      : c.sub === 'Qty' || c.k === 'qty'
        ? '#,##0.###;[Red]-#,##0.###;"–"'
        : c.sub === 'Rate' || c.k === 'rate'
          ? '#,##0.00;[Red]-#,##0.00;"–"'
          : '#,##0;[Red]-#,##0;"–"';
  const adds = (c) => isNum(c) && c.sub !== 'Qty' && c.sub !== 'Rate' && c.k !== 'qty' && c.k !== 'rate'; // quantities and rates of different units do not add up
  const wid = cols.map((c) => Math.min(48, Math.max(isNum(c) ? 11 : 9, String(c.l).length * 0.9 + 2)));
  let rn = HR + 1,
    zebra = 0;
  const put = (vals, o = {}) => {
    const rr = ws.getRow(rn++);
    rr.height = o.h || 17;
    vals.forEach((v, j) => {
      const c = cols[j],
        x = rr.getCell(j + 1);
      if (isNum(c) && v !== '' && v != null) {
        const n = Number(v) || 0;
        x.value =
          Math.abs(n) < 0.005
            ? c.zero
              ? 0
              : null
            : c.sub === 'Qty' || c.k === 'qty'
              ? Math.round(n * 1000) / 1000
              : c.k === 'sh'
                ? n
                : Math.round(n * 100) / 100;
        x.numFmt = nf(c);
        x.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        x.value = v ?? '';
        x.alignment = {
          horizontal: 'left',
          vertical: 'middle',
          indent: j === 0 && o.i ? o.i : c.k === 'unit' ? 1 : 0, // Unit apart from the Qty before it
          readingOrder: /[؀-ۿ]/.test(String(v || '')) ? 'rtl' : 'ltr',
        };
        if (!isNum(c))
          wid[j] = Math.max(
            wid[j],
            Math.min(
              PM ? { desc: 38, gty: 30, sup: 30, bk: 18, code: 13, src: 26 }[c.k] || 24 : 48,
              String(v || '').length * 1.05 + (j === 0 && o.i ? o.i * 2 : 0) + 2
            )
          );
      }
      x.font = {
        name: F,
        size: 10,
        bold: !!o.b || (c.slot === 'td' && c.sub === 'Amount') || c.k === 'cu',
        italic: !!o.adj,
        color: { argb: o.fc || (o.adj ? 'FF8A5A00' : PM && (c.sub === 'Qty' || c.sub === 'Rate') ? 'FF6B7280' : 'FF1B2A41') },
      };
      x.fill = fill(o.f || (isCut(c) ? 'FFFFF8E1' : c.k === 'cu' || c.slot === 'td' ? 'FFF2F5FA' : o.z ? 'FFF8FAFC' : 'FFFFFFFF'));
      x.border = o.top ? { ...box, top: { style: 'thin', color: { argb: 'FF9AA5B5' } } } : box;
      if (PM && c.slot !== undefined && (j === 0 || cols[j - 1].slot !== c.slot))
        x.border = { ...x.border, left: { style: 'medium', color: { argb: 'FF14254A' } } };
      if (PM && j === nFz - 1) x.border = { ...x.border, right: { style: 'medium', color: { argb: 'FF9FB3D1' } } };
    });
    if (o.lvl) {
      rr.outlineLevel = o.lvl;
      if (o.hide) rr.hidden = false;
    }
  };
  const item = (r, lvl) =>
    put(
      cols.map((c) => {
        const v = c.v(r);
        return isNum(c) ? v : v === '(blank)' ? '' : txt(v);
      }),
      { lvl, i: lvl ? lvl * 2 : 0, z: !tree && zebra++ % 2, adj: PM && r.e && r.e.src && r.e.src !== 'CJI3' }
    );
  // x: the page's own text per column for a month / group row (Pending invoices, Orders not settled), else the label in column 1
  const sums = (rs, label, x) =>
    cols.map((c, j) => (adds(c) ? rs.reduce((t, r) => t + (Number(c.v(r)) || 0), 0) : x ? (x[c.k] ?? '') : j === 0 ? label : ''));
  if (!tree) rows.forEach((r) => item(r, 0));
  else {
    const G = new Map();
    rows.forEach((r) => (G.get(r.g) || G.set(r.g, []).get(r.g)).push(r));
    // a month / group row adds the rows under it with SUBTOTAL(9,…): it skips the other subtotals and follows a filter in Excel
    const sub = (r, a, b, rs) =>
      cols.forEach((c, j) => {
        if (!adds(c) || b < a) return;
        const L = ws.getColumn(j + 1).letter,
          t = rs.reduce((s2, x) => s2 + (Number(c.v(x)) || 0), 0);
        ws.getRow(r).getCell(j + 1).value = { formula: `SUBTOTAL(9,${L}${a}:${L}${b})`, result: Math.round(t * 100) / 100 };
      });
    let lastF = null,
      fRow = 0,
      fRs = [],
      lastM = null,
      mRow = 0,
      mRs = [];
    const closeM = () => lastM !== null && sub(mRow, mRow + 1, rn - 1, mRs);
    const closeF = () => {
      closeM();
      lastM = null;
      if (lastF !== null) sub(fRow, fRow + 1, rn - 1, fRs);
    };
    // the families, and inside each the middle rows (D.mid, 5.31), in the order they come
    const fo = new Map(),
      mo = new Map();
    if (D.fam)
      for (const g of G.keys()) {
        if (!fo.has(D.fam(g))) fo.set(D.fam(g), fo.size);
        if (D.mid && !mo.has(D.mid(g))) mo.set(D.mid(g), mo.size);
      }
    const order = D.fam
      ? [...G.keys()].sort((a, b) => fo.get(D.fam(a)) - fo.get(D.fam(b)) || (D.mid ? mo.get(D.mid(a)) - mo.get(D.mid(b)) : 0))
      : [...G.keys()];
    const L1 = D.fam ? (D.mid ? 2 : 1) : 0; // the outline level of a group row
    order.forEach((g) => {
      if (D.fam) {
        const f = D.fam(g);
        if (f !== lastF) {
          closeF();
          lastF = f;
          fRow = rn;
          fRs = rows.filter((r) => D.fam(r.g) === f);
          put(sums(fRs, f, D.xfCells && D.xfCells(f, fRs)), { b: 1, f: 'FFDCE5F2', fc: NAV, h: 20, top: 1 });
        }
      }
      if (D.mid) {
        const m = D.mid(g);
        if (m !== lastM) {
          closeM();
          lastM = m;
          mRow = rn;
          mRs = rows.filter((r) => D.mid(r.g) === m);
          put(sums(mRs, m, D.xmCells && D.xmCells(m, mRs)), { b: 1, f: 'FFE8EEF7', fc: NAV, lvl: 1, i: 2, h: 19 });
        }
      }
      const gRow = rn;
      put(sums(G.get(g), txt(D.gLabel ? D.gLabel(g, G.get(g)) : g), D.xgCells && D.xgCells(g, G.get(g))), {
        b: 1,
        f: D.fam ? 'FFF4F7FB' : 'FFE8EEF7',
        fc: NAV,
        lvl: L1,
        i: L1 * 2,
        h: 19,
        top: !D.fam,
      });
      G.get(g).forEach((r) => item(r, L1 + 1));
      sub(gRow, gRow + 1, rn - 1, G.get(g));
    });
    closeF();
  }
  if (tree) ws.properties.outlineLevelRow = D.fam ? (D.mid ? 3 : 2) : 1; // the outline buttons 1 · 2 · 3 (· 4) in Excel
  // total
  const tr = ws.getRow(rn);
  tr.height = 22;
  cols.forEach((c, j) => {
    const x = tr.getCell(j + 1);
    if (j === 0) x.value = 'TOTAL';
    else if (adds(c)) {
      const t = rows.reduce((s2, r) => s2 + (Number(c.v(r)) || 0), 0);
      // SUBTOTAL skips the month / group subtotals above, so the lines count once – and it follows a filter in Excel
      x.value = { formula: `SUBTOTAL(9,${ws.getColumn(j + 1).letter}${HR + 1}:${ws.getColumn(j + 1).letter}${rn - 1})`, result: t };
      x.numFmt = nf(c);
      x.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    x.font = { name: F, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    x.fill = fill(NAV);
    x.border = { top: { style: 'medium', color: { argb: 'FF0B1730' } } };
  });
  wid.forEach((w, j) => {
    ws.getColumn(j + 1).width = Math.round(w * 10) / 10;
  });
  ws.autoFilter = { from: { row: HR, column: 1 }, to: { row: rn - 1, column: nC } };
  const buf = await wb.xlsx.writeBuffer();
  dl(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${name.replace(/ /g, '_')}_${META.project}_${ST.cut}.xlsx`
  );
  toast(name + ' exported – ' + rows.length.toLocaleString('en-US') + ' rows');
});
