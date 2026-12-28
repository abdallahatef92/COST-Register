'use strict';
// The Cost Register page: 1 Files · 2 Split · 3 Adjust · 4 Excel files · 5 Combine. This script only shows things and passes
// jobs to the worker (worker.js). Everything stays in this browser.
(() => {
  const VER = '__VER__',
    STEPS = ['Files', 'Split', 'Adjust', 'Excel files', 'Combine'],
    TILES = [
      ['cji3', 'CJI3', 'Project cost · layout COST01', 'First month: no date limit. After: from the 1st of the previous month.'],
      ['zscprg01', 'ZSCPRG01', 'Subcontractor certificates · layout SC BYDATE2'],
      ['zscsrv1', 'ZSCSRV1', 'Purchase order services'],
      [
        'zscd04',
        'ZSCD04',
        'Subcontractor deductions · layout SUBDED',
        'On the selection screen › Options: tick “Hide lines with no current/tot”.',
      ],
      [
        'zintc1',
        'ZINTC1',
        'Internal orders · layout ORDER COST',
        'Select Charged profit center. Order type › allocation structure: Equipment ZE01 · Fleet ZF01 · Transportation ZTM1 · Fuel ZFU1 · House charge HOUS.',
      ],
      ['mb52', 'MB52', 'Material groups · layout MB52-MAT G'],
      ['report', 'Last month’s Cost Register', 'The history and the codes · from month 2'],
      ['team', 'Coded Excel files', 'Only if one came back late'],
    ],
    SHEETS = 'Summary · PKG Summary · Indirect · Expenses · GL · WBS · Data · Checks';
  // the page's state: files (bytes stay here, so the worker can be started again), the codes and choices, what is on screen
  const S = {
    files: [],
    codes: {},
    cut: '',
    view: null,
    first: true,
    step: 0,
    msgs: [],
    back: [],
    find: '',
    only: '',
    open: new Set(),
    made: null,
  };
  const $ = (id) => document.getElementById(id),
    esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
    num = (v) => (Math.round(v || 0) || 0).toLocaleString('en-US'),
    cents = (v) => (v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`,
    MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    mon = (ym) => (ym ? `${MON[+ym.slice(5, 7) - 1]}-${ym.slice(2, 4)}` : 'No month'),
    day = (d) => (d ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : ''),
    size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'),
    tileOf = (f) => (f.summary || f.kind === 'prev' ? 'report' : f.kind === 'me2n' ? 'mb52' : f.kind);

  // ---------------------------------------------------------------- the worker: one, kept; started again when it breaks
  let W = null,
    sent = new Set(),
    serial = 0,
    chain = Promise.resolve(),
    busy = 0;
  const wait = new Map();
  function worker() {
    if (W) return W;
    const src = [...document.querySelectorAll('script[data-w]')].map((s) => s.textContent + '\n;\n');
    try {
      W = new Worker(URL.createObjectURL(new Blob(src, { type: 'text/javascript' })));
    } catch (e) {
      // a browser that allows no worker here: the same code on the page
      if (!globalThis.CRJobs)
        for (const s of src) document.head.append(Object.assign(document.createElement('script'), { textContent: s }));
      W = {
        terminate() {},
        postMessage: async ({ id, job, args }) => {
          try {
            got({ id, ok: await globalThis.CRJobs[job](args, (...x) => got({ id, step: x })) });
          } catch (err) {
            got({ id, err: String(err.message || err) });
          }
        },
      };
      return W;
    }
    W.onmessage = (e) => got(e.data);
    W.onerror = (e) => {
      e.preventDefault();
      lost(e.message || 'the browser stopped the calculation');
    };
    W.onmessageerror = () => lost('out of memory');
    return W;
  }
  function got({ id, ok, err, step }) {
    const w = wait.get(id);
    if (!w) return;
    if (step) return w.step(...step);
    wait.delete(id);
    if (err !== undefined) w.no(new Error(err));
    else w.ok(ok);
  }
  function lost(why) {
    if (W) W.terminate();
    W = null;
    sent = new Set();
    const all = [...wait.values()];
    wait.clear();
    all.forEach((w) => w.no(new Error(why)));
  }
  const call = (job, args, step) =>
    new Promise((ok, no) => {
      const id = ++serial;
      wait.set(id, { ok, no, step: step || (() => {}) });
      worker().postMessage({ id, job, args });
    });
  const MEMORY = /memory|allocation|invalid (string|array) length|stopped the calculation/i;
  // jobs run one after the other; the files the worker does not have yet go first; after a memory failure once more, afresh
  function run(job, args, step) {
    const go = async () => {
      worker();
      for (const f of S.files)
        if (!sent.has(f.id)) {
          await call('read', { id: f.id, name: f.name, data: f.data });
          sent.add(f.id);
        }
      return call(job, args, step);
    };
    const p = chain.then(async () => {
      busy++;
      try {
        return await go();
      } catch (e) {
        if (!MEMORY.test(e.message)) throw e;
        lost(e.message);
        return await go();
      } finally {
        busy--;
      }
    });
    chain = p.catch(() => {});
    return p;
  }
  const inputs = () => ({ ids: S.files.filter((f) => f.kind !== 'ignore').map((f) => f.id), codes: S.codes, cut: S.cut });

  // ---------------------------------------------------------------- progress and messages
  let shown = 0;
  function progress(text, part) {
    clearTimeout(shown);
    const put = () => {
      $('prog').className = 'on';
      $('prog').innerHTML = `<div role="status">${esc(text)}<i style="--p:${part || 0.05}"></i></div>`;
    };
    if ($('prog').className) put();
    else shown = setTimeout(put, 150); // a quick job shows nothing
  }
  function done() {
    clearTimeout(shown);
    $('prog').className = '';
  }
  const why = (e) =>
    MEMORY.test(e.message)
      ? 'the browser ran out of memory. Close other tabs and programs, use Chrome or Edge (64-bit), and try again. Nothing you did is lost'
      : e.message;

  // ---------------------------------------------------------------- kept in this browser: the files once, the codes at each change
  const idb = (mode, fn) =>
    new Promise((ok, no) => {
      const q = indexedDB.open('cost-register-steps', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onerror = () => no(q.error);
      q.onsuccess = () => {
        const tx = q.result.transaction('kv', mode),
          r = fn(tx.objectStore('kv'));
        tx.oncomplete = () => {
          q.result.close();
          ok(r && r.result);
        };
        tx.onerror = tx.onabort = () => no(tx.error);
      };
    });
  let keepFails = false;
  async function keep(file) {
    try {
      if (file) await idb('readwrite', (s) => s.put(file, 'f:' + file.id));
      const { data, ...x } = { files: S.files.map((f) => f.id), codes: S.codes, cut: S.cut, first: S.first, step: S.step, built: !!S.view };
      await idb('readwrite', (s) => s.put(x, 'state'));
      keepFails = false;
    } catch (e) {
      keepFails = true;
    }
  }
  const forget = (id) => idb('readwrite', (s) => (id ? s.delete('f:' + id) : s.clear())).catch(() => {});

  // ---------------------------------------------------------------- files in
  async function bytes(f) {
    for (let i = 0; ; i++)
      try {
        return new Uint8Array(await f.arrayBuffer());
      } catch (e) {
        if (i === 2) throw new Error('it could not be opened. Close it in Excel (or let OneDrive finish downloading it) and add it again');
        await new Promise((r) => setTimeout(r, 400));
      }
  }
  let adding = Promise.resolve();
  const add = (list) => (adding = adding.then(() => addNow(list)).catch((e) => console.error(e)));
  async function addNow(list) {
    if (!list.length) return;
    S.msgs = [];
    const coded = [],
      say = (t, k = 'bad') => S.msgs.push([k, t]);
    let changed = false;
    for (const [i, f] of list.entries()) {
      progress(`Reading ${i + 1} of ${list.length}: ${f.name}`, (i + 0.3) / list.length);
      try {
        if (/^~\$/.test(f.name)) continue; // Excel's own lock file
        if (!/\.(xlsx|xlsm|xlsb|xls|json)$/i.test(f.name)) throw new Error('it is not an Excel file');
        const data = await bytes(f);
        if (!data.length) throw new Error('the file is empty');
        const twin = S.files.find((x) => x.name === f.name);
        if (twin && twin.data.length === data.length && twin.data.every((b, j) => b === data[j])) {
          say(`${f.name} is already added`, '');
          continue;
        }
        const id = Date.now().toString(36) + '-' + ++serial,
          info = await run('read', { id, name: f.name, data });
        sent.add(id);
        const x = { id, name: f.name, data, ...info };
        delete x.codes;
        if (x.kind === 'ignore') {
          throw new Error('it is not one of the files below. Check the SAP transaction and the layout');
        }
        const here = project();
        if (x.kind === 'cji3' && here && x.proj && x.proj !== here)
          throw new Error(`it is project ${x.proj}, this register is ${here}. Use New project on top first`);
        // a coded file of the register on screen goes straight to Combine
        if (x.kind === 'team' && S.view && !S.first) {
          coded.push({ name: f.name, data });
          continue;
        }
        if (twin) {
          remove(twin.id);
          say(`${f.name}: the newer one replaces the one that was here`, '');
        }
        if (here && x.proj && x.proj !== here && x.kind !== 'cji3')
          say(`${f.name} looks like project ${x.proj}, the CJI3 is ${here}. If it is the wrong file, remove it with ✕`, '');
        if (info.codes) {
          // the codes of last month's file – unless this browser has newer ones
          if (!S.codes.at || !info.codes.at || info.codes.at >= S.codes.at) {
            S.codes = { ...info.codes, from: id };
            say(`${f.name}: last month’s codes and your choices on Split and Adjust are back`, 'ok');
          } else say(`${f.name}: its history is used, but your codes here are newer and are kept`, '');
        }
        S.files.push(x);
        S.first = changed = true;
        await keep(x);
      } catch (e) {
        say(`${f.name}: ${why(e)}.`);
      }
    }
    done();
    if (changed) {
      S.view = null;
      S.made = null;
      S.cut = '';
      S.step = 0;
    }
    const onCombine = S.step === 4 && !changed;
    if (onCombine) [S.back, S.msgs] = [S.msgs, []]; // shown under the box where the files were dropped
    draw();
    if (coded.length) await combine(coded, onCombine ? S.back : []);
    keep();
  }
  function remove(id) {
    S.files = S.files.filter((f) => f.id !== id);
    if (sent.delete(id) && W) run('drop', [id]).catch(() => {});
    if (S.codes.from === id) S.codes = {};
    forget(id);
    S.view = S.made = null;
    S.first = true;
    S.cut = '';
    keep();
  }
  const project = () => (S.files.find((f) => f.kind === 'cji3' && f.proj) || {}).proj || '';

  // ---------------------------------------------------------------- the calculation; edits made while it runs go into the next one
  let again = false,
    running = null;
  function rebuild(text = 'Working out the cost') {
    if (running) {
      again = true;
      return running;
    }
    return (running = (async () => {
      let ok = true;
      do {
        again = false;
        progress(text, 0.4);
        const asked = S.codes;
        try {
          const r = await run('build', { ...inputs(), first: S.first });
          if (S.codes === asked && !again) S.codes = r.codes;
          else S.codes = { ...r.codes, ...pickChoices(S.codes) };
          S.view = r.view;
          if (r.teamIn.length) S.back = [['ok', `The codes of ${r.teamIn.join(', ')} are in.`]];
          S.cut = again ? S.cut : r.view.cut;
          S.first = false;
          S.made = null;
        } catch (e) {
          ok = false;
          S.msgs = [['bad', `This did not work: ${why(e)}.`]];
        }
      } while (again);
      running = null;
      done();
      S.codes.at = new Date().toISOString();
      delete S.codes.from;
      keep();
      return ok;
    })());
  }
  const CHOICES = ['rules', 'uns', 'unsc', 'depx', 'own', 'ownSet', 'vat', 'vatFrom', 'roll'],
    pickChoices = (c) => Object.fromEntries(CHOICES.filter((k) => c[k] !== undefined).map((k) => [k, c[k]]));
  async function choose(change, text) {
    S.codes = { ...S.codes, ...change };
    draw();
    await rebuild(text);
    draw();
  }
  async function go(n) {
    await adding; // files still being read come first
    if (n > 0 && !S.view) {
      if (!project() && !S.files.some((f) => f.kind === 'cji3')) {
        S.msgs = [['bad', 'Add the CJI3 first – it is the only file that is required.']];
        return draw();
      }
      if (!(await rebuild('Splitting the cost'))) return draw();
    }
    if (n !== S.step || n) S.msgs = [];
    S.step = n;
    draw();
    scrollTo(0, 0);
    keep();
  }

  // ---------------------------------------------------------------- files out
  function save({ blob, name }) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
  }
  let making = false;
  async function make(which, report) {
    if (making) return;
    if (running) await running; // a change still being worked out goes into the file
    const key = JSON.stringify([which, report]);
    if (S.made && S.made.key === key) return save(S.made); // nothing changed since: the same file at once
    const at = document.activeElement.id;
    making = true;
    draw();
    try {
      const codes = S.codes,
        r = await run('make', { ...inputs(), which, report }, (t, p) => progress('Making ' + t, p));
      if (S.codes === codes) {
        S.codes = { ...S.codes, tfiles: { ...S.codes.tfiles, sent: r.sent } };
        S.made = { key, name: r.name, blob: r.blob, at: new Date().toTimeString().slice(0, 5) };
      }
      S.msgs = [];
      save(r);
      keep();
    } catch (e) {
      S.msgs = [['bad', `The file was not made: ${why(e)}.`]];
    }
    making = false;
    done();
    draw();
    if (at && document.activeElement === document.body && $(at)) $(at).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- coded files back
  async function combine(files, before) {
    if (running) await running;
    S.step = 4;
    progress(`Reading ${many(files.length, 'coded file')}`, 0.3);
    try {
      const r = await run('team', { ...inputs(), files });
      S.codes = { ...r.codes, at: new Date().toISOString() };
      S.view = r.view;
      S.back = [...before, ...r.msg];
      S.made = null;
    } catch (e) {
      S.back = [['bad', `The coded files were not read: ${why(e)}.`]];
    }
    done();
    draw();
    keep();
  }

  // ================================================================ the screens
  const msgs = (list) =>
      list.length ? `<div class="msgs" role="status">${list.map(([k, t]) => `<div class="msg ${k}">${esc(t)}</div>`).join('')}</div>` : '',
    head = (h, p) => `<div class="head"><h2 tabindex="-1">${h}</h2><p class="mut">${p}</p></div>`;

  function checks() {
    const out = [],
      cj = S.files.filter((f) => f.kind === 'cji3'),
      past = cj.filter((f) => f.summary),
      now = cj.filter((f) => !f.summary),
      has = (k) => S.files.some((f) => f.kind === k);
    if (!cj.length) return S.files.length ? [['', 'The CJI3 is still missing – it is required.']] : [];
    const all = new Set(cj.flatMap((f) => f.months)),
      list = [...all].filter(Boolean).sort(),
      gap = [];
    for (let [y, m] = (list[0] || '0-0').split('-').map(Number), k = list[0]; k && k < list[list.length - 1]; ) {
      if (!all.has(k)) gap.push(mon(k));
      if (++m > 12) {
        m = 1;
        y++;
      }
      k = `${y}-${String(m).padStart(2, '0')}`;
    }
    if (gap.length) out.push(['', `No CJI3 lines in ${gap.join(', ')}. Is a file missing?`]);
    for (const f of now)
      if (f.grand !== null && Math.abs(f.grand - f.sum) > 0.005)
        out.push(['bad', `${f.name}: SAP’s total row says ${cents(f.grand)}, its lines add up to ${cents(f.sum)}. Download it again.`]);
    if (past.length && !now.length) out.push(['', 'Now add the CJI3 of the new month.']);
    if (past.length && now.length) {
      const end = past
          .map((f) => f.last)
          .sort()
          .pop()
          .slice(0, 7),
        from = now
          .map((f) => f.first)
          .sort()[0]
          .slice(0, 7);
      if (from > end)
        out.push([
          'bad',
          `The new CJI3 starts in ${mon(from)}, last month’s Cost Register ends in ${mon(end)}. Download the CJI3 from the month before, so nothing is missed.`,
        ]);
    }
    if (!past.length && now.length)
      out.push([
        '',
        `No last month’s Cost Register: only the months in this CJI3 will show (${mon(list[0])} to ${mon(list[list.length - 1])}).`,
      ]);
    if (has('zscsrv1') && !has('zscprg01')) out.push(['', 'ZSCSRV1 is used only together with ZSCPRG01. Add that one too.']);
    return out;
  }
  function pFiles() {
    const tiles = TILES.map(([k, name, what, hint]) => {
      const fs = S.files.filter((f) => tileOf(f) === k);
      return `<div class="tile${fs.length ? ' ok' : ''}" data-kind="${k}"><h3>${name}${k === 'cji3' && !fs.length ? '<em>required</em>' : ''}${fs.length ? '<span aria-label="added">✓</span>' : ''}</h3><p>${what}</p>${fs
        .map(
          (f) =>
            `<div class="f"><span>${esc(f.name)}</span><small>${f.n ? many(f.n, 'line') + ' · ' : ''}${size(f.data.length)}</small><button class="x" data-do="remove" data-id="${f.id}" aria-label="Remove ${esc(f.name)}" title="Remove">✕</button></div>`
        )
        .join('')}${hint && !fs.length ? `<div class="hint">${hint}</div>` : ''}</div>`;
    }).join('');
    return `${head('Add the SAP files', 'Everything stays on this computer. Nothing is uploaded.')}
    <label class="drop"><b>Drop all the files here, or click</b><span class="mut">All at once, any file names. Each one is recognised.</span><input type="file" id="pick" multiple accept=".xlsx,.xlsm,.xlsb,.xls,.json"></label>
    ${msgs([...S.msgs, ...checks()])}<div class="tiles">${tiles}</div>
    <div class="acts">${S.files.length ? '<button class="btn" data-do="clear">Clear</button>' : ''}<button class="btn pri big" id="build" data-do="go" data-n="1">Split the cost ›</button></div>`;
  }

  function tie() {
    const t = S.view.tie,
      x = (label, v, sign) => (Math.abs(v) < 0.005 ? '' : `<div><small>${label}</small><b>${sign}${cents(Math.abs(v))}</b></div>`),
      signed = (label, v) => x(label, v, v < 0 ? '+ ' : '− '),
      ok = Math.abs(t.diff) < 0.005;
    return `<section class="card tie" aria-label="Tie to CJI3"><div><small>CJI3, all ${num(t.n)} lines</small><b>${cents(t.sap)}</b></div>${signed('Revenue', t.revenue)}${signed('Client deductions', t.deductions)}${signed('After the cut date', t.late)}${x('Added on Adjust', t.added, t.added < 0 ? '− ' : '+ ')}${signed('Taken out on Adjust', t.taken)}<div><small>Cost to date</small><b>= ${cents(S.view.td)}</b></div><div><small>Difference to CJI3</small><b class="${ok ? 'good' : 'err'}">${cents(t.diff)} ${ok ? '✓' : '✕'}</b></div></section>`;
  }
  const found = (g) => {
    const q = S.find.trim().toLowerCase();
    return (!S.only || S.only === g.file) && (!q || `${g.gl} ${g.name}`.toLowerCase().includes(q));
  };
  const splitTotal = () => {
    const V = S.view;
    if (!S.only && !S.find.trim())
      return `<td></td><td colspan="4">All files</td><td class="n">${num(V.mo)}</td><td class="n">${num(V.td)}</td>`;
    const list = V.gls.filter(found);
    return `<td></td><td colspan="4">Shown: ${many(list.length, 'GL')}</td><td class="n">${num(list.reduce((s, g) => s + g.mo, 0))}</td><td class="n">${num(list.reduce((s, g) => s + g.td, 0))}</td>`;
  };
  const splitRows = () => {
    const V = S.view,
      by = new Map();
    for (const g of V.gls) by.set(g.gl, [...(by.get(g.gl) || []), g.file]);
    if (!V.gls.some(found))
      return '<tr><td></td><td colspan="6">No GL matches. <button class="lk" data-do="all">Show all</button></td></tr>';
    return V.files
      .map((f) => {
        const list = V.gls.filter((g) => g.file === f.id && found(g));
        if (!list.length) return '';
        return (
          `<tr class="band" style="--c:var(--${f.id})"><td></td><td colspan="3">${esc(f.name)} <small>${many(list.length, 'GL')}</small></td><td class="n">${num(list.reduce((s, g) => s + g.n, 0))}</td><td class="n">${num(list.reduce((s, g) => s + g.mo, 0))}</td><td class="n">${num(list.reduce((s, g) => s + g.td, 0))}</td></tr>` +
          list
            .map((g) => {
              const k = f.id + '|' + g.gl,
                other = by.get(g.gl).filter((x) => x !== f.id),
                open = S.open.has(k);
              return `<tr class="${g.own ? 'own' : ''}"><td><button class="x" data-do="lines" data-k="${k}" aria-expanded="${open}" aria-label="Largest lines of ${esc(g.gl)} ${esc(g.name)}">${open ? '−' : '+'}</button></td><td>${esc(g.gl)}</td><td>${g.gl || g.name ? esc(g.name) : '<span class="mut">No GL (quantity only)</span>'}${other.length ? ` <small>also in ${other.map((x) => esc(V.files.find((y) => y.id === x).name)).join(', ')}</small>` : ''}</td><td><select data-ch="gl" data-gl="${esc(g.gl)}" data-name="${esc(g.name)}" aria-label="${esc(g.gl)} ${esc(g.name)} goes to">${V.files.map((x) => `<option value="${x.id}"${x.id === f.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${g.own ? ` <button class="lk" data-do="unrule" data-gl="${esc(g.gl)}">↺ Undo</button>` : ''}</td><td class="n">${num(g.n)}</td><td class="n">${num(g.mo)}</td><td class="n">${num(g.td)}</td></tr>${open ? `<tr class="sub"><td colspan="7" data-lines="${k}">Reading…</td></tr>` : ''}`;
            })
            .join('')
        );
      })
      .join('');
  };
  function pSplit() {
    const V = S.view;
    return `${head('Split', 'Each coloured band is one of the five Excel files. Change “Goes to” if a GL belongs in another file: all its lines move.')}${msgs(S.msgs)}${tie()}
    <section class="card"><div class="bar"><input type="search" id="find" placeholder="Find a GL or a name" aria-label="Find a GL or a name" value="${esc(S.find)}"><select class="sel" data-ch="only" aria-label="Show one file"><option value="">Every file</option>${V.files.map((f) => `<option value="${f.id}"${S.only === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select><span class="${V.unmapped ? 'err' : 'good'}">${V.unmapped ? `${many(V.unmapped, 'line')} fit no rule: they are in G&amp;A until you move their GL` : 'Every line has a file ✓'}</span></div>
    <div class="tw"><table><thead><tr><th></th><th>GL</th><th>Name</th><th>Goes to</th><th class="n">Lines</th><th class="n">${V.label}</th><th class="n">To date</th></tr></thead><tbody id="gls">${splitRows()}</tbody><tfoot><tr class="tot" id="shown">${splitTotal()}</tr></tfoot></table></div></section>`;
  }
  async function showLines(k) {
    const cell = () => document.querySelector(`[data-lines="${CSS.escape(k)}"]`),
      [file, gl] = k.split('|');
    try {
      const r = await run('lines', { ...inputs(), file, gl });
      if (cell())
        cell().innerHTML = `<small>${r.n > r.top.length ? `The largest ${r.top.length} of ${many(r.n, 'line')}` : many(r.n, 'line')}</small><table><thead><tr><th>Date</th><th>Type</th><th>Document</th><th>WBS</th><th>Partner</th><th>Text</th><th class="n">Amount</th></tr></thead><tbody>${r.top.map((l) => `<tr><td>${esc(day(l.date))}</td><td>${esc(l.type)}</td><td>${esc(l.doc)}</td><td>${esc(l.wbs)}</td><td><bdi>${esc(l.who)}</bdi></td><td><bdi>${esc(l.text)}</bdi></td><td class="n">${cents(l.amt)}</td></tr>`).join('')}</tbody></table>`;
    } catch (e) {
      if (cell()) cell().textContent = why(e);
    }
  }

  // one kind of cost that waits outside CJI3: invoices (c) or orders (o)
  function waiting(v, title, sub, word) {
    const V = S.view,
      every = V.adj[v],
      list = every.filter((d) => !d.late),
      after = every.length - list.length;
    if (!every.length) return '';
    const mode = ((v === 'c' ? S.codes.unsc : S.codes.uns) || {}).mode || 'none',
      total = list.reduce((s, d) => s + d.amt, 0),
      on = list.reduce((s, d) => s + d.on, 0),
      nOn = list.filter((d) => d.on || (mode === 'pick' && picks(v).has(d.key))).length,
      months = [...new Set(every.map((d) => d.ym))],
      open = S.open.has('adj:' + v);
    const rows = open
      ? months
          .map((ym) => {
            const ds = every.filter((d) => d.ym === ym),
              late = ds.every((d) => d.late);
            return (
              `<tr class="mon"><td><input type="checkbox" data-ch="month" data-v="${v}" data-ym="${ym}" ${late ? 'disabled' : ds.every(isOn(v)) ? 'checked' : ''} aria-label="Every ${word} of ${mon(ym)}"></td><td colspan="4">${mon(ym)} · ${many(ds.length, word)}</td><td class="n">${num(ds.reduce((s, d) => s + d.amt, 0))}</td></tr>` +
              ds
                .map(
                  (d) =>
                    `<tr><td><input type="checkbox" data-ch="doc" data-v="${v}" data-key="${esc(d.key)}" ${d.late ? 'disabled' : isOn(v)(d) ? 'checked' : ''} aria-label="${word} ${esc(d.doc)}"></td><td>${esc(d.doc)}</td><td><bdi>${esc(d.who)}</bdi></td><td><bdi>${esc(d.group)}</bdi></td><td>${d.notOk ? '<span class="err">not approved</span>' : ''}${d.late ? ' <span class="mut">after the cut date</span>' : ''}</td><td class="n">${num(d.amt)}</td></tr>`
                )
                .join('')
            );
          })
          .join('')
      : '';
    return `<section class="card"><div class="dec"><div class="t"><h3>${title}</h3><p>${sub}</p></div><div class="fig"><small>Waiting to ${V.label}</small>${num(total)}</div><div class="fig"><small>Added</small><b class="${on ? 'good' : ''}">${num(on)}</b></div>
    <span class="seg" role="group" aria-label="${title}"><button data-do="uns" data-v="${v}" data-m="none" class="${mode === 'none' || !nOn ? 'on' : ''}" aria-pressed="${mode === 'none' || !nOn}">Add none</button><button data-do="uns" data-v="${v}" data-m="cut" class="${mode === 'cut' ? 'on' : ''}" aria-pressed="${mode === 'cut'}">Add all ${v === 'c' ? 'approved ' : ''}to ${V.label}</button></span></div>
    <details data-adj="${v}"${open ? ' open' : ''}><summary>Choose one by one (${num(nOn)} of ${num(list.length)} ticked${after ? ` · ${num(after)} after the cut date` : ''})</summary><div class="scroll"><table><thead><tr><th></th><th>${v === 'c' ? 'Invoice' : 'Order'}</th><th>${v === 'c' ? 'Subcontractor' : 'Name'}</th><th>${v === 'c' ? 'Type of works' : 'Kind'}</th><th></th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table></div></details></section>`;
  }
  const picks = (v) => new Set(((v === 'c' ? S.codes.unsc : S.codes.uns) || {}).pick || []),
    isOn = (v) => {
      const st = (v === 'c' ? S.codes.unsc : S.codes.uns) || {},
        p = picks(v);
      return (d) =>
        !d.late && (st.mode === 'cut' ? Math.abs(d.on) > 0.004 : st.mode === 'pick' ? p.has(d.key) || Math.abs(d.on) > 0.004 : false);
    };
  function pAdjust() {
    const A = S.view.adj,
      vat = S.codes.vat || 'Exclude VAT',
      dep = S.codes.depx || {},
      depAll = A.dep.reduce((s, d) => s + d.amt, 0),
      depOff = A.dep.reduce((s, d) => s + d.off, 0),
      own = S.codes.own || {},
      dmode = dep.mode === 'all' ? 'all' : Math.abs(depOff) > 0.004 ? 'some' : 'none';
    return `${head('Adjust', 'What is not in CJI3 yet. Nothing is added unless you say so.')}${msgs(S.msgs)}${tie()}
    ${waiting('c', 'Pending subcontractor invoices', 'In ZSCPRG01, not posted in CJI3 yet.', 'invoice')}
    ${waiting('o', 'Orders not settled', 'In ZINTC1, not settled into CJI3 yet.', 'order')}
    <section class="card"><div class="dec"><div class="t"><h3>VAT on subcontractor invoices</h3><p>${S.files.some((f) => f.kind === 'zscprg01') ? 'CJI3 is without VAT.' : 'Needs ZSCPRG01.'}</p></div><select class="sel" data-ch="vat" aria-label="VAT on subcontractor invoices">${['Exclude VAT', 'Include VAT', 'Include VAT before date'].map((x) => `<option${x === vat ? ' selected' : ''}>${x}</option>`).join('')}</select>${vat === 'Include VAT before date' ? `<input type="date" data-ch="vatFrom" value="${esc(S.codes.vatFrom || '')}" aria-label="VAT is included on invoices dated before">` : ''}</div>${vat === 'Include VAT before date' && !S.codes.vatFrom ? '<p class="err">Pick the date: VAT is included on invoices dated before it.</p>' : ''}</section>
    ${
      A.dep.length
        ? `<section class="card"><div class="dec"><div class="t"><h3>Asset depreciation</h3><p>It is in CJI3. You can take it out of the cost.</p></div><div class="fig"><small>In CJI3</small>${num(depAll)}</div><div class="fig"><small>Taken out</small>${num(depOff)}</div><span class="seg" role="group" aria-label="Asset depreciation"><button data-do="dep" data-m="none" class="${dmode === 'none' ? 'on' : ''}" aria-pressed="${dmode === 'none'}">Keep</button><button data-do="dep" data-m="all" class="${dmode === 'all' ? 'on' : ''}" aria-pressed="${dmode === 'all'}">Take all out</button></span></div>
    <details data-adj="dep"${S.open.has('adj:dep') ? ' open' : ''}><summary>Choose the months</summary><table><tbody>${A.dep.map((d) => `<tr><td style="width:40px"><input type="checkbox" data-ch="dep" data-k="${d.k}" ${Math.abs(d.off) > 0.004 ? 'checked' : ''} aria-label="Take ${mon(d.ym)} out"></td><td>${d.k === '0' ? 'Opening' : mon(d.ym)} – take out</td><td class="n">${num(d.amt)}</td></tr>`).join('')}</tbody></table></details></section>`
        : ''
    }
    ${A.own.length ? `<section class="card"><h3>Owner-supplied material</h3><p class="mut">Quantity only in CJI3. Type a rate to add quantity × rate, or leave it empty.</p><details data-adj="own"${S.open.has('adj:own') ? ' open' : ''}><summary>${many(A.own.length, 'item')} · added ${num(A.own.reduce((s, o) => s + o.amt, 0))}</summary><div class="scroll"><table><thead><tr><th>Material</th><th class="n">Quantity</th><th>Unit</th><th class="n">Rate</th><th class="n">Added</th></tr></thead><tbody>${A.own.map((o) => `<tr><td><bdi>${esc(o.name)}</bdi></td><td class="n">${o.qty.toLocaleString('en-US')}</td><td>${esc(o.unit)}</td><td class="n"><input type="number" min="0" step="any" style="width:110px" data-ch="own" data-k="${esc(o.k)}" value="${own[o.k] > 0 && (S.codes.ownSet || {})[o.k] !== 'no' ? own[o.k] : ''}" aria-label="Rate of ${esc(o.name)}"></td><td class="n">${num(o.amt)}</td></tr>`).join('')}</tbody></table></div></details></section>` : ''}`;
  }

  const saved = () =>
    S.made
      ? `<p class="msg ok" role="status">✓ ${esc(S.made.name)} · ${size(S.made.blob.size)} · made at ${S.made.at}. It is in your Downloads folder. <button class="lk" data-do="again">Save it again</button></p>`
      : '';
  function pOut() {
    const V = S.view,
      off = making ? ' disabled' : '',
      row = (f) =>
        `<tr><td><b>${esc(`${V.project} ${f.name} ${V.label}.xlsx`)}</b><br><small>${f.items ? (f.toCode ? `${num(f.toCode)} of ${many(f.items, 'item')} to code` : `${many(f.items, 'item')}, all coded`) : 'nothing to code'}</small></td><td class="n">${num(f.td)}</td><td class="act"><button class="btn" data-do="make" data-f="${f.id}"${off}>Download</button></td></tr>`;
    return `${head('Excel files', 'The Summary is yours: it holds the five files together. Send the other five to the teams: the coding is done inside them.')}${msgs(S.msgs)}
    <section class="card"><div class="acts" style="justify-content:space-between;margin-bottom:12px"><p>All six files in one ZIP.</p><button class="btn pri big" id="zip" data-do="zip"${off}>Download all (ZIP)</button></div>${saved()}
    <table><thead><tr><th>File</th><th class="n">To date</th><th></th></tr></thead><tbody><tr class="sum"><td><b>Summary · ${esc(`${V.project} Cost Register ${V.label}.xlsx`)}</b><br><small>${SHEETS}</small></td><td class="n">${num(V.td)}</td><td class="act"><button class="btn" data-do="report"${off}>Download</button></td></tr>${V.files.map(row).join('')}<tr class="tot"><td>Sum of the five files</td><td class="n">${num(V.files.reduce((s, f) => s + f.td, 0))}</td><td></td></tr></tbody></table></section>
    ${V.older ? `<section class="card"><label class="roll"><input type="checkbox" data-ch="roll"${S.codes.roll ? ' checked' : ''}><span><b>Roll earlier years into one “Previous years” block</b><br><span class="mut">Smaller files.</span></span></label></section>` : ''}`;
  }
  function pBack() {
    const V = S.view,
      off = making ? ' disabled' : '';
    return `${head('Combine', 'Add the coded files back, then download the month’s Cost Register.')}
    <div class="two"><div><label class="drop"><b>Drop the coded Excel files here, or click</b><span class="mut">One, some or all.</span><input type="file" id="coded" multiple accept=".xlsx"></label>${msgs(S.back)}
    <section class="card"><table><thead><tr><th>File</th><th>Coding</th></tr></thead><tbody>${V.files
      .filter((f) => f.items)
      .map(
        (f) =>
          `<tr><td>${esc(f.name)}</td><td>${f.back ? '<b class="good">✓ back</b> · ' : '<span class="mut">not back yet</span> · '}${f.toCode ? `${num(f.toCode)} of ${num(f.items)} to code` : '<span class="good">all coded</span>'}</td></tr>`
      )
      .join('')}</tbody></table></section></div>
    <section class="card"><h3>${esc(`${V.project} Cost Register ${V.label}.xlsx`)}</h3><p class="mut">${SHEETS}</p><p style="margin:10px 0">Cost to date <b>${cents(V.td)}</b><br>What has no code shows as “Not coded”.</p>${msgs(S.msgs)}<button class="btn pri big" id="report" data-do="report"${off}>Download Cost Register</button><div style="margin-top:12px">${S.made && /\.xlsx$/.test(S.made.name) ? saved() : ''}</div><p class="keep"><b>Keep this file.</b> Next month add it with the new SAP files: it holds the history and the codes.</p></section></div>`;
  }
  const PAGES = [pFiles, pSplit, pAdjust, pOut, pBack];

  const GUIDE = `<h2>How the month works · خطوات الشهر</h2>
  <ol><li><b>Files.</b> Download the SAP reports and drop them all together. From month 2, add last month’s Cost Register too.</li><li><b>Split.</b> Check which Excel file each GL goes to. The difference to CJI3 must be 0.</li><li><b>Adjust.</b> Decide on pending invoices, orders not settled and VAT.</li><li><b>Excel files.</b> Download the ZIP and send each team its file. They code PKG, MNL and cost element on the Coding sheet.</li><li><b>Combine.</b> Drop the coded files back and download the month’s Cost Register. Keep it for next month.</li></ol>
  <ol dir="rtl" lang="ar"><li><b>الملفات:</b> نزّل تقارير SAP وضعها كلها مرة واحدة. من الشهر الثاني أضف ملف Cost Register الخاص بالشهر السابق.</li><li><b>التقسيم:</b> راجع كل حساب GL يذهب لأي ملف. الفرق مع CJI3 يجب أن يكون صفر.</li><li><b>التسويات:</b> قرر بخصوص المستخلصات المعلقة والأوامر غير المسواة وضريبة القيمة المضافة.</li><li><b>ملفات الإكسل:</b> نزّل ملف ZIP وأرسل لكل فريق ملفه ليكتب الأكواد في شيت Coding.</li><li><b>التجميع:</b> أعد الملفات بعد التكويد ونزّل Cost Register الشهر واحتفظ به للشهر القادم.</li></ol>
  <p class="mut">Used words: GL = SAP cost element (account). PKG = work package. MNL = Material, Subcontract, Labour, Equipment, Other. Cut date = the last day that counts.</p>
  <form method="dialog" class="acts"><button class="btn pri">Close</button></form>`;

  function draw() {
    const V = S.view,
      a = document.activeElement,
      // the control in use keeps the focus and the lists their place
      mark =
        a &&
        a !== document.body &&
        (a.id
          ? '#' + a.id
          : a.dataset && Object.keys(a.dataset).length
            ? a.tagName +
              Object.entries(a.dataset)
                .map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`)
                .join('')
            : ''),
      tops = [...document.querySelectorAll('.scroll')].map((x) => x.scrollTop),
      last = STEPS.length - 1,
      ok = V && Math.abs(V.tie.diff) < 0.005 && !V.tie.bad.length;
    document.title = `${V ? V.project + ' · ' : ''}Cost Register ${VER}`;
    $('app').innerHTML =
      `<header><h1>Cost Register</h1><span class="v">${VER}</span><span class="sp"></span>${V ? `<span class="pill">${esc(V.project)}</span><label class="pill cut">Cut date <select id="cut" data-ch="cut">${V.cuts.map((c) => `<option value="${c}"${c === V.cut ? ' selected' : ''}>${day(c)}</option>`).join('')}</select></label>` : ''}<button class="pill" data-do="guide">الدليل · Guide</button>${S.files.length ? '<button class="pill" data-do="new">New project</button>' : ''}</header>
    <nav aria-label="Steps">${STEPS.map((s, i) => `<button data-do="go" data-n="${i}" class="${i === S.step ? 'on' : V && i < S.step ? 'done' : ''}"${i === S.step ? ' aria-current="step"' : ''}${i && !V ? ' disabled' : ''} aria-label="${i + 1} ${s}"><i>${V && i < S.step ? '✓' : i + 1}</i><span>${s}</span></button>`).join('')}</nav>
    <main>${keepFails ? '<div class="msgs"><div class="msg">This browser cannot keep the files. Do not close the page before you have downloaded the Cost Register.</div></div>' : ''}${PAGES[S.step]()}</main>
    ${V ? `<footer><span class="dif">Difference to CJI3: <b class="${ok ? 'good' : 'err'}">${cents(V.tie.diff)} ${ok ? '✓' : '✕'}</b></span><span class="mut">Cost to date <b>${cents(V.td)}</b></span><span class="sp"></span>${S.step ? `<button class="btn" data-do="go" data-n="${S.step - 1}">‹ Back</button>` : ''}${S.step && S.step < last ? `<button class="btn pri" id="next" data-do="go" data-n="${S.step + 1}">${STEPS[S.step + 1]} ›</button>` : ''}</footer>` : ''}`;
    document.querySelectorAll('.scroll').forEach((x, i) => (x.scrollTop = tops[i] || 0));
    if (mark && document.querySelector(mark)) document.querySelector(mark).focus({ preventScroll: true });
    if (S.step === 1) for (const k of S.open) if (!k.startsWith('adj:')) showLines(k);
  }

  // ---------------------------------------------------------------- clicks and changes
  const act = {
    go: (d) => go(+d.n),
    remove: (d) => {
      remove(d.id);
      S.msgs = [];
      draw();
    },
    clear: () => act.new(),
    new: async () => {
      if (
        S.view &&
        !confirm(
          `Start again with no files?\n\nThis browser keeps one register at a time. Download the Cost Register of ${S.view.project} first: it holds your codes.`
        )
      )
        return;
      lost('stopped');
      Object.assign(S, {
        files: [],
        codes: {},
        cut: '',
        view: null,
        first: true,
        step: 0,
        msgs: [],
        back: [],
        find: '',
        only: '',
        made: null,
      });
      S.open.clear();
      done();
      await forget();
      draw();
    },
    guide: () => $('guide').showModal(),
    all: () => {
      S.find = S.only = '';
      draw();
      $('find').focus();
    },
    lines: (d) => {
      if (!S.open.delete(d.k)) S.open.add(d.k);
      draw();
    },
    unrule: (d) =>
      choose({ rules: (S.codes.rules || []).filter((r) => !(r.ce === d.gl && !r.cen && !r.type && !r.wbs)) }, 'Splitting the cost again'),
    uns: (d) => choose({ [d.v === 'c' ? 'unsc' : 'uns']: { mode: d.m, pick: [] } }),
    dep: (d) => choose({ depx: { mode: d.m, pick: [] } }),
    make: (d) => make([d.f], false),
    report: () => make([], true),
    zip: () =>
      make(
        S.view.files.map((f) => f.id),
        true
      ),
    again: () => save(S.made),
  };
  const tick = (v, keys, on) => {
    const now = new Set(S.view.adj[v].filter(isOn(v)).map((d) => d.key));
    keys.forEach((k) => (on ? now.add(k) : now.delete(k)));
    return choose({ [v === 'c' ? 'unsc' : 'uns']: { mode: now.size ? 'pick' : 'none', pick: [...now] } });
  };
  const change = {
    cut: (t) => {
      S.cut = t.value;
      choose({}, 'Changing the cut date');
    },
    only: (t) => {
      S.only = t.value;
      draw();
    },
    gl: async (t) => {
      const { gl, name } = t.dataset,
        file = t.value;
      try {
        const rule = await run('rule', { gl, name, file });
        await choose(
          { rules: [rule, ...(S.codes.rules || []).filter((r) => !(r.ce === gl && !r.cen && !r.type && !r.wbs))] },
          'Splitting the cost again'
        );
        // the GL is in another band now: go with it, its Undo is next to it
        const now = [...document.querySelectorAll('[data-ch=gl]')].find((x) => x.dataset.gl === gl);
        if (now) {
          now.closest('tr').scrollIntoView({ block: 'center' });
          now.focus({ preventScroll: true });
        }
      } catch (e) {
        S.msgs = [['bad', why(e)]];
        draw();
      }
    },
    doc: (t) => tick(t.dataset.v, [t.dataset.key], t.checked),
    month: (t) =>
      tick(
        t.dataset.v,
        S.view.adj[t.dataset.v].filter((d) => d.ym === t.dataset.ym).map((d) => d.key),
        t.checked
      ),
    dep: (t) => {
      const off = new Set(S.view.adj.dep.filter((d) => Math.abs(d.off) > 0.004).map((d) => d.k));
      if (t.checked) off.add(t.dataset.k);
      else off.delete(t.dataset.k);
      choose({ depx: { mode: off.size ? 'pick' : 'none', pick: [...off] } });
    },
    own: (t) => {
      const k = t.dataset.k,
        v = parseFloat(t.value);
      choose({ own: { ...S.codes.own, [k]: v > 0 ? v : 0 }, ownSet: { ...S.codes.ownSet, [k]: v > 0 ? 'yes' : 'no' } });
    },
    vat: (t) => choose({ vat: t.value }),
    vatFrom: (t) => choose({ vatFrom: t.value }),
    roll: (t) => {
      S.codes = { ...S.codes, roll: t.checked };
      S.made = null;
      draw();
      keep();
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (b && !b.disabled) act[b.dataset.do](b.dataset);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'pick' || t.id === 'coded') {
      const list = [...t.files];
      t.value = '';
      add(list);
    } else if (t.dataset.ch) change[t.dataset.ch](t);
  });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'find') return;
    S.find = e.target.value;
    $('gls').innerHTML = splitRows();
    $('shown').innerHTML = splitTotal();
  });
  document.addEventListener(
    'toggle',
    (e) => {
      const k = e.target.dataset && e.target.dataset.adj;
      if (!k || S.open.has('adj:' + k) === e.target.open) return;
      if (e.target.open) S.open.add('adj:' + k);
      else S.open.delete('adj:' + k);
      if (e.target.open && k !== 'dep' && k !== 'own') draw();
    },
    true
  );
  // files can be dropped anywhere on the page, on every step
  addEventListener('dragover', (e) => {
    e.preventDefault();
    document.body.classList.add('over');
  });
  addEventListener('dragleave', (e) => !e.relatedTarget && document.body.classList.remove('over'));
  addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('over');
    add([...e.dataTransfer.files]);
  });
  addEventListener('beforeunload', (e) => {
    if (making || (keepFails && S.view)) e.preventDefault();
  });

  // ---------------------------------------------------------------- start: where you left it, or empty
  (async () => {
    document.body.classList.remove('over');
    document.querySelectorAll('#prog, #guide').forEach((x) => x.remove());
    document.body.insertAdjacentHTML('beforeend', `<div id="prog"></div><dialog id="guide">${GUIDE}</dialog>`);
    draw();
    globalThis.CR = { state: S, idle: () => !busy && !running && !making && !wait.size }; // for the tests
    try {
      const x = await idb('readonly', (s) => s.get('state'));
      if (!x || !x.files.length) return;
      const files = [];
      for (const id of x.files) {
        const f = await idb('readonly', (s) => s.get('f:' + id));
        if (f) files.push(f);
      }
      if (S.files.length || files.length !== x.files.length) return;
      Object.assign(S, { files, codes: x.codes || {}, cut: x.cut || '', first: x.first });
      draw();
      if (x.built && (await rebuild('Opening your register'))) S.step = x.step;
      draw();
    } catch (e) {
      console.warn(e); // nothing kept: start empty
    }
  })();
})();
