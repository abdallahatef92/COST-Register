// =====================================================================================  the heavy work, off the page
// Reading the SAP files and making the Excel files take gigabytes on a big project, and a page gives that memory back late
// or never. So each such job runs in a worker of its own: the libraries of this page, started from a Blob (works from
// file://), closed when the job is done – everything it used is free at once, and the page stays alive meanwhile.
let ENGINE_URL = '';
// give: files read for this job only – their bytes are handed over, not copied
// onFile: files handed over one by one while the job runs
function engineRun(job, args, onStep, give, onFile) {
  const step = onStep || (() => {});
  let w = null;
  try {
    if (!ENGINE_URL)
      ENGINE_URL = URL.createObjectURL(
        new Blob(
          [...document.querySelectorAll('script[data-w]')].map((s) => s.textContent + '\n;\n'),
          { type: 'text/javascript' }
        )
      );
    w = new Worker(ENGINE_URL);
  } catch (e) {
    return Promise.resolve().then(() => Engine.jobs[job](args, step, onFile)); // no workers in this browser: on the page, as before
  }
  return new Promise((done, no) => {
    w.onmessage = ({ data: m }) => {
      if (m.step) return step(...m.step);
      if (m.file) return onFile(m.file);
      if (m.err !== undefined) no(new Error(m.err));
      else done(m.ok);
    };
    w.onerror = (e) => {
      e.preventDefault();
      no(new Error(e.message || 'out of memory'));
    };
    w.onmessageerror = () => no(new Error('out of memory'));
    const bytes = Object.values(give || {})
      .flat()
      .map((f) => f.data.buffer);
    w.postMessage({ job, args }, [...new Set(bytes)]);
  }).finally(() => w.terminate());
}
