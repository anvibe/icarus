// The 2D wings fill from the bottom, like wax being poured, while the sculpture loads.
export function createLoader(calm, onStart) {
  const el = document.querySelector('#loader');
  const wave = el.querySelector('#wave');
  const label = el.querySelector('span');
  const status = el.querySelector('.status');
  const button = el.querySelector('#enter');
  const quiet = el.querySelector('#enter-quiet');
  const behind = document.querySelectorAll('main, #chapters');
  behind.forEach((node) => { node.inert = true; });
  scrollTo(0, 0);
  history.scrollRestoration = 'manual';

  function enter(withSound) {
    behind.forEach((node) => { node.inert = false; });
    el.inert = true;
    document.body.classList.add('ready');
    onStart(withSound);
  }
  button.addEventListener('click', () => enter(true), { once: true });
  quiet.addEventListener('click', () => enter(false), { once: true });

  // the button leans toward the pointer
  if (!calm && matchMedia('(pointer: fine)').matches) {
    el.addEventListener('pointermove', (e) => {
      const r = button.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = Math.hypot(dx, dy) < r.width * 0.8;
      button.style.setProperty('--mx', near ? `${dx * 0.18}px` : '0px');
      button.style.setProperty('--my', near ? `${dy * 0.3}px` : '0px');
    });
  }
  const MIN_TIME = 1.8;   // seconds: so the fill can be seen even when the file is cached
  let loaded = 0, ready = false, shown = 0, last = performance.now(), failed = false;

  function draw(now) {
    if (failed) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // the last tenth is kept for preparing the scene after the download
    const goal = ready ? 1 : loaded * 0.9;
    shown = Math.min(goal, shown + dt / MIN_TIME);

    const level = 212 - shown * 218;
    const swell = calm ? 0 : 3.5 * Math.sin(shown * Math.PI);
    let d = 'M-200 230';
    for (let x = -200; x <= 200; x += 10) d += `L${x} ${(level + Math.sin(x * 0.05 + now * 0.004) * swell).toFixed(1)}`;
    wave.setAttribute('d', `${d}L200 230Z`);

    const percent = Math.round(shown * 100);
    label.textContent = `${percent}%`;
    status.setAttribute('aria-valuenow', percent);

    if (shown < 1) requestAnimationFrame(draw);
    else setTimeout(() => {
      document.body.classList.add('loaded');
      button.disabled = quiet.disabled = false;
      button.focus({ preventScroll: true });
    }, 350);
  }
  requestAnimationFrame(draw);

  return {
    progress(value) { loaded = Math.min(1, value); },
    done() { ready = true; },
    fail(message) { failed = true; el.querySelector('p').textContent = message; label.textContent = ''; },
  };
}
