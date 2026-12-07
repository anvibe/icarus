// Heavy scrolling: the wheel pushes against weight and the page keeps gliding after it.
// Only wheels and trackpads are intercepted. Keyboard, scrollbar, chapter marks and
// touch stay native, and nothing changes for visitors who prefer reduced motion.
const WEIGHT = 0.55;   // how much of each wheel step counts (lower = heavier)
const GLIDE = 2.8;     // how fast the page catches up (lower = longer glide)
const LEAD = 0.7;      // furthest it can run ahead, in screens, so a flick cannot skip chapters
const FRACTURE = 0.6;  // extra resistance while the wings break (1 = none)

export function createFriction(calm, timeline) {
  if (calm) return;
  let target = 0, position = 0, written = 0, frame = 0, last = 0;

  function stop() { cancelAnimationFrame(frame); frame = 0; }

  function glide(now) {
    // something else moved the page (keys, scrollbar, a chapter mark): let it
    if (Math.abs(scrollY - written) > 2) return stop();
    const dt = Math.min(Math.max(0, now - last) / 1000, 0.05);
    last = now;
    position += (target - position) * (1 - Math.exp(-dt * GLIDE));
    const done = Math.abs(target - position) < 0.5;
    scrollTo(0, done ? target : position);
    written = scrollY;
    frame = done ? 0 : requestAnimationFrame(glide);
  }

  // a click or key press may start its own scroll (chapter marks, Fly again): hand over at once
  for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, stop, true);

  addEventListener('wheel', (e) => {
    // a story handles its own wheel; ctrl + wheel is pinch zoom
    if (e.defaultPrevented || e.ctrlKey || !document.body.classList.contains('ready') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (!frame || Math.abs(scrollY - written) > 2) { stop(); target = position = written = scrollY; }
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
    const t = timeline();
    const weight = WEIGHT * (t > 3.4 && t < 4.4 ? FRACTURE : 1);
    const lead = innerHeight * LEAD;
    const max = document.documentElement.scrollHeight - innerHeight;
    target = Math.min(position + lead, Math.max(position - lead, target + e.deltaY * unit * weight));
    target = Math.min(max, Math.max(0, target));
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(glide); }
  }, { passive: false });
}
