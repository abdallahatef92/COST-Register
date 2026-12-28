// =====================================================================================  Update the register with new SAP files
// Drop the new files on the open register (or Side navigation › Update with new SAP files…).
// The files in use come from the data file. A new file replaces an old one of its kind when it covers
// the same months (ZSCSRV1, MB52, ME2N, ZSCPRG01: always); otherwise both are kept and merged
// (CJI3: a line in both counts once; ZINTC1: order + month, newest file).
// CJI3 (5.44): an old file leaves the data file only when a newer one holds every one of its lines; the update box
// counts each new CJI3: rows read · new · duplicates, and warns at exactly 5,000 rows (SAP's maximum number of hits).
// Guard: a new CJI3 whose cost for the months it shares with the register is LOWER than the register's
// looks like a part download (fewer WBS) – the old file is kept too, unless you choose "Replace anyway".
const UPD_SNAP = new Set(['zscsrv1', 'zscd04', 'mb52', 'me2n', 'zscprg01']);
const UPD_NAME = { cji3: 'CJI3', zscprg01: 'ZSCPRG01', zscsrv1: 'ZSCSRV1', zscd04: 'ZSCD04', zintc1: 'ZINTC1', mb52: 'MB52', me2n: 'ME2N' };
const ymL = (ym) => (ym ? MON[+ym.slice(5, 7) - 1] + '-' + ym.slice(2, 4) : '');
const span = (a, b) => (a ? ymL(a) + (b && b !== a ? ' – ' + ymL(b) : '') : '');
const ymNext = (ym) => {
  let [y, m] = ym.split('-').map(Number);
  if (++m > 12) {
    m = 1;
    y++;
  }
  return y + '-' + String(m).padStart(2, '0');
};
const sha256 = async (u8) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u8)))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function updBox(html) {
  let m = $('updm');
  if (!m) {
    m = document.createElement('div');
    m.id = 'updm';
    m.className = 'updm';
    document.body.appendChild(m);
  }
  m.innerHTML = `<div class="ub">${html}</div>`;
  m.style.display = 'flex';
  return m;
}
const updClose = () => {
  const m = $('updm');
  if (m) m.style.display = 'none';
};

// read the dropped files: same file as in the data file → left out; else its kind, project and months
async function updRead(list) {
  const last = latestId(),
    inUse = dbBuildFiles(last).filter((f) => f.role !== 'replaced');
  const shas = new Set(inUse.map((f) => f.sha)),
    nw = [],
    same = [];
  for (const [i, f] of list.entries()) {
    await progress('Reading the new files', `File ${i + 1} of ${list.length}: ${f.name} (${mbOf(f.size)})`, (0.8 * i) / list.length);
    const o = { name: f.name, data: new Uint8Array(await f.arrayBuffer()) };
    o.sha = await sha256(o.data);
    if (shas.has(o.sha)) {
      same.push(o);
      continue;
    }
    const si = Engine.sniffInfo(o);
    o.kind = si.kind;
    o.proj = si.proj;
    nw.push(o);
  }
  for (const o of nw) {
    if (!['cji3', 'zintc1', 'zscprg01'].includes(o.kind)) continue;
    await pause(20);
    Object.assign(o, Engine.peek(o, o.kind));
  }
  await cjiIds(inUse);
  // the register's CJI3 cost per month (the last update), to compare a new CJI3 with
  const regCov = new Map(
    dbRows("SELECT month, amount FROM coverage WHERE build_id = ? AND source = 'cji3'", [last]).map((r) => [r.month, r.amount])
  );
  return { last, old: inUse, nw, same, regCov, force: new Set() };
}

// the line ids of the CJI3 files in the data file: to count a new CJI3's duplicates, and to drop an old file whose every line is in another (5.44)
async function cjiIds(list) {
  for (const f of list) {
    if (f.kind !== 'cji3' || f.ids) continue;
    const d = dbFileData(f.fid);
    if (!d) continue;
    await pause(10);
    const p = Engine.peek({ name: f.name, data: d }, 'cji3');
    Object.assign(f, { ids: p.ids, rows: p.rows, lastDate: p.lastDate });
  }
}
// every line of CJI3 a is in CJI3 b (and b is not older): a can leave the data file, nothing is lost
const cjiIn = (a, b) =>
  a !== b && a.ids && b.ids && a.ids.size > 0 && (b.lastDate || '') >= (a.lastDate || '') && [...a.ids.keys()].every((k) => b.ids.has(k));
