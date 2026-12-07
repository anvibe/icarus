import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const D = THREE.MathUtils.DEG2RAD;

// Poses bones with rotations about the model's own axes, so the numbers are easy to reason about.
export function createRig(root) {
  root.updateMatrixWorld(true);
  const rootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const bones = {};
  root.traverse((o) => {
    if (!o.isBone) return;
    const parent = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInv);
    bones[o.name] = { o, rest: o.quaternion.clone(), parent, parentInv: parent.clone().invert() };
  });

  const q = new THREE.Quaternion(), r = new THREE.Quaternion();
  function pose(name, ...turns) {
    const b = bones[name];
    if (!b) return;
    q.identity();
    for (const [axis, deg] of turns) q.premultiply(r.setFromAxisAngle(axis, deg * D));
    b.o.quaternion.copy(b.parentInv).multiply(q).multiply(b.parent).multiply(b.rest);
  }

  return {
    update(s, time) {
      const life = 1 - s.limp * 0.6;
      const beat = (lag) => Math.sin(time * 1.15 - lag) * life;
      for (const [side, x] of [['L', 1], ['R', -1]]) {
        const loose = s.limp * (side === 'L' ? 1.15 : 0.85);   // the two wings fail unevenly
        pose(`wing_root${side}`, [Z, x * (s.flap * 0.5 + beat(0) * 3)], [Y, x * (s.sweep * 0.5 + beat(0.4) * 2)]);
        pose(`wing_mid${side}`, [Z, x * (s.flap * 0.35 + beat(0.7) * 3 - loose * 5)], [Y, x * s.sweep * 0.3]);
        pose(`wing_tip${side}`, [Z, x * (s.flap * 0.25 + beat(1.4) * 4 - loose * 7)], [Y, x * s.sweep * 0.2]);
        pose(`wing_primaries${side}`, [Z, x * (beat(1.9) * 2 - loose * 5)]);
        pose(`upper_arm${side}`, [Z, x * (s.arms * 0.65 + beat(0.5))]);
        pose(`forearm${side}`, [Z, x * s.arms * 0.35], [X, -loose * 8]);
        pose(`hand${side}`, [Z, x * (beat(1) * 2 - loose * 8)]);
      }
      pose('chest', [X, -s.head * 0.2 + beat(0.2) * 0.8]);
      pose('neck', [X, -s.head * 0.35]);
      pose('head', [X, -s.head * 0.5]);
      pose('thighL', [X, -s.limp * 14]);
      pose('shinL', [X, s.limp * 16 + beat(1)]);
      pose('thighR', [X, -s.limp * 6]);
      pose('shinR', [X, s.limp * 9]);
      // drapery: wind from below grows with the fall
      const wind = 1 + s.limp * 2;
      ['cloth_01', 'cloth_02', 'cloth_03'].forEach((n, i) => {
        pose(n, [Z, -s.limp * 9 + Math.sin(time * 2.1 * wind - i * 1.1) * (1.5 + i)], [Y, Math.sin(time * 1.6 * wind - i) * 2]);
      });
    },
  };
}
