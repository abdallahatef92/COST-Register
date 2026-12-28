// =====================================================================================  start: embedded data, the last build saved in this browser, or build from SAP files
const idb = (mode, fn) =>
  new Promise((res, rej) => {
    const rq = indexedDB.open(REG ? 'cost-register-v6' : 'cost-register', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => {
      let tx, r;
      try {
        tx = rq.result.transaction('kv', mode);
        r = fn(tx.objectStore('kv'));
      } catch (e) {
        rej(e);
        return;
      }
      tx.oncomplete = () => res(r && r.result);
      tx.onerror = () => rej(tx.error);
    };
  });
const idbGet = (k) => idb('readonly', (st) => st.get(k)),
  idbSet = (k, v) => idb('readwrite', (st) => st.put(v, k));
// files are recognised by their content (column headers), not by their names; several CJI3 / ZSCPRG01 / ZSCSRV1 / MB52 files are merged
const KIND_ORDER = ['cji3', 'zscprg01', 'zscsrv1', 'zscd04', 'zintc1', 'mb52', 'me2n', 'team', 'prev', 'ignore'],
  picked = [];
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const LOOP_SVG =
  '<svg viewBox="0 0 760 360" width="100%" style="display:block;max-height:430px"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6b7280"/></marker></defs>\n<g font-family="Segoe UI,Arial,sans-serif">\n<g font-size="14">\n<rect x="12" y="10" width="190" height="42" rx="8" fill="#fff" stroke="#1F3864" stroke-width="1.8"/><text x="26" y="28" font-weight="700">CJI3</text><text x="26" y="44" fill="#6b7280" font-size="12.5">project cost \u00b7 the total</text>\n<rect x="12" y="60" width="190" height="42" rx="8" fill="#fff" stroke="#c9cfd8"/><text x="26" y="78" font-weight="600">ZSCPRG01</text><text x="26" y="94" fill="#6b7280" font-size="12.5">subcontractor invoices</text>\n<rect x="12" y="110" width="190" height="42" rx="8" fill="#fff" stroke="#c9cfd8"/><text x="26" y="128" font-weight="600">ZSCD04</text><text x="26" y="144" fill="#6b7280" font-size="12.5">subcontractor deductions</text>\n<rect x="12" y="160" width="190" height="42" rx="8" fill="#fff" stroke="#c9cfd8"/><text x="26" y="178" font-weight="600">ZINTC1</text><text x="26" y="194" fill="#6b7280" font-size="12.5">equipment, fuel, fleet, rent</text>\n<rect x="12" y="210" width="190" height="42" rx="8" fill="#fff" stroke="#c9cfd8"/><text x="26" y="228" font-weight="600">MB52</text><text x="26" y="244" fill="#6b7280" font-size="12.5">material groups</text>\n<rect x="12" y="260" width="190" height="42" rx="8" fill="#FFF4E0" stroke="#E7B45A"/><text x="26" y="278" font-weight="600">Last codes</text><text x="26" y="294" fill="#6b7280" font-size="12.5">optional \u2013 a codes file or export</text>\n</g>\n<g fill="none" stroke="#6b7280"><path d="M202 31 C 232 31 232 144 258 144" marker-end="url(#a)"/><path d="M202 81 C 232 81 232 148 258 148" marker-end="url(#a)"/><path d="M202 131 C 232 131 232 152 258 152" marker-end="url(#a)"/><path d="M202 181 C 232 181 232 156 258 156" marker-end="url(#a)"/><path d="M202 231 C 232 231 232 160 258 160" marker-end="url(#a)"/><path d="M202 281 C 232 281 232 164 258 164" marker-end="url(#a)"/></g>\n<rect x="260" y="110" width="160" height="96" rx="9" fill="#EAF0FA" stroke="#2F5597"/><text x="276" y="136" font-weight="700" font-size="15">This tool</text>\n<g fill="#4b5563" font-size="12.5"><text x="276" y="158">reads the files</text><text x="276" y="176">sorts cost into buckets</text><text x="276" y="194">adds the detail</text></g>\n<path d="M420 158 L456 158" stroke="#6b7280" marker-end="url(#a)"/>\n<rect x="458" y="10" width="290" height="250" rx="9" fill="#EEF7EC" stroke="#8CC084"/><text x="474" y="34" font-weight="700" font-size="15">The register</text><text x="474" y="52" fill="#4b5563" font-size="12.5">you code here</text>\n<g font-size="13" fill="#1f2937"><text x="474" y="80">\u25b8 Data \u2013 ties to CJI3 (0.00)</text><text x="474" y="104">\u25b8 Data adjustment \u2013 not in CJI3 yet</text><text x="474" y="128">\u25b8 Coding \u2013 PKG, MNL, cost element</text><text x="474" y="152">\u25b8 Actual \u00b7 Budget \u00b7 Forecast</text><text x="474" y="176">\u25b8 Client Invoices \u2013 billing</text><text x="474" y="200">\u25b8 Mapping rules \u2013 line \u2192 bucket</text><text x="474" y="224">\u25b8 all kept in your data file</text></g>\n<path d="M603 260 L603 290" stroke="#6b7280" marker-end="url(#a)"/>\n<rect x="508" y="292" width="200" height="50" rx="8" fill="#fff" stroke="#2F5597"/><text x="522" y="314" font-weight="600" font-size="14">Export Excel</text><text x="522" y="332" fill="#6b7280" font-size="12.5">report + your codes</text>\n<path d="M508 317 C 330 345 140 340 107 314" fill="none" stroke="#2F5597" stroke-dasharray="5 4" marker-end="url(#a)"/>\n<text x="250" y="352" fill="#6b7280" font-size="12.5">next month: drop only the new SAP files</text>\n</g></svg>';
let MSAY = ''; // Cost Register: what was left out of the last add
let startAdd = null; // files handed over to the start page (Cost Register: a new month over an open register)
const REG = typeof REGISTER_UI !== 'undefined' && REGISTER_UI; // the Cost Register: five steps, no data file
function showStart(canCancel) {
  const el = document.getElementById('start');
  el.style.display = 'flex';
  // nothing behind it may widen a phone's screen
  if (REG) document.body.classList.add('crstart');
  const K = Engine.KINDS;
  const SLOT = {
    cji3: ['CJI3', 'project cost'],
    zscprg01: ['ZSCPRG01', 'subcontractor invoices'],
    zscsrv1: ['ZSCSRV1', 'PO services'],
    zscd04: ['ZSCD04', 'subcontractor deductions · optional'],
    zintc1: ['ZINTC1', 'internal orders'],
    mb52: ['MB52', 'material groups'],
    prev: ['Last codes', 'a codes file or an export · optional'],
    team: ['Last month’s source files', 'the five coded Excel files · optional'],
  };
  const mb = (n) => (n / 1048576).toFixed(n > 1048576 ? 1 : 2) + ' MB',
    cjPk = () => (picked.find((f) => f.kind === 'cji3' && f.proj) || {}).proj || '';
  const slot = (k, wide) => {
    const fs = picked.map((f, i) => ({ f, i })).filter((x) => x.f.kind === k || (k === 'mb52' && x.f.kind === 'me2n')),
      [t, d] = SLOT[k];
    return `<div class="slot ${fs.length ? 'ok' : ''}"><div class="ic">${fs.length ? '✓' : ''}</div><div style="min-width:0"><b>${t}</b>${k === 'cji3' ? ' <span class="req">required</span>' : ''}<div class="s">${d}</div>
      ${fs.length ? fs.map((x) => `<div class="f"${x.f.proj && cjPk() && x.f.proj !== cjPk() && x.f.kind !== 'cji3' ? ' style="color:#C00000" title="Another project than the CJI3"' : ''}>${esc(x.f.name)} <span style="color:#6b7280">· ${x.f.proj ? esc(x.f.proj) + ' · ' : ''}${mb(x.f.data.length)}</span><button data-x="${x.i}" title="Remove">✕</button></div>`).join('') : k === 'prev' ? '' : ''}</div></div>`;
  };
  // Cost Register: last month’s file carries the history – say what is there and what would be missed
  const monthChecks = () => {
    const cj = picked.filter((f) => f.kind === 'cji3'),
      past = cj.filter((f) => f.summary),
      now = cj.filter((f) => !f.summary);
    if (!cj.length) return [];
    const gap = msMonths(picked)
        .months.filter((x) => !x.past && !x.fresh)
        .map((x) => msMonth(x.ym) + '-' + x.ym.slice(2, 4)),
      more = [
        ...(gap.length ? [`<span class="e">• No CJI3 cost in ${gap.join(', ')} – is a file missing?</span>`] : []),
        ...(picked.some((f) => f.kind === 'zscsrv1') && !picked.some((f) => f.kind === 'zscprg01')
          ? ['<span class="w">• ZSCSRV1 is used only together with ZSCPRG01 – add it too</span>']
          : []),
      ];
    // files added to the register on this computer keep its CJI3: nothing is missed, so no warning
    if (!past.length && cj.some((f) => f.kept))
      return cj.some((f) => !f.kept)
        ? [...more, '<span class="ok">✓ The CJI3 already in this register is kept – the new one is added to it</span>']
        : more;
    if (!past.length) return [...more, '<span class="w">• No last Cost Register – only the months in this CJI3 will show</span>'];
    if (!now.length) return [...more, '<span class="e">• Add the CJI3 of the new month</span>'];
    const span = (f) => f.span || (f.span = Engine.peek(f, 'cji3')),
      end = past
        .map((f) => span(f).last)
        .sort()
        .pop(),
      start = now.map((f) => span(f).first).sort()[0];
    return start > end
      ? [
          ...more,
          `<span class="e">• The new CJI3 starts ${esc(start)}, the last Cost Register ends ${esc(end)} – download it from the month before, so nothing is missed</span>`,
        ]
      : [...more, '<span class="ok">✓ Last Cost Register: the history and the codes</span>'];
  };
  const draw = () => {
    const n = (k) => picked.filter((f) => f.kind === k).length,
      bad = picked.map((f, i) => ({ f, i })).filter((x) => x.f.kind === 'ignore');
    const chosen = REG ? msChoice(picked) : '',
      cjP = chosen === '*' ? '' : chosen || (picked.find((f) => f.kind === 'cji3' && f.proj) || {}).proj || '',
      other = picked.filter((f) => cjP && f.proj && f.proj !== cjP && f.kind !== 'ignore' && f.kind !== 'prev' && f.kind !== 'team');
    const chk = [
      n('cji3')
        ? `<span class="ok">✓ CJI3 loaded${n('cji3') > 1 ? ` – ${n('cji3')} files joined, a line in both counts once` : ''}</span>`
        : '<span class="e">• CJI3 is needed</span>',
      ...(n('zintc1') > 1 ? [`<span class="ok">✓ ${n('zintc1')} ZINTC1 files joined</span>`] : []),
      ...other.map(
        (f) =>
          `<span class="e">• ${esc(f.name)} is project <b>${esc(f.proj)}</b> – the CJI3 is <b>${esc(cjP)}</b>. Wrong file? Remove it with ✕</span>`
      ),
      ...(REG ? monthChecks() : []),
      n('prev')
        ? `<span class="ok">✓ Last month's codes come back${n('prev') > 1 ? ' – from ' + n('prev') + ' reports' : ''}</span>`
        : REG && !n('team')
          ? ''
          : n('team')
            ? `<span class="ok">✓ Last month's codes come back – from ${n('team')} source file${n('team') > 1 ? 's' : ''}</span>`
            : '<span class="w">• No last codes – fine for the first month</span>',
      ...(bad.length ? [`<span class="e">• ${bad.length} file${bad.length > 1 ? 's' : ''} not recognised</span>`] : []),
    ];
    const step = (n, t, d, done) =>
      `<div class="sst"><div class="no">${n}</div><b>${t}</b><p>${d}</p><small>Done when: ${done}</small></div>`;
    const logo = (document.querySelector('header.top .brand .bl1') || {}).src || '';
    const page =
      () => `<div class="st0"><div class="sthd">${logo ? `<img src="${logo}" alt="">` : ''}<h1>Cost Register</h1></div><p class="lead">One register per project. It reads your SAP files, puts every CJI3 line in a bucket and ties to CJI3 to the cent. Nothing leaves your computer.</p>
    <div class="stw"><div class="stc"><div class="ch">Open your register</div><div class="bd">${dbCard()}
      <div class="stor">or start a new project</div>
      <label id="drop" class="drop"><b>Drop the SAP files here, or click</b>All at once – any file names.<input type="file" id="pick" multiple accept=".xlsx,.xls,.xlsm,.json,.db" hidden></label>
      ${slot('cji3')}${slot('zscprg01')}${slot('zscd04')}${picked.some((f) => f.kind === 'zscsrv1') ? slot('zscsrv1') : ''}${slot('zintc1')}${slot('mb52')}${slot('prev')}${picked.some((f) => f.kind === 'team') ? slot('team') : ''}
      ${bad.map((x) => `<div class="slot bad"><div class="ic">?</div><div style="min-width:0"><b>Not recognised</b><div class="f" style="color:#C00000">${esc(x.f.name)}<button data-x="${x.i}">✕</button></div><div class="s">It is: <select data-i="${x.i}">${KIND_ORDER.map((k) => `<option value="${k}" ${x.f.kind === k ? 'selected' : ''}>${K[k]}</option>`).join('')}</select></div></div></div>`).join('')}
      <div class="help" style="margin-top:6px">Cost report (the budget) – optional: read it later in Budget.<br>Report month: from the last CJI3 posting – you can change it later.</div>
      <div class="stchk">${chk.join('<br>')}</div>
      <div class="stbtn"><button class="pri" id="sBuild">Create the register…</button>${canCancel ? '<button id="sCancel">Cancel</button>' : ''}<button id="sClear">Clear</button></div><div class="help" id="sMsg" style="margin-top:6px"></div>
      <div class="help">It is kept as a data file on your computer: every month you only drop the new files.</div></div></div>
    <div class="stc"><div class="ch">Every month: the steps of the top bar</div><div class="bd">
      <div class="ssts">${step(1, 'Data', 'Upload the new SAP reports. Only new or changed files are read.', 'Difference to CJI3 = 0.00')}${step(2, 'Data adjustment', 'What is not in CJI3 yet: orders, pending subcontractor invoices, owner-supplied material, depreciation.', 'each question answered')}${step(3, 'Coding', 'Give the new items their PKG, MNL and cost element – the largest cost first.', 'everything coded, every PKG has a name')}${step(4, 'Actual', 'Look at the month: Summary, Expenses, PO register.', 'Cost summary ties to CJI3')}${step(5, 'Budget', 'Read the cost report, type the progress per BOQ item.', 'Cost report read')}${step(6, 'Forecast', 'Check ETC and EAC per PKG.', 'every PKG within its budget or its ETC checked')}${step(7, 'Client Invoices', 'The client invoices in CJI3 and their deductions.', 'Invoices to the cut entered')}</div>
      <div class="sout"><div><b>Reports</b>Summary, Expenses, PKG summary, PO register (Actual), Budget, Forecast, Client Invoices – each with ⇩ Export this table.</div><div><b>Export to Excel</b>The whole register with your codes, every sheet in one file. Your codes stay in the data file – next month nothing to drop back.</div></div>
      <div class="stie">✓ CJI3 is the single source of truth – the footer shows the difference to CJI3 on every page and it must be 0.00.</div>
      <div class="ch2">How the files flow</div><div class="svgw">${LOOP_SVG}</div>
      <div class="stcols"><div><h3>How the numbers work</h3><ul><li>CJI3 is the total. Everything ties to it.</li><li>Each cost line goes to one bucket (see Mapping rules).</li><li>Subcontractor invoices and ZINTC1 show the detail behind CJI3.</li></ul></div><div><h3>&nbsp;</h3><ul><li>The month is the CJI3 posting month.</li><li>Cost not in CJI3 counts only if you add it (Data adjustment).</li><li>Revenue and client deductions are kept apart from the cost.</li></ul></div></div></div></div></div></div>`;
    el.innerHTML = REG ? crStartHtml({ picked, chk, canCancel, logo, K, KIND_ORDER }) : page();
    document.getElementById('sClear').onclick = () => {
      picked.length = 0;
      draw();
    };
    const on = (id, f) => {
      const b = document.getElementById(id);
      if (b) b.onclick = f;
    };
    on('sDbNew', async () => {
      if (await dbPickCreate(cjPk() || 'Project')) draw();
    });
    on('sDbOpen', async () => {
      if (await dbPickOpen()) {
        const b = dbBuilds()[0];
        if (b && !canCancel) return dbBoot(b.id, false);
        draw();
      }
    });
    on('sDbAllow', async () => {
      if (await dbUseHandle(DBF.pend, true)) {
        const b = dbBuilds()[0];
        if (b && !canCancel) return dbBoot(b.id, false);
      }
      draw();
    });
    on('sDbLast', () => {
      const b = dbBuilds()[0];
      if (b) dbBoot(b.id, false);
    });
    el.querySelectorAll('select[data-i]').forEach((x) => {
      x.onchange = () => {
        picked[+x.dataset.i].kind = x.value;
        draw();
      };
    });
    el.querySelectorAll('button[data-x]').forEach((x) => {
      x.onclick = () => {
        const [gone] = picked.splice(+x.dataset.x, 1);
        if (gone.summary) picked.splice(0, picked.length, ...picked.filter((f) => f.report !== gone.name));
        draw();
      };
    });
    const add = async (list) => {
      const dbf = list.find((f) => /\.db$/i.test(f.name));
      if (dbf && !REG) return openDb({ f: dbf, hp: null });
      if (REG) {
        const old = list.filter((f) => /\.db$/i.test(f.name)),
          twice = [];
        list = list.filter((f) => {
          if (old.includes(f)) return false;
          if (!picked.some((x) => x.name === f.name && x.data.length === f.size)) return true;
          twice.push(f.name);
          return false;
        });
        const say = [
          old.length ? 'A data file (.db) is not used here – add last month’s Cost Register instead.' : '',
          twice.length ? 'Already added: ' + twice.join(', ') : '',
        ].filter(Boolean);
        if (!list.length) {
          draw();
          document.getElementById('sMsg').textContent = say.join(' ');
          return;
        }
        MSAY = say.join(' ');
      }
      // the bar: reading the files up to 70% (by their size), then the months of each CJI3
      const title = list.length > 1 ? `Reading ${list.length} files` : 'Reading the file',
        all = list.reduce((s, f) => s + f.size, 0) || 1,
        part = (bytes) => (0.7 * bytes) / all;
      let done = 0;
      for (const [i, f] of list.entries()) {
        const which = `File ${i + 1} of ${list.length}: ${f.name} (${mbOf(f.size)})`;
        await progress(title, which, part(done));
        const data = new Uint8Array(await f.arrayBuffer()),
          o = { name: f.name, data };
        await progress(title, which, part(done + 0.3 * f.size));
        const { si, codes, span } = await engineRun('read', [o, REG]);
        if (span) o.span = span;
        done += f.size;
        o.kind = si.kind === 'zsdps' ? 'ignore' : si.kind; // the resource budget is read later: Reports › Resources (or on Update)
        o.proj = si.proj;
        picked.push(o);
        if (si.summary) {
          // last month's Cost Report: the CJI3 history (above) and its codes
          picked.push({ name: f.name + ' – codes.json', data: codes, kind: 'prev', proj: '', report: f.name });
          o.summary = true;
        }
      }
      if (REG)
        for (const [i, f] of picked.filter((x) => x.kind === 'cji3' && !(x.span && x.span.projects)).entries()) {
          await progress(title, `Reading the months of ${f.name}`, 0.75 + 0.2 * (i / (i + 1)));
          f.span = (await engineRun('read', [f, true])).span;
        }
      progressEnd();
      draw();
      if (REG && MSAY) document.getElementById('sMsg').textContent = MSAY;
    };
    document.getElementById('pick').onchange = (e) => add([...e.target.files]);
    startAdd = add;
    // a .db dropped (anywhere on the start page, or chosen with the files): opens the data file and its last build – no CJI3 needed
    const openDb = async (g) => {
      if (!(await dbOpenGrab(g))) return;
      const b = dbBuilds()[0];
      if (b && !canCancel) return dbBoot(b.id, false);
      if (b && DBF.h) {
        sessionStorage.setItem('crOpen', '');
        location.reload();
        return;
      }
      draw();
    };
    const dropIt = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const g = !REG && dbGrab(e.dataTransfer);
      if (g) return openDb(g);
      add([...e.dataTransfer.files]);
    };
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = dropIt;
    const dz = document.getElementById('drop');
    dz.ondragover = (e) => {
      e.preventDefault();
      dz.classList.add('on');
    };
    dz.ondragleave = () => dz.classList.remove('on');
    dz.ondrop = (e) => {
      dz.classList.remove('on');
      dropIt(e);
    };
    if (canCancel)
      document.getElementById('sCancel').onclick = () => {
        el.style.display = 'none';
        document.body.classList.remove('crstart');
      };
    const sp = document.getElementById('sProj');
    if (sp)
      sp.onchange = () => {
        CRPROJ = sp.value;
        draw();
      };
    document.getElementById('sBuild').onclick = async () => {
      const m = document.getElementById('sMsg'),
        by = (k) => picked.filter((f) => f.kind === k);
      if (!by('cji3').length) {
        m.innerHTML = '<span style="color:#c00000">At least one CJI3 file is needed.</span>';
        return;
      }
      if (REG && !msApplyProject(picked)) {
        m.innerHTML = '<span style="color:#c00000">The CJI3 holds more than one project – choose one first.</span>';
        return;
      }
      if (!DBF.db && !DBF.skip && !REG) {
        if (!(await dbPickCreate(cjPk() || 'Project'))) DBF.skip = true;
        draw();
        return document.getElementById('sBuild').click();
      } // ask once for the data file; cancel = build in this browser only
      if (DBF.db && !DBF.h && /^Project_register\.db$/.test(DBF.name || '') && cjPk()) DBF.name = cjPk() + '_register.db'; // a download: name it after the project once the CJI3 shows it
      await progress('Creating the register', 'Splitting the CJI3 and tying it out', 0.15);
      try {
        const t0 = Date.now(),
          files = {
            cji3: by('cji3'),
            zscprg01: by('zscprg01'),
            zscsrv1: by('zscsrv1'),
            zscd04: by('zscd04'),
            zintc1: by('zintc1'),
            mb52: by('mb52'),
            me2n: by('me2n'),
            prev: by('prev').sort((a, b) => !!b.report - !!a.report)[0], // the report's codes before a codes file
            team: by('team'),
          };
        for (const k of ['zscprg01', 'zscsrv1', 'zscd04', 'zintc1', 'mb52', 'me2n', 'team']) if (!files[k].length) delete files[k];
        if (!files.prev) delete files.prev;
        if (!files.prev && DBF.db) {
          const c = dbCodes();
          if (c)
            files.prev = {
              name: 'codes from ' + (DBF.name || 'the data file') + '.json',
              data: new TextEncoder().encode(JSON.stringify(c)),
            };
        } // last month's codes come from the data file
        const data = await engineRun('build', [files, {}]);
        await progress('Creating the register', `Split in ${((Date.now() - t0) / 1000).toFixed(1)} s – saving it`, 0.75);
        if (DBF.db) {
          if (
            dbBuilds().length &&
            dbBuilds()[0].project !== data.META.project &&
            !confirm(
              DBF.name +
                ' is the register of ' +
                dbBuilds()[0].project +
                ' – these files are ' +
                data.META.project +
                '. Put them in it anyway?'
            )
          ) {
            progressEnd();
            return;
          }
          const nid = await dbAddBuild(data, '__VER__'),
            cov = new Map(((data.META.dlog || {}).files || []).map((f) => [f.name, f]));
          await dbStoreFiles(
            nid,
            picked
              .filter((f) => f.kind !== 'prev' && f.kind !== 'team' && f.kind !== 'ignore')
              .map((f) => ({ ...f, role: 'new', first: (cov.get(f.name) || {}).first, last: (cov.get(f.name) || {}).last }))
          );
          dbTidy();
          if (!(await dbWrite())) {
            await idbSet('lastBuild', data);
            dbDownload();
            await new Promise((r) => setTimeout(r, 1500));
          } else {
            try {
              await idbSet('lastBuild', null);
            } catch (e) {
              /* none */
            }
          }
        } else await idbSet('lastBuild', data);
        sessionStorage.setItem('crJob', '1');
        // every last report is also read like Import codes once the register is open: a second (third …) report,
        // and the reports of the earlier tools (Material / Subcontractor report: a 'Coding' sheet). The first one went to the build.
        try {
          await idbSet(
            'pendImport',
            by('prev')
              .filter((f, i) => i > 0 || !/\.json$/i.test(f.name))
              .map((f) => ({ name: f.name, data: f.data }))
          );
        } catch (e) {
          /* the first report is in the build */
        }
        try {
          await idbSet(
            'lastFiles',
            picked.filter((f) => f.kind !== 'prev' && f.kind !== 'team' && f.kind !== 'ignore')
          );
        } catch (e) {
          /* the build itself is saved */
        }
        location.reload();
      } catch (err) {
        console.error(err);
        progressEnd();
        m.innerHTML =
          '<span style="color:#c00000">Could not create the register: ' + String(err.message || err).replace(/</g, '&lt;') + '</span>';
      }
    };
  };
  draw();
}
// the data file card on the start page
function dbCard() {
  const bs = dbBuilds(),
    b = bs[0];
  if (DBF.db)
    return `<div class="dbc ok"><span class="dbi">🗄</span><div><b>${esc(DBF.name)}</b><div class="s">${b ? esc(b.project) + ' register · updated ' + esc(String(b.built).slice(0, 10)) + ' · cut ' + esc(b.cut) : 'empty – the register goes here'}${DBF.h ? '' : ' · this browser cannot write to it: it downloads after each update'}</div></div><span class="sp"></span>${b && !document.getElementById('wrap').dataset.booted ? '<button id="sDbLast">Open the register</button>' : ''}<button id="sDbOpen">Open another…</button><button id="sDbNew">New…</button></div>`;
  if (DBF.pend)
    return `<div class="dbc"><span class="dbi">🗄</span><div><b>${esc(DBF.pend.name)}</b><div class="s">your data file – the browser asks once to open it</div></div><span class="sp"></span><button class="pri" id="sDbAllow">Open ${esc(DBF.pend.name)}</button><button id="sDbOpen">Open another…</button><button id="sDbNew">New…</button></div>`;
  return `<div class="dbc no"><span class="dbi">🗄</span><div><b>Data file</b><div class="s">One file per project on your computer keeps the register, your codes and the update log – not the browser.</div></div><span class="sp"></span><button id="sDbOpen">Open…</button><button class="pri" id="sDbNew">Create new…</button></div>`;
}
// open a build from the data file (ro = an older build, read only)
async function dbBoot(id, ro) {
  const data = await dbBuildData(id);
  if (!data) return;
  DBF.cur = id;
  DBF.ro = !!ro;
  document.getElementById('wrap').dataset.booted = '1';
  if (!ro)
    idbSet('dbCache', { name: DBF.name, id, data }).catch(() => {
      /* no copy: next time the file opens on a click */
    }); // a copy of the latest build, so the Tool opens at once next time
  boot(data);
}
(async () => {
  if (typeof DATA0 !== 'undefined' && DATA0) return boot(DATA0);
  let d = null;
  let h = null;
  try {
    if (!REG) h = await idbGet('dbHandle');
  } catch (e) {
    /* none */
  }
  if (h) {
    DBF.pend = h;
    let ok = false;
    try {
      ok = await dbUseHandle(h, false);
    } catch (e) {
      console.error(e);
    }
    if (ok) {
      const bs = dbBuilds(),
        want = +sessionStorage.getItem('crOpen') || 0;
      sessionStorage.removeItem('crOpen');
      const id = bs.some((b) => b.id === want) ? want : bs.length ? bs[0].id : 0;
      if (id) {
        try {
          return await dbBoot(id, id !== bs[0].id);
        } catch (e) {
          console.error(e);
        }
      }
    } else {
      let c = null;
      try {
        c = await idbGet('dbCache');
      } catch (e) {
        /* none */
      } // the browser forgot the permission: open at once from the copy, reconnect on the first click
      if (c && c.data && c.name === h.name) {
        DBF.pendH = h;
        DBF.cacheId = c.id;
        DBF.name = h.name;
        document.getElementById('wrap').dataset.booted = '1';
        try {
          return boot(c.data);
        } catch (e) {
          console.error(e);
        }
      }
    }
    showStart(false);
    return;
  }
  try {
    d = await idbGet('lastBuild');
  } catch (e) {
    /* no saved build */
  }
  if (d) {
    try {
      return boot(d);
    } catch (e) {
      console.error(e);
      showStart(false);
      document.getElementById('sMsg').innerHTML =
        '<span style="color:#c00000">The saved register could not be opened (' +
        String(e.message).replace(/</g, '&lt;') +
        ') – create it again.</span>';
      return;
    }
  }
  showStart(false);
})();