// the old CJI3 files a new or a kept one holds in full: fid → the file that holds it
function cjiDrop(old, good, repl) {
  const by = new Map(),
    cj = (xs) => xs.filter((f) => f.kind === 'cji3');
  for (const f of cj(old)) {
    if (repl.has(f.fid)) continue;
    const h = cj(good).find((o) => cjiIn(f, o)) || cj(old).find((o) => !by.has(o.fid) && !repl.has(o.fid) && cjiIn(f, o));
    if (h) by.set(f.fid, h);
  }
  return by;
}
// a new CJI3 against the register: rows read · new · duplicates (same line, same amount) · changed (same line, other amount);
// the new lines by posting month (lines · cost), so the new month ties to CJI3 before Update (owner, 5.45)
function cjiCount(o, regIds) {
  let dup = 0,
    chg = 0;
  const byM = {};
  if (o.ids)
    for (const [k, a] of o.ids) {
      if (!regIds.has(k)) {
        const m = byM[a[1] || ''] || (byM[a[1] || ''] = { n: 0, c: 0 });
        m.n++;
        if (a[2]) m.c += a[0];
        continue;
      }
      if (regIds.get(k)[0] === a[0]) dup++;
      else chg++;
    }
  const rows = o.rows || 0;
  return { rows, dup, chg, nw: Math.max(0, rows - dup - chg), byM };
}
// the new lines by posting month: "Nov-26: 214 lines · 1,234,567 · Dec-26: 3,150 lines · 41,250,300"
const cjiByMTxt = (c) =>
  Object.keys(c.byM || {})
    .sort()
    .map((m) => `${m ? ymL(m) : 'no date'}: ${nN(c.byM[m].n)} line${c.byM[m].n === 1 ? '' : 's'} · ${fmt(c.byM[m].c / 100)}`)
    .join(' · ');
// a new CJI3 that starts after the month after the register's last CJI3 month: the months between are missing
function cjiGap(o, old) {
  if (o.kind !== 'cji3' || !o.first) return null;
  const last = old
    .filter((f) => f.kind === 'cji3' && f.last)
    .map((f) => f.last)
    .sort()
    .pop();
  if (!last || o.first <= ymNext(last)) return null;
  const ms = [];
  for (let m = ymNext(last); m < o.first; m = ymNext(m)) ms.push(m);
  return { last, ms };
}
function nN(n) {
  return n.toLocaleString('en-US');
}
const cjiCountTxt = (c) =>
  `${nN(c.rows)} rows read · ${nN(c.nw)} new · ${nN(c.dup)} already in the register – ignored as duplicates (same document, row and amount)${c.chg ? ` · ${nN(c.chg)} with a new amount – the new amount is kept` : ''}`;
// SAP stops at "maximum number of hits": a file of exactly 5,000 rows may be cut off
const CJI_CAP = 5000;

// a new CJI3 that is lower than the register for the months both cover: { less, from, to, n }
function partCheck(o, regCov) {
  if (o.kind !== 'cji3' || !o.cov) return null;
  const ms = [...regCov.keys()].filter((m) => m >= o.first && m <= o.last).sort();
  if (!ms.length) return null;
  const was = ms.reduce((t, m) => t + regCov.get(m), 0),
    now = ms.reduce((t, m) => t + (o.cov[m] || 0), 0);
  const less = r2(was - now);
  if (!(less > Math.max(1000, Math.abs(was) * 0.005))) return null;
  // which WBS: the register's CJI3 cost per WBS (this update's log) against the new file, for the same months
  const inM = (mm) => ms.reduce((t, m) => t + ((mm || {})[m] || 0), 0);
  const reg = (META.dlog && META.dlog.wbs) || {},
    nwW = o.wbs || {};
  const wbs = Object.keys(reg)
    .map((w) => ({ w, was: inM(reg[w]), now: inM(nwW[w]), gone: !nwW[w] }))
    .map((x) => ({ ...x, d: r2(x.was - x.now) }))
    .filter((x) => x.d > 1000)
    .sort((a, b) => b.d - a.d);
  return { less, from: ms[0], to: ms[ms.length - 1], n: ms.length, wbs };
}
// the WBS a smaller CJI3 is missing (or has less of), the biggest first
function partWbs(p) {
  if (!p.wbs || !p.wbs.length) return '';
  const name = (w) => esc(w) + (META.wbsNames && META.wbsNames[w] ? ` <span class="help">${esc(META.wbsNames[w])}</span>` : '');
  const gone = p.wbs.filter((x) => x.gone),
    low = p.wbs.filter((x) => !x.gone);
  const list = (xs) =>
    xs
      .slice(0, 5)
      .map((x) => `${name(x.w)} (${fmtM(x.d)})`)
      .join(', ') + (xs.length > 5 ? ` and ${xs.length - 5} more` : '');
  return `<div class="pw">${gone.length ? `<b>missing ${gone.length} WBS:</b> ${list(gone)}` : ''}${gone.length && low.length ? '<br>' : ''}${low.length ? `<b>lower in ${low.length} WBS:</b> ${list(low)}` : ''}</div>`;
}

