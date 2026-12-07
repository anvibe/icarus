import * as THREE from 'three';

let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const { clamp, smoothstep, lerp } = THREE.MathUtils;

// A closed, slightly cupped blade: length 1 along +Y (quill at the bottom), raised shaft, split vane.
export function featherGeometry({ width, lean, curl, notches }, NU = 18, NV = 56) {
  const pos = [], uv = [], index = [];
  for (const face of [1, -1]) {
    const first = pos.length / 3;
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const body = Math.pow(smoothstep(v, 0.02, 0.32), 0.8) * Math.sqrt(clamp(1 - Math.pow(clamp((v - 0.7) / 0.3, 0, 1), 2), 0, 1));
      const shaft = lean * v * v * 0.14;
      for (let i = 0; i <= NU; i++) {
        const u = (i / NU) * 2 - 1;
        // V-shaped splits running diagonally in from the edge
        let split = 0;
        for (const [side, at, depth] of notches) {
          if (Math.sign(u) !== side) continue;
          const d = (v - at - (Math.abs(u) - 0.5) * 0.12) / 0.028;
          split = Math.max(split, depth * Math.max(0, 1 - Math.abs(d)));
        }
        const half = width * (u < 0 ? 0.8 : 1.1) * Math.max(body * (1 - split), 0.012);
        const au = Math.abs(u);
        const edge = 1 - au * au;
        const quill = 0.011 * (1 - v * 0.85);
        const ridge = Math.exp(-Math.pow((u * half) / (quill + 0.002), 2)) * quill;
        const thick = (0.009 * edge + ridge * (face > 0 ? 1 : 0.4)) * (1 - smoothstep(v, 0.93, 1));
        const cup = au * au * half * 0.35 + Math.sin(v * Math.PI * 0.9) * curl;
        pos.push(shaft + u * half, v - 0.5, cup + face * thick);
        uv.push((u + 1) / 2, v);
      }
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = first + j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
      if (face > 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Normal map of the barbs: fine grooves sweeping from the shaft toward the tip.
export function barbNormals() {
  const W = 256, H = 512;
  const height = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = 1 - y / H;
    for (let x = 0; x < W; x++) {
      const u = (x / W) * 2 - 1, au = Math.abs(u);
      const run = v - au * 0.2 - au * au * 0.05;
      const barb = Math.pow(Math.abs(Math.sin(run * 150 + Math.sin(run * 37 + u) * 1.3)), 0.5);
      const clump = Math.sin(run * 47 + (u > 0 ? 2 : 0)) * 0.5;
      height[y * W + x] = (barb + clump) * smoothstep(au, 0.03, 0.14);
    }
  }
  const data = new Uint8Array(W * H * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = (i, j) => height[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)];
    n.set((h(x - 1, y) - h(x + 1, y)) * 0.9, (h(x, y + 1) - h(x, y - 1)) * 0.9, 1).normalize();
    // rows are stored bottom-up in a DataTexture
    data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], ((H - 1 - y) * W + x) * 4);
  }
  const tex = new THREE.DataTexture(data, W, H);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export const SHAPES = [
  { width: 0.15, lean: 0.5, curl: 0.05, notches: [[1, 0.55, 0.7], [-1, 0.38, 0.5]] },
  { width: 0.17, lean: -0.3, curl: 0.09, notches: [[1, 0.72, 0.5]] },
  { width: 0.12, lean: 0.8, curl: -0.04, notches: [[-1, 0.6, 0.65], [-1, 0.33, 0.4], [1, 0.45, 0.45]] },
  { width: 0.2, lean: 0.2, curl: 0.12, notches: [] },   // short covert
];

/**
 * Feathers that come loose from the wing. Each one leaves from a real point on the
 * sculpture at the moment the melt reaches it, so the story is driven by the scroll.
 * spawns: [{ position, direction, release, reach, burst }] — release is a timeline position.
 * burst feathers are the explosion at Fracture: many, so they use a much lighter mesh.
 */
export function createFeathers(spawns) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: 0x736450, roughness: 0.55, normalMap: barbNormals(), normalScale: new THREE.Vector2(1.6, 1.6),
    envMapIntensity: 0.06,
  });
  // wax still glowing on the quill just after a feather tears free
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float heat;\nvarying float vHeat;\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = heat;\nvAlong = position.y + 0.5;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeat;\nvarying float vAlong;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.8, 0.5, 0.04) * vHeat * pow(1.0 - smoothstep(0.0, 0.42, vAlong), 2.0);`);
  };

  const kinds = [false, true].flatMap((burst) => SHAPES.map((shape, k) => ({ burst, shape, k })));
  const sets = kinds.map(({ burst, shape, k }) => {
    const list = spawns.filter((s) => !!s.burst === burst).filter((_, i) => i % SHAPES.length === k);
    const geometry = burst ? featherGeometry(shape, 6, 22) : featherGeometry(shape);
    const heat = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1);
    geometry.setAttribute('heat', heat);
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    mesh.frustumCulled = false;
    group.add(mesh);
    const feathers = list.map((s) => {
      // starts lying along the wing, then tumbles
      const along = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.direction);
      return {
        ...s,
        along,
        axis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
        spin: 1.2 + rand() * 3.5,
        drift: burst
          // thrown outward from the back, in every direction
          ? s.direction.clone().multiplyScalar(0.15 + rand() * 0.55).add(new THREE.Vector3((rand() - 0.5) * 0.7, (rand() - 0.25) * 0.8, (rand() - 0.5) * 0.7))
          : new THREE.Vector3(Math.sign(s.position.x) * rand() * 0.35 + (rand() - 0.5) * 0.35, 0.2 + rand() * 0.85, (rand() - 0.4) * 0.7),
        rush: burst ? 2.4 : 0.8,   // how violently it leaves
        size: lerp(0.04, 0.12, s.reach) * (0.75 + rand() * 0.45) * (k === 3 ? 0.65 : 1) * (burst ? 0.75 : 1),
        phase: rand() * 6.28,
      };
    });
    return { mesh, heat, feathers };
  });

  const dummy = new THREE.Object3D(), turn = new THREE.Quaternion();
  return {
    object: group,
    update(t, time) {
      for (const { mesh, heat, feathers } of sets) {
        feathers.forEach((f, i) => {
          const age = Math.max(0, t - f.release);
          const free = Math.min(1, age * 3);
          const carried = 1 - Math.exp(-age * f.rush);
          dummy.position.copy(f.position).addScaledVector(f.drift, carried * 1.5);
          dummy.position.x += Math.sin(time * 0.7 + f.phase + age * 4) * 0.035 * free;
          dummy.position.y += Math.sin(time * 0.5 + f.phase * 2) * 0.018 * free;
          turn.setFromAxisAngle(f.axis, (age * f.spin + Math.sin(time * 0.6 + f.phase) * 0.35) * free);
          dummy.quaternion.copy(turn).multiply(f.along);
          dummy.scale.setScalar(age > 0 ? f.size * (0.7 + 0.3 * Math.min(1, age * 8)) : 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          heat.array[i] = Math.exp(-age * 3.5);
        });
        mesh.instanceMatrix.needsUpdate = true;
        heat.needsUpdate = true;
      }
    },
  };
}
