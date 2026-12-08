import * as THREE from 'three';

let seed = 23;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// How far out on a wing each vertex is (0 = body, 1 = feather tips), from the skin weights.
export function markWings(mesh) {
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const isWing = mesh.skeleton.bones.map((b) => b.name.startsWith('wing'));
  const out = new Float32Array(position.count);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (isWing[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
    if (w < 0.6) continue;
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    out[i] = THREE.MathUtils.clamp((Math.hypot(p.x, (p.y - 0.14) * 0.7) - 0.06) / 0.4, 0, 1);
  }
  mesh.geometry.setAttribute('wingness', new THREE.BufferAttribute(out, 1));
  return out;
}

// The melt value at which the burning edge reaches a vertex (matches the shader below).
export const meltPoint = (wingness) => (1 - wingness + 0.17) / 1.05;

const COMMON = `
  uniform float melt; uniform float waxTime;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
  float noise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }
  // distance (in melt units) still to go before this point is gone
  float meltFront(vec3 p, float w){
    float n = noise(p * 34.0) * 0.6 + noise(p * vec3(85.0, 24.0, 85.0)) * 0.4;
    return (1.0 - w) + n * 0.34 - melt * 1.05;
  }`;

export const waxUniforms = { melt: { value: 0 }, waxTime: { value: 0 }, waxDown: { value: new THREE.Vector3(0, -1, 0) } };

// Ivory stone that softens, runs, glows and burns away from the wing tips inward.
export function marble(m) {
  m.metalness = 0; m.metalnessMap = null;
  m.roughness = 0.72;
  m.color.setRGB(0.82, 0.77, 0.68);
  m.envMapIntensity = 0.025;
  m.side = THREE.DoubleSide;
  melting(m, waxUniforms);
}

// The melt itself, for any material whose geometry has a 'wingness' attribute.
export function melting(m, uniforms) {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float wingness; uniform vec3 waxDown;
        varying float vWing; varying vec3 vRest;
        ${COMMON}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vWing = wingness; vRest = position;
        if (melt > 0.0 && wingness > 0.0) {
          float soft = 1.0 - smoothstep(0.0, 0.34, meltFront(position, wingness));
          float tongue = pow(noise(position * vec3(62.0, 9.0, 62.0)), 4.0);
          transformed += waxDown * soft * soft * (0.006 + 0.085 * tongue);
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWing; varying vec3 vRest;
        ${COMMON}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float front = 1.0, wax = 0.0;
        if (melt > 0.0 && vWing > 0.0) {
          front = meltFront(vRest, vWing);
          if (front < 0.0) discard;
          wax = 1.0 - smoothstep(0.02, 0.3, front);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.13, 0.018), wax * 0.92);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, wax);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (wax > 0.0) {
          float run = noise(vRest * vec3(70.0, 16.0, 70.0) + vec3(0.0, waxTime * 0.9, 0.0));
          float rim = 1.0 - smoothstep(0.0, 0.022, front);
          totalEmissiveRadiance += vec3(6.0, 1.7, 0.16) * rim
                                 + vec3(0.75, 0.17, 0.008) * wax * wax * wax * (0.15 + 1.3 * run * run * run);
        }`);
  };
}

// Drops of molten wax that swell on the burning edge, stretch, and fall.
export function createDrips(mesh, wingness, count = 170, size = 1) {
  const candidates = [];
  for (let i = 0; i < wingness.length; i++) if (wingness[i] > 0.2) candidates.push(i);
  const drops = Array.from({ length: count }, () => {
    const vertex = candidates[Math.floor(rand() * candidates.length)];
    return { vertex, at: meltPoint(wingness[vertex]), radius: (0.0022 + rand() * rand() * 0.0055) * size, speed: 0.22 + rand() * 0.35, phase: rand() };
  });
  // teardrop hanging below its origin
  const profile = [[0, 0], [0.18, -0.35], [0.42, -0.9], [0.85, -1.5], [1, -2.05], [0.8, -2.6], [0.4, -2.92], [0, -3]];
  const geometry = new THREE.LatheGeometry(profile.reverse().map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const material = new THREE.MeshStandardMaterial({
    color: 0x9a4a0c, roughness: 0.12, emissive: 0xff7a14, emissiveIntensity: 0.85,
  });
  const object = new THREE.InstancedMesh(geometry, material, count);
  object.frustumCulled = false;
  const dummy = new THREE.Object3D(), p = new THREE.Vector3();

  return {
    object,
    update(melt, t, time) {
      let any = false;
      drops.forEach((d, i) => {
        const near = melt - d.at;                       // < 0: edge not there yet
        const live = melt > 0.01 ? THREE.MathUtils.smoothstep(near, -0.24, -0.1) * (1 - THREE.MathUtils.smoothstep(near, -0.01, 0.05)) : 0;
        if (live > 0) {
          any = true;
          mesh.getVertexPosition(d.vertex, p).applyMatrix4(mesh.matrixWorld);
          const cycle = (time * d.speed + t * 1.7 + d.phase) % 1;
          const hang = Math.min(1, cycle / 0.6), fall = Math.max(0, (cycle - 0.6) / 0.4);
          const r = d.radius * live * (0.4 + 0.6 * hang) * (1 - fall * 0.6);
          dummy.position.set(p.x, p.y - 0.006 - fall * fall * 0.42, p.z);
          dummy.scale.set(r, r * (0.8 + hang * hang * 2.4 * (1 - fall) + fall * 1.2), r);
        } else dummy.scale.setScalar(0);
        dummy.updateMatrix();
        object.setMatrixAt(i, dummy.matrix);
      });
      object.instanceMatrix.needsUpdate = true;
      object.visible = any;
    },
  };
}
