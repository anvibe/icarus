// Silence: the one feather left floating in the dark.
// It has its own small scene, drawn over the black once everything else has faded.
import * as THREE from 'three';
import { featherGeometry, barbNormals, SHAPES } from './feathers.js';

export function createLastFeather() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  camera.position.z = 3;
  const key = new THREE.DirectionalLight(0xffe9c8, 2.2);
  key.position.set(-1, 1.2, 1.5);
  const rim = new THREE.DirectionalLight(0xff9438, 2.5);
  rim.position.set(1.5, 0.3, -0.8);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.12));
  const feather = new THREE.Mesh(featherGeometry(SHAPES[0]), new THREE.MeshStandardMaterial({
    color: 0xcdbb9c, roughness: 0.55, normalMap: barbNormals(), normalScale: new THREE.Vector2(1.6, 1.6), side: THREE.DoubleSide,
  }));
  scene.add(feather);

  return {
    render(renderer, aspect, t, time, amount) {
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      const half = Math.tan(THREE.MathUtils.degToRad(15)) * 3;   // half the visible height
      const narrow = aspect < 1;
      // beside the text during Silence, then centred above the closing title
      const end = THREE.MathUtils.smoothstep(t, 6.1, 6.9);
      const x = narrow ? 0 : -half * aspect * 0.42 * (1 - end);
      const y = half * (narrow ? 0.35 : 0.05) + half * 0.22 * end;
      feather.position.set(x + Math.sin(time * 0.45) * 0.09, y + Math.sin(time * 0.9) * 0.03 - (t - 6) * 0.05, 0);
      feather.rotation.set(0.25 + Math.sin(time * 0.6) * 0.25, Math.sin(time * 0.3) * 0.8, -1.05 + Math.sin(time * 0.45 + 1.4) * 0.35 + (t - 6) * 0.4);
      feather.scale.setScalar(half * (narrow ? 0.4 : 0.55));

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
