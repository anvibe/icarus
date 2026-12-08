import * as THREE from 'three';

// deterministic random so every visit sheds the same way
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function glow(inner, outer, mid = 0.25) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, inner);
  grd.addColorStop(mid, outer);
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

// A soft sun that sits behind the sculpture and above it. As the wings break it moves to stand
// right behind the head, so there is one light and the profile reads against it.
export function createSun() {
  const mat = new THREE.SpriteMaterial({
    map: glow('rgba(255,214,140,1)', 'rgba(170,80,20,.35)'), transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  const dir = new THREE.Vector3(), up = new THREE.Vector3(), behind = new THREE.Vector3();
  const { smoothstep } = THREE.MathUtils;
  return {
    object: sprite,
    // call once the head bone is posed for this frame
    update(amount, camera, t, head) {
      camera.getWorldDirection(dir);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      sprite.position.copy(camera.position).addScaledVector(dir, 5).addScaledVector(up, 0.85);
      const crown = head ? smoothstep(t, 3.2, 3.8) * (1 - smoothstep(t, 4.35, 4.85)) : 0;
      if (crown > 0) {
        // on the line of sight through the head, just above it, as far away as the sun always is
        head.getWorldPosition(behind).addScaledVector(up, 0.07).sub(camera.position).setLength(5).add(camera.position);
        sprite.position.lerp(behind, crown);
      }
      sprite.scale.setScalar((1.5 + amount * 1.9) * (1 + 0.1 * crown));
      mat.opacity = amount * (0.55 + 0.4 * crown);   // fuller there, as the head hides its core
      sprite.visible = amount > 0.01;
    },
  };
}

// While the wings break, fire catches the light across the face and softens the line of the nose.
export function createNoseGlow() {
  const map = glow('rgba(255,232,185,1)', 'rgba(255,165,65,.65)', 0.35);
  map.colorSpace = THREE.NoColorSpace;   // left unconverted on purpose: a paler, warmer haze
  const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(0.085);
  sprite.visible = false;
  const axis = new THREE.Vector3();
  const { smoothstep } = THREE.MathUtils;
  return {
    object: sprite,
    // call once the head bone is posed for this frame
    update(t, time, head, camera) {
      const amount = smoothstep(t, 3.6, 3.95) * (1 - smoothstep(t, 4.2, 4.5));
      sprite.visible = !!head && amount > 0.01;
      if (!sprite.visible) return;
      // from the head, a little right and up on screen, and toward the camera
      head.getWorldPosition(sprite.position)
        .addScaledVector(axis.set(1, 0, 0).applyQuaternion(camera.quaternion), 0.022)
        .addScaledVector(axis.set(0, 1, 0).applyQuaternion(camera.quaternion), 0.06)
        .addScaledVector(camera.getWorldDirection(axis), -0.1);
      mat.opacity = amount * (1 + 0.08 * Math.sin(time * 9) * Math.sin(time * 5.3));
    },
  };
}