// which old file each new one replaces, and what stays
function updPlan(U) {
  const good = U.nw.filter((o) => UPD_NAME[o.kind]),
    repl = new Map();
  good.forEach((o) => {
    o.part = partCheck(o, U.regCov);
  });
  // CJI3: an old file leaves only when a new (or a kept) file holds every one of its lines – nothing is lost (owner, 5.44);
  // "Replace anyway" on a part download still replaces by months
  for (const f of U.old) {
    const by = good.find(
      (o) =>
        o.kind === f.kind &&
        (UPD_SNAP.has(f.kind) ||
          (f.kind !== 'cji3' && o.first && f.first && o.first <= f.first && o.last >= f.last) ||
          (f.kind === 'cji3' && U.force.has(o.sha) && o.first && f.first && o.first <= f.first && o.last >= f.last))
    );
    if (by) repl.set(f.fid, by);
  }
  cjiDrop(U.old, good, repl).forEach((by, fid) => repl.set(fid, by));
  const regIds = new Map();
  U.old.filter((f) => f.kind === 'cji3' && f.ids).forEach((f) => f.ids.forEach((a, k) => regIds.set(k, a)));
  good
    .filter((o) => o.kind === 'cji3')
    .forEach((o) => {
      o.cnt = cjiCount(o, regIds);
      o.gap = cjiGap(o, U.old);
    });
  return Object.assign(U, { good, bad: U.nw.filter((o) => !UPD_NAME[o.kind]), repl, kept: U.old.filter((f) => !repl.has(f.fid)) });
}

// what a new file does, in a few words
function updWhat(U, o) {
  const gone = U.old.filter((f) => U.repl.get(f.fid) === o);
  const oldMax =
    U.old
      .filter((f) => f.kind === o.kind && !U.repl.has(f.fid))
      .map((f) => f.last || '')
      .sort()
      .pop() || '';
  if (gone.length)
    return (
      'replaces ' +
      gone.map((f) => (f.first ? span(f.first, f.last) : esc(f.name))).join(', ') +
      (o.first ? ' · now ' + span(o.first, o.last) : '')
    );
  if (o.first && oldMax && o.last > oldMax) return 'adds ' + span(o.first > oldMax ? o.first : ymNext(oldMax), o.last);
  return o.first ? 'adds ' + span(o.first, o.last) + ' (a line in both counts once)' : 'added';
}

