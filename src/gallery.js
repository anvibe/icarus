// "Read more" as a full-screen story that scrolls sideways.
// Wheel, swipe, arrow keys; Esc, the close button or scrolling past the end return to the page.
const PAST_END = 420;   // how much extra wheel travel closes the story

export function createGallery(dialog, calm) {
  const track = dialog.querySelector('.track');
  const panels = [...track.children];
  const bar = dialog.querySelector('.progress i');
  let target = 0, position = 0, extra = 0, frame = 0;

  // the page's grain sits under a modal dialog, so the story carries its own copy
  const grain = document.querySelector('.grain');
  if (grain) dialog.append(grain.cloneNode());

  // clips play only while on screen (a closed story counts as off screen);
  // with reduced motion they never start, and the still poster stays
  if (!calm) {
    const watch = new IntersectionObserver((entries) => {
      for (const { target: video, isIntersecting } of entries) {
        if (isIntersecting) video.play().catch(() => {});   // refused autoplay leaves the poster
        else video.pause();
      }
    }, { threshold: 0.25 });
    for (const video of track.querySelectorAll('video')) watch.observe(video);
  }

  const max = () => track.scrollWidth - track.clientWidth;
  const clamp = (x) => Math.min(max(), Math.max(0, x));

  function paint() {
    bar.style.transform = `scaleX(${max() ? track.scrollLeft / max() : 0})`;
    if (calm) return;
    // pictures drift slower than their frames
    for (const img of track.querySelectorAll('img, video')) {
      const box = img.parentElement.getBoundingClientRect();
      const off = (box.left + box.width / 2 - innerWidth / 2) / innerWidth;
      img.style.transform = `translateX(${(off * -2.5).toFixed(2)}%) scale(1.06)`;
    }
  }

  function glide() {
    position += (target - position) * (calm ? 1 : 0.11);
    if (Math.abs(target - position) < 0.5) position = target;
    track.scrollLeft = position;
    paint();
    frame = position === target ? 0 : requestAnimationFrame(glide);
  }
  function go(x) {
    target = clamp(x);
    if (!frame) { position = track.scrollLeft; frame = requestAnimationFrame(glide); }
  }
  function step(direction) {
    const centres = panels.map((p) => clamp(p.offsetLeft + p.offsetWidth / 2 - track.clientWidth / 2));
    const next = direction > 0 ? centres.find((c) => c > target + 2) : centres.reverse().find((c) => c < target - 2);
    go(next ?? target);
  }

  dialog.addEventListener('wheel', (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : 1;
    const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    const atEnd = track.scrollLeft >= max() - 2;
    extra = atEnd && delta > 0 ? extra + delta : 0;
    if (extra > PAST_END) return dialog.close();
    go((frame ? target : track.scrollLeft) + delta);
  }, { passive: false });
  track.addEventListener('scroll', () => { if (!frame) { target = track.scrollLeft; paint(); } }, { passive: true });
  dialog.addEventListener('keydown', (e) => {
    const direction = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!direction) return;
    e.preventDefault();
    step(direction);
  });
  for (const button of dialog.querySelectorAll('[data-close]')) button.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { cancelAnimationFrame(frame); frame = 0; });
  addEventListener('resize', () => dialog.open && paint());

  return {
    open() {
      dialog.showModal();
      track.scrollLeft = target = position = extra = 0;
      paint();
    },
    get isOpen() { return dialog.open; },
  };
}
