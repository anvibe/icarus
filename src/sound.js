// The soundtrack, played by the scroll (t = timeline, 0..7).
// Two stretches of one song are looped side by side: a restrained one and a full one.
// The wings break with a crack and a rush of feathers; in Silence only a little wind is left.
// Both effects are made here from noise, so there are no extra files.
const URL = 'audio/icarus.mp3';
const CALM = [0, 40], FULL = [45, 75];   // seconds in the file; its fade-out is never reached
const FADE = 3;                          // overlap at each repeat, so there is no seam or lull
const BREAK = 3.6;                       // where on the timeline the wings crack

// one value per stop: hero, six chapters, end
const FULLNESS = [0, 0, 0, 1, 1, 0.35, 0, 0];             // which stretch: 0 calm, 1 full
const VOLUME = [0.72, 0.68, 0.85, 1, 1, 0.8, 0, 0];       // music
const BRIGHT = [18000, 14000, 18000, 18000, 18000, 1600, 700, 700];   // low-pass, Hz

function at(list, t) {
  const i = Math.min(list.length - 2, Math.max(0, Math.floor(t)));
  const f = Math.min(1, Math.max(0, t - i));
  return list[i] + (list[i + 1] - list[i]) * f * f * (3 - 2 * f);
}
const smooth = (x, a, b) => { const f = Math.min(1, Math.max(0, (x - a) / (b - a))); return f * f * (3 - 2 * f); };

// the control: a small pair of wings, five feathers a side. Playing: open, solid gold, beating with
// what you hear. Muted: folded, hanging still, drawn as wireframe.
const BANDS = [[1, 3], [3, 5], [5, 9], [9, 17], [17, 33]];
const BOOST = [1, 1.05, 1.2, 1.45, 1.8];
function createWing(holder) {
  const feather = 'M0 0C-3.4-6-3.6-15 0-24C3.6-15 3.4-6 0 0Z';
  const mesh = 'M0 0V-24M0 0L-2.6-9L0-14L2.6-9L0 0M-2.6-9H2.6M-2.2-18L0-14L2.2-18H-2.2';
  holder.innerHTML = `<svg viewBox="-31 -17 62 28">${'<path/>'.repeat(10)}</svg>`;
  const paths = [...holder.querySelectorAll('path')];
  // fold: 0 open .. 1 closed
  return (levels, playing, fold) => paths.forEach((p, n) => {
    const side = n < 5 ? -1 : 1, k = n % 5;
    const d = playing ? feather : feather + mesh;
    if (p.getAttribute('d') !== d) p.setAttribute('d', d);
    const length = (1 - k * 0.055) * (playing ? 0.66 + levels[k] * 0.5 : 0.98);
    const mix = (open, closed) => (open + (closed - open) * fold).toFixed(2);
    p.setAttribute('transform', `translate(${side * mix(2.5, 3 + k * 0.9)} ${mix(4, -14)}) rotate(${side * mix(40 + k * 17, 178 - k * 6)}) scale(1 ${length.toFixed(3)})`);
  });
}

