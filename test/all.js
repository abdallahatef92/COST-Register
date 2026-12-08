#!/usr/bin/env node
'use strict';
// npm test: builds the Tool once, then checks SBAY (owner 5.41: SBAY only). --both adds SUTH, run at the same time.
//   node test/all.js [--both] [--quick] [--only 7e,8]   (the other options go on to test/run.js)
const { spawn, execFileSync } = require('child_process'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  BOTH = process.argv.includes('--both'),
  pass = process.argv.slice(2).filter((a) => a !== '--both'),
  t0 = Date.now();
// the code stays formatted (one statement per line – a comment can never hide code after it): npm run format fixes it
try {
  execFileSync(
    'npx',
    ['prettier', '--check', '--log-level', 'warn', 'app/js/*.js', 'app/engine-entry.js', 'src/*.js', 'tools/*.js', 'test/*.js'],
    { cwd: ROOT, stdio: 'inherit' }
  );
} catch (e) {
  console.error('Code not formatted – run: npm run format');
  process.exit(1);
}
execFileSync('node', ['tools/build-app.js'], { cwd: ROOT, stdio: 'inherit' });
// the full set: SUTH's slow data-file sections (10b, 10c, 10d) run as a second part beside the rest, so SUTH no longer waits on them
const SPLIT = !pass.includes('--quick') && !pass.includes('--only'),
  SLOW = '10b,10c,10d',
  jobs = !BOTH
    ? [['SBAY', ['--set', 'sbay']]]
    : SPLIT
      ? [
          ['SUTH', ['--set', 'suth', '--skip', SLOW]],
          ['SUTH data file', ['--set', 'suth', '--part', 'b', '--only', SLOW]],
          ['SBAY', ['--set', 'sbay']],
        ]
      : [
          ['SUTH', ['--set', 'suth']],
          ['SBAY', ['--set', 'sbay']],
        ];
const run = ([name, a]) =>
  new Promise((ok) => {
    let out = '';
    const c = spawn('node', [path.join(__dirname, 'run.js'), ...a, '--built', ...pass], { cwd: ROOT });
    c.stdout.on('data', (d) => {
      out += d;
    });
    c.stderr.on('data', (d) => {
      out += d;
    });
    c.on('close', (code) => ok({ name, code, out }));
  });
Promise.all(jobs.map(run)).then((rs) => {
  rs.forEach((r) =>
    process.stdout.write('\n' + '='.repeat(70) + '\n' + (r.name === 'SUTH data file' ? '(SUTH, second part)\n' : '') + r.out)
  );
  const cnt = (r) => (r.out.match(/(\d+) passed · (\d+) failed/) || []).slice(1).map(Number),
    per = {};
  for (const r of rs) {
    const set = r.name.split(' ')[0],
      c = cnt(r);
    per[set] = per[set] || { p: 0, f: 0, done: true };
    if (c.length) {
      per[set].p += c[0];
      per[set].f += c[1];
    } else per[set].done = false;
  }
  const sum = Object.entries(per)
    .map(([k, v]) => `${k}: ${v.done ? `${v.p} passed · ${v.f} failed` : 'did not finish'}`)
    .join('   ');
  console.log('\n' + sum + `   · ${((Date.now() - t0) / 1000).toFixed(0)} s in all${pass.length ? ' · ' + pass.join(' ') : ''}`);
  process.exit(rs.some((r) => r.code) ? 1 : 0);
});