function updShow() {
  const U = updPlan(R.upd),
    b0 = dbBuilds()[0] || {};
  const wrong = U.good.filter((o) => o.proj && o.proj !== META.project);
  const noCji = !U.kept.concat(U.good).some((f) => f.kind === 'cji3');
  const li = (o) => {
    const p =
      o.part && !U.force.has(o.sha)
        ? `<div class="part">⚠ ${fmt(o.part.less)} lower than the register for ${span(o.part.from, o.part.to)} – looks like a part download. The old CJI3 is kept too; a line in both counts once.${partWbs(o.part)}
      <button data-upd="force" data-sha="${o.sha}">Replace anyway</button></div>`
        : '';
    const proj = o.proj && o.proj !== META.project ? ` <span class="bad">· project ${esc(o.proj)}</span>` : '';
    const bm = o.cnt && o.cnt.nw ? cjiByMTxt(o.cnt) : '',
      cnt = o.cnt ? `<div class="cnt">${cjiCountTxt(o.cnt)}${bm ? `<br><b>New by posting month</b> ${bm}` : ''}</div>` : '';
    const gap = o.gap
      ? `<div class="part">⚠ a gap: the register's CJI3 ends ${ymL(o.gap.last)}, this file starts ${ymL(o.first)} – ${o.gap.ms.map(ymL).join(', ')} ${o.gap.ms.length === 1 ? 'is' : 'are'} missing. Run CJI3N again with Posting date From = 01.${o.gap.ms[0].slice(5, 7)}.${o.gap.ms[0].slice(0, 4)}.</div>`
      : '';
    const cap =
      o.kind === 'cji3' && o.rows === CJI_CAP
        ? `<div class="part">⚠ exactly ${nN(CJI_CAP)} rows – SAP may have stopped at its maximum number of hits, so the file may be cut off. Run CJI3N again with no limit on the number of hits.</div>`
        : '';
    return `<li><b>${UPD_NAME[o.kind]}</b><span class="n" dir="auto">${esc(o.name)}${proj}</span><span class="d">${updWhat(U, o)}</span>${cnt}${gap}${cap}${p}</li>`;
  };
  const keptTxt =
    !U.kept.length && U.old.length
      ? 'Every SAP file in the data file is replaced by the new ones.'
      : U.kept.length
        ? 'Kept from the data file: ' +
          U.kept.map((f) => `${UPD_NAME[f.kind] || f.kind}${f.first ? ' ' + span(f.first, f.last) : ''}`).join(' · ') +
          ' · your codes'
        : '';
  // old CJI3 files a kept one holds in full (not a new one): they leave the data file too
  const inKept = U.old.filter((f) => U.repl.has(f.fid) && !U.good.includes(U.repl.get(f.fid)));
  const dropTxt = inKept.length
    ? 'Removed from the data file (nothing lost): ' +
      inKept.map((f) => `${UPD_NAME[f.kind]} ${esc(f.name)} – every line is in ${esc(U.repl.get(f.fid).name)}`).join(' · ')
    : '';
  const oldFile = !U.kept.length && !U.old.length && noCji;
  updBox(`<h3>${oldFile ? 'Pick all your SAP files to update' : U.good.length ? `Update the register with ${U.good.length} new file${U.good.length === 1 ? '' : 's'}` : 'Nothing new to update'}</h3>
    <div class="sub">${esc(DBF.name)} · last update ${esc(dLong(b0.built))} · cut ${esc(dLong(b0.cut))}</div>
    <ul>${U.good.map(li).join('')}
      ${U.same.map((o) => `<li><b class="help">=</b><span class="n" dir="auto">${esc(o.name)}</span><span class="d help">same file as in the data file – no change</span></li>`).join('')}
      ${U.bad.map((o) => `<li><b class="bad">?</b><span class="n">${esc(o.name)}</span><span class="d bad">not a SAP file the Tool reads – left out</span></li>`).join('')}</ul>
    ${keptTxt ? `<div class="k">${keptTxt}</div>` : ''}
    ${dropTxt ? `<div class="k">${dropTxt}</div>` : ''}
    ${oldFile ? `<div class="k old"><b>This data file is from before v3.4 and has no SAP files inside.</b> Pick all your SAP files once – CJI3, ZSCPRG01, ZSCSRV1, ZINTC1 (and MB52 if you use it). Your codes come from the data file. After that, each month only the new files.<div style="margin-top:8px"><button class="pri" data-upd="pickall">⇪ Pick all SAP files…</button></div></div>` : ''}
    ${wrong.length ? `<div class="k bad">${wrong.length} file${wrong.length > 1 ? 's are' : ' is'} another project than ${esc(META.project)} – remove ${wrong.length > 1 ? 'them' : 'it'}, or Update anyway.</div>` : ''}
    ${noCji && (U.kept.length || U.old.length) ? '<div class="k bad">A CJI3 is needed – none in the data file or in the new files. Add your CJI3 to the files you pick.</div>' : ''}
    <div class="bt">${oldFile ? '<span class="help" style="margin-right:auto">Update is off until the CJI3 is among the files</span>' : ''}<button data-upd="x">Cancel</button><button class="pri" data-upd="go"${U.good.length && !noCji ? '' : ' disabled'}>Update</button></div>`);
}

