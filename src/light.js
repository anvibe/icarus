// The light that makes the sculpture feel alive: a warm lamp that follows the pointer, a golden
// back light that travels round the wings with the scroll, and firelight while the sun burns them.
// With reduced motion everything stands still.
import * as THREE from 'three';

const KEY = 0.2;     // the main light, turned down so there are shadows to reveal
const LAMP = 0.42;    // strength of the pointer's lamp

export function createLight(scene, camera, calm) {
  const lamp = new THREE.PointLight(0xffa858, 0, 2.2, 2);
  scene.add(lamp);
  // where the lamp is aimed, -1..1 across and up the screen
  const aim = new THREE.Vector2(0.35, 0.25), want = aim.clone();
  let mouse = false;
  if (!calm) addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse = true;
    want.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  });
  const ray = new THREE.Vector3(), forward = new THREE.Vector3();
  const STEADY = new THREE.Vector3(0.6, 1.2, -1.6);   // where the back light rests while wax is molten
  const { smoothstep } = THREE.MathUtils;

  scene.environmentIntensity = 0.45;

  return {
    // call after the camera is placed and the scene's own lights are set
    update({ t, time, dt, target, key, rim, fill }) {
      // without a mouse the lamp wanders slowly by itself
      if (!mouse && !calm) want.set(Math.sin(time * 0.45) * 0.75, Math.sin(time * 0.31 + 1) * 0.45);
      aim.lerp(want, calm ? 1 : 1 - Math.exp(-dt * 4));

      // on the pointer's line of sight, a little in front of the sculpture
      camera.updateMatrixWorld();
      ray.set(aim.x * 1.15, aim.y * 1.15, 0.5).unproject(camera).sub(camera.position).normalize();
      camera.getWorldDirection(forward);
      const depth = forward.dot(ray.clone().copy(target).sub(camera.position)) - 0.34;
      lamp.position.copy(camera.position).addScaledVector(ray, Math.max(0.2, depth) / ray.dot(forward));

      // firelight, from the sun's ignition until the wings have broken
      const burning = calm ? 0 : smoothstep(t, 2.6, 3.1) * (1 - smoothstep(t, 4.4, 4.9));
      const flicker = 1 + burning * (0.13 * Math.sin(time * 11) * Math.sin(time * 7.3) + 0.07 * Math.sin(time * 23));
      // the molten wax is glossy: a strong or moving light would flare on it
      const molten = smoothstep(t, 3.2, 3.7) * (1 - smoothstep(t, 5, 5.6));
      lamp.intensity = LAMP * flicker * (1 - 0.75 * molten);

      key.intensity *= KEY * (1 + (flicker - 1) * 0.5);
      fill.intensity = 0.02;
      const round = calm ? 0.35 : t * 1.15 + Math.sin(time * 0.25) * 0.35;
      rim.position.set(Math.sin(round) * 1.7 - aim.x * 0.9, 0.9 + Math.cos(round * 0.7) * 0.5, -1.4).lerp(STEADY, molten);
      rim.intensity *= 0.9 * flicker * (1 - 0.25 * molten);
    },
  };
}
