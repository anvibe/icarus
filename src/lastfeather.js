// Silence: the one feather left floating in the dark.
// On the closing screen, faint ones drift down far behind it. Touching a feather melts it, as the
// wings melt at Fracture, and it falls for good. Once the main one and six others are gone the rest
// fade away and Ovid's line appears (body.told). Scrolling back from the ending restores them all.
// It has its own small scene, drawn over the black once everything else has faded.
import * as THREE from 'three';
import { featherGeometry, barbNormals, SHAPES } from './feathers.js';
import { melting, createDrips } from './wax.js';

const LENGTH = 0.4;        // modelled at the size of a wing, so the melt's grain and drips match
const MELT = 0.56;         // how far a feather burns before it drops
const BURN = 1.9, FALL = 1.5;   // seconds
const OTHERS = 6;          // besides the main one, to finish
const HINT_AFTER = 3;      // seconds on the ending with nothing touched

export function createLastFeather(calm) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  camera.position.z = 3;
  const key = new THREE.DirectionalLight(0xffe9c8, 2.2);
  key.position.set(-1, 1.2, 1.5);
  const rim = new THREE.DirectionalLight(0xff9438, 2.5);
  rim.position.set(1.5, 0.3, -0.8);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.12));
  const look = { color: 0xcdbb9c, roughness: 0.55, normalMap: barbNormals(), normalScale: new THREE.Vector2(1.6, 1.6) };

  // a feather whose points know how soon they burn: the tip first, the rim a little before the shaft
  function burnable(shape, across, along) {
    const geometry = featherGeometry(shape, across, along);
    const uv = geometry.attributes.uv;
    const wingness = Float32Array.from({ length: uv.count }, (_, i) => uv.getY(i) * 0.85 + Math.abs(uv.getX(i) * 2 - 1) * 0.15);
    geometry.setAttribute('wingness', new THREE.BufferAttribute(wingness, 1));
    geometry.scale(LENGTH, LENGTH, LENGTH);
    return { geometry, wingness };
  }

  // this scene has no bloom pass, so a soft light stands in for the glow along the burning edge
  const spot = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ink = spot.getContext('2d'), fade = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,140,40,1)');
  fade.addColorStop(0.35, 'rgba(255,100,20,.35)');
  fade.addColorStop(1, 'rgba(255,80,0,0)');
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 128, 128);
  const light = new THREE.CanvasTexture(spot);
  light.colorSpace = THREE.SRGBColorSpace;

  function create({ geometry, wingness }, side, drops, dropSize) {
    const wax = { melt: { value: 0 }, waxTime: { value: 0 }, waxDown: { value: new THREE.Vector3(0, -1, 0) } };
    const material = new THREE.MeshStandardMaterial({ ...look, side, transparent: true });
    melting(material, wax);
    const mesh = new THREE.Mesh(geometry, material);
    const drips = createDrips(mesh, wingness, drops, dropSize);
    drips.object.material.transparent = true;
    drips.object.visible = false;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: light, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }));
    glow.visible = false;
    scene.add(mesh, drips.object, glow);
    return { mesh, drips, glow, wax, burn: null, since: 0 };   // burn: seconds since touched
  }

  const main = create(burnable(SHAPES[0], 40, 110), THREE.DoubleSide, 110, 2.2);

  // [across, up (both in half-screens), depth behind the main one, size, opacity]
  const shapes = SHAPES.map((shape) => burnable(shape, 20, 60));
  const others = [
    [-0.82, 0.72, -1.2, 0.30, 0.30], [-0.55, 0.25, -2.4, 0.26, 0.17], [-0.33, 0.86, -1.8, 0.22, 0.22],
    [-0.72, -0.30, -0.8, 0.24, 0.26], [-0.18, 0.48, -3.0, 0.30, 0.13], [0.24, 0.82, -2.2, 0.24, 0.20],
    [0.46, 0.20, -1.0, 0.28, 0.30], [0.78, 0.62, -2.6, 0.34, 0.16], [0.88, -0.12, -1.6, 0.24, 0.24],
    [0.62, -0.58, -2.8, 0.28, 0.14], [-0.44, -0.74, -2.0, 0.26, 0.16], [0.12, -0.20, -3.2, 0.26, 0.11],
    [-0.93, 0.10, -2.9, 0.30, 0.13], [0.34, -0.90, -1.4, 0.20, 0.20],
  ].map(([x, y, z, size, opacity], i) => (
    { ...create(shapes[i % shapes.length], THREE.FrontSide, 36, 1.8), x, y, z, size, opacity }
  ));
  const all = [main, ...others];

  // A mouse touches by moving over a feather, a finger by tapping it (so scrolling burns nothing).
  let touch = null;
  const reach = (e) => { if (!e.target.closest?.('button, a, dialog')) touch = { x: e.clientX, y: e.clientY }; };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') reach(e); });
  addEventListener('click', reach);

  let last = performance.now(), idle = 0, rest = 0, dirty = false;
  const at = new THREE.Vector3(), turned = new THREE.Quaternion();
  const body = document.body.classList;
  const { clamp, smoothstep, lerp, euclideanModulo } = THREE.MathUtils;

  function reset() {
    if (!dirty) return;
    dirty = false;
    idle = rest = 0;
    body.remove('invite', 'told');
    for (const f of all) {
      f.burn = null;
      f.wax.melt.value = 0;
      f.drips.object.visible = f.glow.visible = false;
    }
  }

  // ignite the feather nearest to the touch, if the touch is close enough to one
  function ignite(box, half, time) {
    let best = null, nearest = 1;
    for (const f of all) {
      if (f.burn !== null) continue;
      at.copy(f.mesh.position).project(camera);
      const px = box.left + (at.x + 1) / 2 * box.width, py = box.top + (1 - at.y) / 2 * box.height;
      const long = f.mesh.scale.x * LENGTH / (2 * half * (3 - f.mesh.position.z) / 3) * box.height;
      const d = Math.hypot(touch.x - px, touch.y - py) / Math.max(long * 0.42, 32);
      if (d < nearest) { best = f; nearest = d; }
    }
    if (!best) return;
    best.burn = 0;
    best.since = time;   // a drifting one stops where it was caught
    dirty = true;
  }

  // melt, glow, drips, then the drop; `opacity` is what the feather had while untouched
  function burning(f, opacity, t, time, dt) {
    if (f.burn === null) { f.mesh.material.opacity = opacity; f.mesh.visible = opacity > 0; return; }
    f.burn += dt;
    // reduced motion: a plain fade, nothing burns or moves
    const heat = calm ? 0 : smoothstep(f.burn / BURN, 0, 1);
    const gone = clamp(calm ? f.burn / 0.8 : (f.burn - BURN) / FALL, 0, 1);
    const shown = (calm ? opacity : lerp(opacity, 0.95, clamp(f.burn * 3, 0, 1))) * (1 - gone);
    f.mesh.material.opacity = shown;
    f.mesh.visible = gone < 1;
    if (calm) return;
    f.mesh.position.y -= gone * gone * 1.1;
    f.mesh.rotation.z += gone * 1.4;
    f.wax.melt.value = MELT * heat;
    f.wax.waxTime.value = time;
    f.wax.waxDown.value.set(0, -1, 0).applyQuaternion(turned.copy(f.mesh.quaternion).invert());
    f.mesh.updateMatrixWorld();
    if (gone < 1) f.drips.update(f.wax.melt.value, t, time);
    else f.drips.object.visible = false;
    f.drips.object.material.opacity = 1 - gone;
    f.glow.position.set(0, 0.07 * LENGTH, 0).applyMatrix4(f.mesh.matrixWorld);   // on the burning edge
    f.glow.scale.setScalar(f.mesh.scale.x * LENGTH * 1.1);
    f.glow.material.opacity = 0.4 * heat * (1 - gone) * (0.9 + 0.1 * Math.sin(time * 9));
    f.glow.visible = gone < 1;
  }
  const finished = (f) => f.burn !== null && f.burn >= (calm ? 0.8 : BURN + FALL);

  return {
    reset,
    render(renderer, aspect, t, time, amount) {
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      const half = Math.tan(THREE.MathUtils.degToRad(15)) * 3;   // half the visible height
      const narrow = aspect < 1;
      // beside the text during Silence, then centred above the closing title
      const end = smoothstep(t, 6.1, 6.9);
      const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (end === 0) reset();

      // positions first, so a touch is measured against what is on screen
      const x = narrow ? 0 : -half * aspect * 0.42 * (1 - end);
      const y = half * (narrow ? 0.35 : 0.05) + half * 0.22 * end;
      const { mesh } = main;
      mesh.position.set(x + Math.sin(time * 0.45) * 0.09, y + Math.sin(time * 0.9) * 0.03 - (t - 6) * 0.05, 0);
      mesh.rotation.set(0.25 + Math.sin(time * 0.6) * 0.25, Math.sin(time * 0.3) * 0.8, -1.05 + Math.sin(time * 0.45 + 1.4) * 0.35 + (t - 6) * 0.4);
      mesh.scale.setScalar(half * (narrow ? 0.4 : 0.55) / LENGTH);

      others.forEach((f, i) => {
        const depth = half * (3 - f.z) / 3;   // half the visible height at this depth
        const clock = f.burn === null ? time : f.since;
        // fall slowly, leaving at the bottom and coming back in at the top
        const fall = euclideanModulo(f.y - clock * (0.025 + (i % 4) * 0.008) + 1.3, 2.6) - 1.3;
        const sway = Math.sin(clock * 0.4 + i * 2.1);
        f.mesh.position.set(f.x * depth * aspect + sway * 0.1, fall * depth, f.z);
        f.mesh.rotation.set(0.3 + sway * 0.4, Math.sin(clock * 0.25 + i) * 0.9, i * 2.4 + Math.sin(clock * 0.35 + i * 1.3) * 0.5);
        f.mesh.scale.setScalar(f.size * (narrow ? 0.9 : 1.4) / LENGTH);
      });

      if (touch && end > 0.9) ignite(renderer.domElement.getBoundingClientRect(), half, time);
      touch = null;

      // while the main one burns it turns to face the viewer and comes a little closer
      if (main.burn !== null && !calm) {
        const held = smoothstep(main.burn / BURN, 0, 0.6);
        mesh.rotation.set(lerp(mesh.rotation.x, 0.2, held), lerp(mesh.rotation.y, 0.15, held), lerp(mesh.rotation.z, -0.7, held));
        mesh.scale.multiplyScalar(1 + 0.35 * held);
      }

      const told = finished(main) && others.filter(finished).length >= OTHERS;
      if (told) rest = Math.min(1, rest + dt / 1.5);   // the untouched ones fade away
      burning(main, 1, t, time, dt);
      for (const f of others) burning(f, f.opacity * end * (1 - rest), t, time, dt);

      idle = end > 0.95 && !dirty ? idle + dt : 0;
      body.toggle('invite', idle > HINT_AFTER);
      body.toggle('told', told);

      const exposure = renderer.toneMappingExposure, autoClear = renderer.autoClear;
      renderer.toneMappingExposure = amount;   // fades in as the rest fades out
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.toneMappingExposure = exposure;
      renderer.autoClear = autoClear;
    },
  };
}
