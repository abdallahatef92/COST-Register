// =====================================================================================  progress bar
// One bar for everything that takes a while: adding files, creating the register, making and reading Excel files.
// Much of that work holds the page, so the moving stripe is a transform animation (it keeps moving), and every step is
// painted before its work starts: always `await progress(...)`.
function progress(title, step, part) {
  let el = document.getElementById('pgbar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'pgbar';
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<div class="pgbox"><div class="pgh"><b></b><span></span></div><div class="pgtrack"><div class="pgfill"><i></i></div></div><p></p><small>Keep this page open</small></div>';
    document.body.appendChild(el);
  }
  const pct = Math.round(Math.max(0.02, Math.min(1, part || 0)) * 100);
  el.querySelector('b').textContent = title;
  el.querySelector('span').textContent = pct + '%';
  el.querySelector('p').textContent = step || '';
  el.querySelector('.pgfill').style.width = pct + '%';
  // painted, then go on (a hidden tab gets no frame: the timer takes over)
  return new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done, 0));
    setTimeout(done, 200);
  });
}
function progressEnd() {
  const el = document.getElementById('pgbar');
  if (el) el.remove();
}
const mbOf = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