export function createSound(button) {
  // the song is fetched only after the sculpture, so it does not slow the opening
  let file;
  function fetchSong() {
    if (!file) {
      file = fetch(URL).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))));
      file.catch(() => {});
    }
    return file;
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = createWing(button.querySelector('i'));
  const levels = [0.5, 0.5, 0.5, 0.5, 0.5];
  let ctx, master, duck, music, tone, calm, full, wind, effects, analyser, spectrum, noise, buffer;
  let on = false, now = 0, before = null, applied = '', fold = 1;

  function show() {
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
    if (still) fold = on ? 0 : 1;
    draw(levels, on, fold);
  }

  // loops one stretch of the song, each pass fading over the next
  function loop([from, to], output) {
    const length = to - from;
    const curve = (up) => Float32Array.from({ length: 32 }, (_, i) => Math.sin(((up ? i : 31 - i) / 31) * Math.PI / 2));
    let next = ctx.currentTime + 0.05;
    return () => {
      while (next < ctx.currentTime + 10) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.setValueCurveAtTime(curve(true), next, FADE);
        gain.gain.setValueCurveAtTime(curve(false), next + length - FADE, FADE);
        source.connect(gain).connect(output);
        source.start(next, from, length);
        next += length - FADE;
      }
    };
  }

  const node = (type, settings = {}, to) => {
    const n = ctx[`create${type}`]();
    for (const [k, v] of Object.entries(settings)) n[k] instanceof AudioParam ? (n[k].value = v) : (n[k] = v);
    if (to) n.connect(to);
    return n;
  };

  async function begin() {
    if (ctx) return;
    ctx = new AudioContext();          // must happen inside a click
    // master -> limiter -> speakers, so nothing can clip
    const limiter = node('DynamicsCompressor', { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.25 }, ctx.destination);
    analyser = node('Analyser', { fftSize: 256, smoothingTimeConstant: 0.78 }, limiter);
    spectrum = new Uint8Array(analyser.frequencyBinCount);
    master = node('Gain', { gain: 0 }, analyser);
    effects = node('Gain', { gain: 1.7 }, master);
    duck = node('Gain', { gain: 1 }, master);   // dips the music under the crack
    tone = node('BiquadFilter', { type: 'lowpass', frequency: 18000 }, duck);
    music = node('Gain', { gain: 0 }, tone);
    calm = node('Gain', { gain: 1 }, music);
    full = node('Gain', { gain: 0 }, music);

    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // wind: looping noise through a narrow filter that slowly wanders
    wind = node('Gain', { gain: 0 }, master);
    const band = node('BiquadFilter', { type: 'bandpass', frequency: 420, Q: 1.4 }, wind);
    const air = node('BufferSource', { buffer: noise, loop: true }, band);
    const sway = node('Gain', { gain: 160 }, band.frequency);
    const slow = node('Oscillator', { frequency: 0.09 }, sway);
    air.start();
    slow.start();

    buffer = await ctx.decodeAudioData((await fetchSong()).slice(0));
    const passes = [loop(CALM, calm), loop(FULL, full)];
    const schedule = () => passes.forEach((pass) => pass());
    schedule();
    setInterval(schedule, 2000);
    applied = '';
    follow(now);
  }

  // a burst of filtered noise with its own envelope
  function burst(start, length, filter, peak, attack = 0.002) {
    const gain = node('Gain', { gain: 0 }, effects);
    const shape = node('BiquadFilter', filter, gain);
    const source = node('BufferSource', { buffer: noise }, shape);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.start(start, Math.random() * (3 - length), length);
    return { shape, gain };
  }

  function breakWings() {
    const start = ctx.currentTime + 0.02;
    duck.gain.setTargetAtTime(0.3, ctx.currentTime, 0.02);
    duck.gain.setTargetAtTime(1, start + 0.7, 0.6);
    // the crack: a few dry snaps over a low thud
    [0, 0.07, 0.11, 0.24].forEach((delay, i) => burst(start + delay, 0.09, { type: 'highpass', frequency: 1800 + i * 500 }, 0.55 - i * 0.08));
    burst(start, 0.7, { type: 'lowpass', frequency: 130, Q: 6 }, 1.8);
    // the rush: air sweeping upward, fluttering like many wings
    const { shape, gain } = burst(start + 0.08, 2.2, { type: 'bandpass', frequency: 500, Q: 0.8 }, 0.32, 0.45);
    shape.frequency.exponentialRampToValueAtTime(2600, start + 1.4);
    const depth = node('Gain', { gain: 0.12 }, gain.gain);
    const flutter = node('Oscillator', { type: 'triangle', frequency: 17 }, depth);
    depth.gain.exponentialRampToValueAtTime(0.001, start + 2);
    flutter.start(start);
    flutter.stop(start + 2.3);
  }

  // sets music, brightness and wind for a point on the timeline
  function follow(t) {
    if (!music) return;
    const hush = smooth(t, 5.4, 5.95);   // the same moment the picture goes black
    const mix = at(FULLNESS, t), volume = at(VOLUME, t) * (1 - hush), bright = at(BRIGHT, t);
    const key = `${mix.toFixed(2)} ${volume.toFixed(2)} ${Math.round(bright / 100)} ${hush.toFixed(2)}`;
    if (key === applied) return;
    applied = key;
    const set = (param, value, seconds = 0.35) => param.setTargetAtTime(value, ctx.currentTime, seconds);
    set(calm.gain, Math.cos(mix * Math.PI / 2));
    set(full.gain, Math.sin(mix * Math.PI / 2));
    set(music.gain, volume);
    set(tone.frequency, bright);
    set(wind.gain, hush * 0.11, 0.8);
  }

  function ramp(seconds) {
    if (master) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, seconds / 3);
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
    warm: fetchSong,
    update(t) {
      now = t;
      const crossed = before !== null && before < BREAK && t >= BREAK;
      before = t;
      // open or close the wings a little each frame
      const goal = on ? 0 : 1;
      if (fold !== goal) {
        fold += (goal - fold) * 0.09;
        if (Math.abs(goal - fold) < 0.005) fold = goal;
        if (!on) draw(levels, false, fold);
      }
      if (!ctx || !on) return;
      follow(t);
      if (crossed) breakWings();
      if (still) return;
      analyser.getByteFrequencyData(spectrum);
      BANDS.forEach(([from, to], k) => {
        let sum = 0;
        for (let i = from; i < to; i++) sum += spectrum[i];
        levels[k] = Math.min(1, (sum / (to - from) / 255) ** 1.6 * BOOST[k] * 1.3);
      });
      draw(levels, true, fold);
    },
  };
}