async function updStart(fileList) {
  let list = [...fileList];
  // Cost Register without a data file: a new month starts from last month’s Cost Register and the new CJI3, on the start page
  if (REG && !DBF.db) {
    const kinds = [];
    for (const [i, f] of list.entries()) {
      if (!/\.(xls[xmb]?|csv)$/i.test(f.name)) continue;
      await progress('Looking at the files', `File ${i + 1} of ${list.length}: ${f.name}`, i / list.length);
      const { si } = await engineRun('read', [{ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }, false]);
      kinds.push({ f, kind: si.kind, summary: si.summary });
    }
    progressEnd();
    const sap = kinds.filter((x) => x.summary || UPD_NAME[x.kind]);
    if (sap.length) {
      picked.length = 0;
      // a last Cost Register starts a new month from it; without one the files are added to this register
      if (!sap.some((x) => x.summary)) {
        const gone = new Set(sap.map((x) => x.kind).filter((k) => UPD_SNAP.has(k)));
        for (const f of (await idbGet('lastFiles').catch(() => null)) || []) if (!gone.has(f.kind)) picked.push({ ...f, kept: true }); // already in this register
        picked.push({
          name: 'Your codes in this register.json',
          data: new TextEncoder().encode(JSON.stringify(snapshot())),
          kind: 'prev',
          proj: '',
        });
      }
      showStart(true);
      return startAdd(list);
    }
    for (const f of list.filter((x) => /\.json$/i.test(x.name))) await importCodes(f);
    list = list.filter((f) => !/\.json$/i.test(f.name));
    const odd = list.filter((f) => !kinds.some((x) => x.f === f && x.kind === 'team'));
    if (odd.length)
      toast('Not used here: ' + odd.map((f) => f.name).join(', ') + ' – add SAP files, last month’s Cost Register or coded source files');
    list = list.filter((f) => !odd.includes(f));
    if (list.length) await globalThis.__tfTake(list);
    return;
  }
  if (globalThis.__tfTake) list = await globalThis.__tfTake(list); // Cost Register: coded team files are read back, not built
  if (!list.length) return;
  // a ZSDPS (selling BOQ + cost estimates) is the resource budget: read it here, not into the build
  updBox('<h3>Reading the new files…</h3><div class="sub">a few seconds for a big CJI3</div>');
  await pause(30);
  const zs = [];
  for (const f of list)
    if (/\.xlsx?$/i.test(f.name))
      try {
        if (resIsZsdps(XLSX.read(await f.arrayBuffer(), { type: 'array', sheetRows: 30 }))) zs.push(f); // a short read of the first rows only
      } catch (e) {
        /* the update reads it again and says what it is */
      }
  if (zs.length) {
    list = list.filter((f) => !zs.includes(f));
    if (!list.length) updClose();
    await resFile(zs[zs.length - 1]);
    if (!list.length) return;
  }
  if (list.some((f) => /\.db$/i.test(f.name))) {
    updClose();
    toast('To open another data file: Side navigation › Data file › Open another data file…');
    return;
  }
  if (!DBF.db) {
    updBox(`<h3>Keep your work in a data file first</h3><div class="sub">The SAP files go into the data file with the register and your codes – then every month you drop only the new ones.</div>
      <div class="bt"><button data-upd="x">Cancel</button><button class="pri" data-upd="mk">Create data file…</button></div>`);
    return;
  }
  updBox('<h3>Reading the new files…</h3><div class="sub">a few seconds for a big CJI3</div>');
  await pause(60);
  R.upd = await updRead(list);
  progressEnd();
  updShow();
}

