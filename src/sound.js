// Looping soundtrack. It darkens and quietens as Icarus falls (t = scroll timeline, 0..7).
const URL = '/audio/icarus.mp3';
const FADE = 4;   // seconds of overlap, so the loop has no seam

export function createSound(button) {
  const file = fetch(URL).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))));
  file.catch(() => {});
  let ctx, master, tone, buffer, nextStart = 0, on = false, level = 1;

  function show() {
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
  }

  // one pass of the song, fading in and out; the next one overlaps it
  function schedule() {
    while (nextStart < ctx.currentTime + 10) {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const end = nextStart + buffer.duration;
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, nextStart);
      gain.gain.linearRampToValueAtTime(1, nextStart + FADE);
      gain.gain.setValueAtTime(1, end - FADE);
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain).connect(tone);
      source.start(nextStart);
      nextStart = end - FADE;
    }
  }

  async function begin() {
    if (ctx) return;
    ctx = new AudioContext();          // must happen inside a click
    master = ctx.createGain();
    master.gain.value = 0;
    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 18000;
    tone.connect(master).connect(ctx.destination);
    buffer = await ctx.decodeAudioData((await file).slice(0));
    nextStart = ctx.currentTime + 0.05;
    schedule();
    setInterval(schedule, 2000);
  }

  function ramp(seconds) {
    if (master) master.gain.setTargetAtTime(on ? 0.8 * level : 0, ctx.currentTime, seconds / 3);
  }

  async function set(value) {
    on = value;
    show();
    try {
      if (on) { await begin(); await ctx.resume(); }
      ramp(on ? 3 : 0.6);
    } catch (err) {
      console.error('Soundtrack unavailable', err);
      button.hidden = true;
    }
  }

  button.addEventListener('click', () => set(!on));
  document.addEventListener('visibilitychange', () => {
    if (ctx) document.hidden ? ctx.suspend() : ctx.resume();
  });
  show();

  return {
    set,
    update(t) {
      if (!ctx || !on) return;
      const fall = Math.min(1, Math.max(0, (t - 4.2) / 2.2));
      const freq = 18000 * Math.pow(900 / 18000, fall);
      const next = 1 - fall * 0.4;
      tone.frequency.setTargetAtTime(freq, ctx.currentTime, 0.2);
      if (Math.abs(next - level) > 0.01) { level = next; ramp(0.8); }
    },
  };
}
