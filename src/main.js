import '@fontsource/cinzel/400.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/500-italic.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createEmbers, createNoseGlow, createSun } from './effects.js';
import { createFeathers } from './feathers.js';
import { markWings, marble, meltPoint, createDrips, waxUniforms } from './wax.js';
import { createRig } from './rig.js';
import { sample } from './timeline.js';
import { scanSolid, createWireframe, updateScan } from './scan.js';
import { createLoader } from './loader.js';
import { createSound } from './sound.js';
import { createGrain } from './grain.js';
import { createGallery } from './gallery.js';
import { createLastFeather } from './lastfeather.js';
import { createFriction } from './friction.js';
import { createMenu } from './menu.js';
import { createLight } from './light.js';

const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let intro = 0, entered = false;   // opening camera move, 0..1
createGrain();
let story = null;   // the open "Read more" gallery, which pauses the scene behind it
for (const button of document.querySelectorAll('[data-story]')) {
  const gallery = createGallery(document.getElementById(button.dataset.story), calm);
  button.addEventListener('click', () => { story = gallery; gallery.open(); });
}
const sound = createSound($('#sound'));
const lastFeather = createLastFeather(calm);
const loader = createLoader(calm, (withSound) => {
  entered = true;
  if (withSound) sound.set(true);
});

