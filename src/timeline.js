// One entry per stop: hero, six chapters, end. Edit these to direct the film.
// eye/look: camera. shift: + moves the sculpture left, - moves it right.
// flap: wing angle (deg, + up). sweep: + folds wings back. arms: + raises.
const KEYS = [
  // hero
  { eye:[0,-.21,2.95], look:[0,-.31,0], shift:0, keyPos:[-1.4,1,1.2], key:.9, rim:2, exposure:.75, sun:.05, embers:.5,
    drop:0, tip:0, spin:0, roll:0, flap:0, sweep:0, arms:0, head:0, limp:0, melt:0 },
  // dream
  { eye:[.28,.2,.72], look:[0,.24,0], shift:-.17, keyPos:[1.6,.7,.5], key:1.7, rim:2.5, exposure:.85, sun:.05, embers:.35,
    drop:0, tip:0, spin:0, roll:0, flap:-9, sweep:6, arms:-7, head:6, limp:0, melt:0 },
  // ascent
  { eye:[.85,.34,-1.15], look:[.08,.16,-.05], shift:.17, keyPos:[1.2,1.4,-1], key:2.4, rim:2, exposure:.9, sun:.25, embers:.6,
    drop:.03, tip:0, spin:0, roll:0, flap:9, sweep:-4, arms:0, head:0, limp:0, melt:0 },
  // sun
  { eye:[-.35,-.45,1.55], look:[0,.08,0], shift:-.15, keyPos:[.3,2,.7], key:2.8, rim:5, exposure:.92, sun:1, embers:1,
    drop:.07, tip:-.12, spin:.2, roll:0, flap:13, sweep:-6, arms:7, head:-4, limp:0, melt:0 },
  // fracture
  { eye:[.8,.38,.82], look:[.2,.2,-.08], shift:.14, keyPos:[1,1.2,.8], key:2, rim:3.2, exposure:.86, sun:.8, embers:1,
    drop:0, tip:0, spin:-.25, roll:.08, flap:-4, sweep:8, arms:-4, head:4, limp:.3, melt:.5 },
  // fall
  { eye:[.35,1.15,1.35], look:[0,-.03,0], shift:-.15, keyPos:[-1,1.6,.4], key:2.2, rim:3.5, exposure:.9, sun:.3, embers:.8,
    drop:-.08, tip:-.75, spin:.55, roll:.35, flap:-24, sweep:10, arms:-22, head:14, limp:1, melt:.72 },
  // silence
  { eye:[0,.2,2.9], look:[0,-.1,0], shift:.14, keyPos:[-2,.6,-.4], key:1.1, rim:1.6, exposure:.62, sun:0, embers:.25,
    drop:-.32, tip:-1.15, spin:1, roll:.6, flap:-32, sweep:14, arms:-30, head:20, limp:1, melt:.92 },
  // end
  { eye:[0,.1,3.4], look:[0,-.1,0], shift:0, keyPos:[-2,.4,-.8], key:.2, rim:.5, exposure:.45, sun:0, embers:.15,
    drop:-1.15, tip:-1.35, spin:1.5, roll:.8, flap:-34, sweep:14, arms:-32, head:22, limp:1, melt:1 },
];

const ease = (x) => x * x * (3 - 2 * x);
const out = {};

// Stops whose camera move swings around the sculpture. A straight line between the
// views in front and Ascent (behind) would pass right through a wing.
const ORBIT = new Set([1, 2]);

// Interpolates angle, distance and height of the camera around its target.
function orbit(a, b, f, look) {
  const from = a.eye.map((v, j) => v - a.look[j]), to = b.eye.map((v, j) => v - b.look[j]);
  const mix = (x, y) => x + (y - x) * f;
  const turn = Math.atan2(to[0], to[2]) - Math.atan2(from[0], from[2]);
  const angle = Math.atan2(from[0], from[2]) + Math.atan2(Math.sin(turn), Math.cos(turn)) * f;   // short way round
  const radius = mix(Math.hypot(from[0], from[2]), Math.hypot(to[0], to[2]));
  return [look[0] + Math.sin(angle) * radius, look[1] + mix(from[1], to[1]), look[2] + Math.cos(angle) * radius];
}

export function sample(t) {
  const i = Math.min(KEYS.length - 2, Math.floor(t));
  const a = KEYS[i], b = KEYS[i + 1], f = ease(Math.min(1, Math.max(0, t - i)));
  for (const k in a) {
    out[k] = Array.isArray(a[k]) ? a[k].map((v, j) => v + (b[k][j] - v) * f) : a[k] + (b[k] - a[k]) * f;
  }
  if (ORBIT.has(i)) out.eye = orbit(a, b, f, out.look);
  return out;
}