// rebuild the register from the SAP files already in the data file – with the rules of this version (no new file)
async function updRebuild() {
  if (!DBF.db) {
    toast('Open your data file first (⚙ Settings › Data file) – the rebuild uses the SAP files kept in it');
    return;
  }
  const kept = dbBuildFiles(latestId()).filter((f) => f.role !== 'replaced');
  if (!kept.some((f) => f.kind === 'cji3')) {
    toast('There is no CJI3 in the data file – drop the SAP files once (⋯ More › Update with new SAP files)');
    return;
  }
  await cjiIds(kept);
  const repl = cjiDrop(kept, [], new Map());
  R.upd = { kept: kept.filter((f) => !repl.has(f.fid)), good: [], repl, rebuild: true };
  await updGo();
}
async function updGo() {
  const U = R.upd;
  if (!U) return;
  updBox('<h3>Updating the register…</h3><div class="sub">about 20–30 seconds · logged in More › Data log › Updates</div>');
  await pause(60);
  try {
    await dbSave(); // your latest codes go with the update
    const files = {},
      put = (k, f) => (files[k] || (files[k] = [])).push(f);
    U.kept.forEach((f) => put(f.kind, { name: f.name, data: dbFileData(f.fid) }));
    U.good.forEach((o) => put(o.kind, o));
    files.prev = { name: 'codes from ' + DBF.name + '.json', data: new TextEncoder().encode(JSON.stringify(snapshot())) };
    const data = Engine.build(files, {}),
      id = await dbAddBuild(data, '__VER__');
    const cov = new Map(((data.META.dlog || {}).files || []).map((f) => [f.name, f]));
    await dbStoreFiles(id, [
      ...U.kept.map((f) => ({ fid: f.fid, role: 'kept' })),
      ...U.good.map((o) => ({
        ...o,
        role: 'new',
        first: o.first || (cov.get(o.name) || {}).first,
        last: o.last || (cov.get(o.name) || {}).last,
      })),
      ...[...U.repl.keys()].map((fid) => ({ fid, role: 'replaced' })),
    ]);
    dbLog(
      U.rebuild ? 'rebuild' : 'update',
      U.rebuild
        ? `rebuilt with the rules of __VER__${U.repl.size ? ` · ${U.repl.size} old CJI3 removed – every line is in another` : ''} · cut ${data.META.cut}`
        : `${U.good.length} new file(s): ${U.good.map((o) => o.name + (o.cnt ? ' (' + cjiCountTxt(o.cnt) + ')' : '')).join(', ')} · ${U.repl.size} replaced · cut ${data.META.cut}`,
      id
    );
    dbTidy();
    const okW = await dbWrite();
    try {
      await idbSet('dbCache', { name: DBF.name, id, data });
    } catch (e) {
      /* none */
    }
    if (!okW) {
      // a browser that cannot write files: the data file downloads
      try {
        await idbSet('lastBuild', data);
      } catch (e) {
        /* none */
      }
      dbDownload();
      await pause(1500);
    }
    sessionStorage.setItem('crOpen', '');
    if (!U.rebuild) sessionStorage.setItem('crJob', '1'); // a new month: the Monthly job opens by itself
    location.reload();
  } catch (e) {
    console.error(e);
    updBox(
      `<h3>Could not update</h3><div class="sub bad">${esc(String(e.message || e))}</div><div class="bt"><button data-upd="x">Close</button></div>`
    );
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-upd]');
  if (!b) return;
  const k = b.dataset.upd;
  if (k === 'x') {
    updClose();
    R.upd = null;
  } else if (k === 'go') updGo();
  else if (k === 'pickall') {
    updClose();
    R.upd = null;
    $('bAdd').click(); // the same file picker: this time with every SAP file
  } else if (k === 'mk') {
    updClose();
    asPick();
  } else if (k === 'force' && R.upd) {
    R.upd.force.add(b.dataset.sha);
    updShow();
  }
});
// drop SAP files anywhere on the register (the start page has its own drop box); a .db opens that data file
const onRegister = (e) => $('start').style.display === 'none' && e.dataTransfer;
document.addEventListener('dragover', (e) => {
  if (!onRegister(e) || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  document.body.classList.add('dropping');
});
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dropping');
});
document.addEventListener('drop', (e) => {
  if (!onRegister(e) || !e.dataTransfer.files.length) return;
  e.preventDefault();
  document.body.classList.remove('dropping');
  const g = dbGrab(e.dataTransfer),
    cant = () => toast('This browser cannot switch the data file here – New project register › Open…');
  if (REG && !DBF.db) return updStart(e.dataTransfer.files);
  if (g && !g.hp) {
    cant();
    return;
  }
  if (g) {
    dbOpenGrab(g).then((ok) => {
      if (ok && DBF.h) {
        sessionStorage.setItem('crOpen', '');
        location.reload();
      } else cant();
    });
    return;
  }
  updStart(e.dataTransfer.files);
});
$('bAdd').onclick = () => {
  const i = document.createElement('input');
  i.type = 'file';
  i.multiple = true;
  i.accept = '.xlsx,.xls,.xlsm';
  i.onchange = () => updStart(i.files);
  i.click();
};
globalThis.__UPD = { start: updStart, show: () => updShow(), drop: (a, b, c) => cjiDrop(a, b, c), gap: (o, old) => cjiGap(o, old) }; // for the checks