const renderer = new THREE.WebGLRenderer({ canvas: $('#stage'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(35, 1, 0.02, 30);

const key = new THREE.DirectionalLight(0xfff1dc, 1);
const rim = new THREE.DirectionalLight(0xff9438, 1);
const fill = new THREE.DirectionalLight(0x8fa4c8, 0.07);
fill.position.set(-2, -0.5, 1);
scene.add(key, rim, fill);
const light = createLight(scene, camera, calm);

const figure = new THREE.Group();   // everything that falls together
scene.add(figure);
const sun = createSun(); scene.add(sun.object);
const noseGlow = createNoseGlow(); scene.add(noseGlow.object);
const embers = createEmbers(); scene.add(embers.object);

// glow around the molten edge
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.3, 2.4);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let rig, skin, wire, feathers, drips;

const draco = new DRACOLoader().setDecoderPath('draco/');
new GLTFLoader().setDRACOLoader(draco).load('models/icarus.glb', (gltf) => {
  skin = gltf.scene.getObjectByName('Icarus');
  skin.frustumCulled = false;
  marble(skin.material);
  scanSolid(skin.material);
  wire = createWireframe(gltf.scene.getObjectByName('IcarusWire'));
  gltf.scene.updateMatrixWorld(true);
  const wingness = markWings(skin);
  figure.add(gltf.scene);
  rig = createRig(gltf.scene);
  feathers = createFeathers(spawnPoints(wingness));
  drips = createDrips(skin, wingness, 360);
  scene.add(feathers.object, drips.object);
  loader.done();
  sound.warm();
}, (e) => {
  if (e.total) loader.progress(e.loaded / e.total);
}, (err) => {
  console.error(err);
  loader.fail('The sculpture could not be loaded. Please reload the page.');
});

function placeFigure(s, time) {
  figure.position.y = s.drop + Math.sin(time * 0.8) * 0.008;
  figure.rotation.set(s.tip, s.spin, s.roll);
}

// For each loose feather: where on the wing it leaves, and at which point of the scroll.
function spawnPoints(wingness, count = 260, burst = 520) {
  const pool = [];
  for (let i = 0; i < wingness.length; i++) if (wingness[i] > 0.2) pool.push(i);
  const meltTimes = [];
  for (let t = 0; t <= 7; t += 0.02) meltTimes.push([t, sample(t).melt]);
  const root = new THREE.Vector3(), position = new THREE.Vector3();
  const spawns = [];
  for (let n = 0; n < count + burst; n++) {
    const vertex = pool[(n * 7919 + 13) % pool.length];
    const reach = wingness[vertex];
    // a few leave early, loosened by the sun; the rest as the edge reaches them
    const early = n % 23 === 0;
    const hit = meltTimes.find(([, m]) => m >= meltPoint(reach) - 0.06);
    // the burst: everything else tears away together as Fracture arrives
    const shattered = n >= count;
    const release = shattered ? 3.55 + ((n * 0.618034) % 1) ** 1.6 * 0.75
      : early ? 2.7 + (n % 7) * 0.09 : (hit ? hit[0] : 6.9) + ((n % 11) - 5) * 0.03;
    const s = sample(release);
    placeFigure(s, 0);
    rig.update(s, 0);
    figure.updateMatrixWorld(true);
    skin.getVertexPosition(vertex, position).applyMatrix4(skin.matrixWorld);
    root.set(0, 0.14, -0.08).applyMatrix4(figure.matrixWorld);
    spawns.push({ position: position.clone(), direction: position.clone().sub(root).normalize(), release, reach, burst: shattered });
  }
  return spawns;
}

// ---- scroll ----
const chapters = [...document.querySelectorAll('.chapter')];
const stops = [$('.hero'), ...chapters, $('.end')];
let marks = [];
function measure() {
  const max = document.documentElement.scrollHeight - innerHeight;
  // scroll position (0..1) at which each stop is centred
  marks = stops.map((el, i) => {
    if (i === 0) return 0;
    if (i === stops.length - 1) return 1;
    return (el.offsetTop + (el.offsetHeight - innerHeight) / 2) / max;
  });
}
// scroll -> timeline position: 0 = hero, 1..6 = chapters, 7 = end
function timeline() {
  const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let i = 0;
  while (i < marks.length - 2 && p > marks[i + 1]) i++;
  return i + THREE.MathUtils.clamp((p - marks[i]) / (marks[i + 1] - marks[i]), 0, 1);
}

// chapter feathers: six, fanned like a wing, each filling with molten gold as its chapter plays.
// Click one to jump there; the name appears on hover or focus.
const FEATHER = '<svg viewBox="0 0 24 64" aria-hidden="true"><path d="M13 1C20 9 23 22 20 35L16 36L19 39C17 46 14 50 12.8 53L12.5 63L11.4 63L11.3 53C7 49 3 41 3.5 31L8 30L4 26C5 15 8 7 13 1Z"/><path class="shaft" d="M13 8Q11.6 32 12 56"/></svg>';
const goTo = (el) => scrollTo({ top: el.offsetTop + (el.offsetHeight - innerHeight) / 2, behavior: calm ? 'auto' : 'smooth' });
const names = chapters.map((el, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<span></span>${FEATHER}${FEATHER}`;
  const heading = el.querySelector('h2');
  const small = document.createElement('small');
  small.textContent = heading.querySelector('span').textContent;
  b.firstChild.append(small, heading.lastChild.textContent.trim());   // number above name
  b.style.setProperty('--i', i - 2.5);   // place in the fan
  b.onclick = () => goTo(el);
  $('#chapters').append(b);
  return b;
});
createMenu($('#menu-open'), $('#menu'), chapters, () => Math.round(timeline()) - 1, goTo, calm);
$('#again').onclick = (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); };

let width = 0, height = 0;
function resize() {
  width = innerWidth; height = $('#stage').clientHeight;
  renderer.setSize(width, height, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);
  camera.aspect = width / height;
  measure();
}
addEventListener('resize', resize);
new ResizeObserver(measure).observe($('main'));
resize();

createFriction(calm, timeline);

// ---- frame ----
const clock = new THREE.Timer();
clock.connect(document);
const target = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const down = new THREE.Quaternion();
let t = timeline();

renderer.setAnimationLoop((now) => {
  clock.update(now);
  if (story?.isOpen) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = calm ? 0 : clock.getElapsed();
  t = calm ? timeline() : THREE.MathUtils.damp(t, timeline(), 4, dt);
  const s = sample(t);
  if (entered) intro = calm ? 1 : Math.min(1, intro + dt / 3.2);
  const reveal = 1 - Math.pow(1 - intro, 3);   // ease out

  // camera: pull back on narrow screens, slide the sculpture away from the text
  const narrow = width < 760;
  // on the opening screen of a phone he stands closer, to fill the width
  const opening = narrow ? 0.76 + 0.24 * THREE.MathUtils.smoothstep(t, 0, 1) : 1;
  const back = Math.max(1, (narrow ? 0.95 : 1.1) / camera.aspect) * opening;
  target.fromArray(s.look);
  camera.position.fromArray(s.eye).sub(target).multiplyScalar(back * (1 - (1 - reveal) * 0.45));
  camera.position.applyAxisAngle(UP, (1 - reveal) * -0.9).add(target);
  // the fall: the camera swings, rolls and shakes harder the further he drops
  const tension = calm ? 0 : THREE.MathUtils.smoothstep(t, 4.15, 5.35) * (1 - THREE.MathUtils.smoothstep(t, 5.75, 6.2));
  camera.position.sub(target).applyAxisAngle(UP, tension * tension * 0.75).add(target);
  camera.position.x += Math.sin(time * 13) * 0.006 * tension * tension;
  camera.position.y += Math.sin(time * 17 + 1) * 0.006 * tension * tension;
  camera.lookAt(target);
  camera.rotateZ(tension * 0.34 + Math.sin(time * 1.7) * 0.025 * tension);
  camera.setViewOffset(width, height, narrow ? 0 : s.shift * width, narrow ? Math.abs(s.shift) * height * 0.8 : 0, width, height);

  key.position.fromArray(s.keyPos);
  key.intensity = s.key;
  rim.position.set(0.6, 1.2, -1.6);
  rim.intensity = s.rim;
  renderer.toneMappingExposure = s.exposure * (0.05 + 0.95 * reveal);

  light.update({ t, time, dt, target, key, rim, fill });

  placeFigure(s, time);
  waxUniforms.melt.value = s.melt;
  waxUniforms.waxTime.value = time;

  rig?.update(s, time);
  if (skin) {
    figure.updateMatrixWorld(true);
    waxUniforms.waxDown.value.set(0, -1, 0).applyQuaternion(skin.getWorldQuaternion(down).invert());
    drips.update(s.melt, t, time);
    feathers.update(t, time);
  }
  const head = skin && figure.getObjectByName('head');
  sun.update(s.sun, camera, t, head);
  noseGlow.update(t, time, head, camera);
  embers.update(time, s.embers);
  sound.update(t);
  const scanning = updateScan(t);
  if (wire) wire.visible = scanning;
  bloom.enabled = scanning || s.melt > 0.01;
  // the moment the wings break flares
  bloom.strength = 0.3 + 0.45 * Math.max(0, 1 - Math.abs(t - 3.85) / 0.5);

  // Silence: the whole scene sinks into black and one feather is left
  const dark = THREE.MathUtils.smoothstep(t, 5.45, 5.95);
  renderer.toneMappingExposure *= 1 - dark;
  if (dark < 1) composer.render();
  else renderer.clear();
  if (dark > 0) lastFeather.render(renderer, camera.aspect, t, time, dark);
  else lastFeather.reset();

  document.body.classList.toggle('started', t > 0.25);
  document.body.classList.toggle('ended', t > 6.3);
  // the quill on the left line: how far through the chapter the right rail is showing
  $('#flight').style.setProperty('--p', (t < 0.5 ? 0 : THREE.MathUtils.clamp(t - Math.round(t) + 0.5, 0, 1)).toFixed(3));
  chapters.forEach((el, i) => {
    const o = THREE.MathUtils.clamp((0.48 - Math.abs(t - (i + 1))) / 0.2, 0, 1);
    el.firstElementChild.style.setProperty('--o', o.toFixed(3));
    el.firstElementChild.style.visibility = o ? 'visible' : 'hidden';
    names[i].setAttribute('aria-current', Math.round(t) === i + 1);
    names[i].style.setProperty('--f', THREE.MathUtils.clamp(t - i - 0.5, 0, 1).toFixed(3));
  });
});
