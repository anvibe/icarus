import * as THREE from 'three';

// deterministic random so every visit sheds the same way
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function glow(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.25, outer);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEmbers(count = 500) {
  const base = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) base.set([(rand() - 0.5) * 3, (rand() - 0.5) * 2.4, (rand() - 0.5) * 2.4], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
  const mat = new THREE.PointsMaterial({
    map: glow('rgba(255,225,170,1)', 'rgba(220,120,40,.5)'), size: 0.014, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  return {
    object: points,
    update(time, amount) {
      const p = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        const y = base[i * 3 + 1] + time * (0.02 + (i % 7) * 0.006);
        p.setXY(i, base[i * 3] + Math.sin(time * 0.3 + i) * 0.04, ((y + 1.2) % 2.4) - 1.2);
      }
      p.needsUpdate = true;
      mat.opacity = amount;
    },
  };
}

// A soft sun that always sits behind the sculpture and above it.
export function createSun() {
  const mat = new THREE.SpriteMaterial({
    map: glow('rgba(255,214,140,1)', 'rgba(170,80,20,.35)'), transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  const dir = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    object: sprite,
    update(amount, camera) {
      camera.getWorldDirection(dir);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      sprite.position.copy(camera.position).addScaledVector(dir, 5).addScaledVector(up, 0.85);
      sprite.scale.setScalar(1.6 + amount * 2.4);
      mat.opacity = amount * 0.9;
      sprite.visible = amount > 0.01;
    },
  };
}
