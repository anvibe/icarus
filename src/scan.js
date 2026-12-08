import * as THREE from 'three';

// Scroll positions (1 = Dream, 2 = Ascent, 3 = Sun) of the three changes of look.
const MASK = [0.72, 0.94];   // first it takes the face only, just as the camera comes close
const SPREAD = [1.1, 1.8];   // then it grows out of the face until it covers the body
const SWEEPS = [
  [2.12, 2.4],    // wireframe -> burnished gold, rising from the feet
  [2.74, 2.98],   // gold -> solid, as the sun ignites
];

// scan.x: reach of the wireframe from the face. scan.y, scan.z: height of the two rising lines.
export const scanUniforms = { scan: { value: new THREE.Vector3(0, -1, -1) } };
const LOW = -0.58, HIGH = 0.58, REACH = 0.95;   // REACH: face to the farthest point
const FACE = 0.085;                             // reach that covers just the face

export function updateScan(t) {
  const step = ([a, b]) => THREE.MathUtils.smoothstep(t, a, b);
  const [gold, stone] = SWEEPS.map((range) => THREE.MathUtils.lerp(LOW, HIGH, step(range)));
  scanUniforms.scan.value.set(step(MASK) * FACE + step(SPREAD) * (REACH - FACE), gold, stone);
  return t > MASK[0] && t < SWEEPS[1][1];
}

// Which look a point has (0 solid, 1 wireframe, 2 gold) and how close it is to a scan line.
const GLSL = `
  uniform vec3 scan; varying float vScanY; varying vec3 vScanP;
  float fromFace(){ return distance(vScanP, vec3(0.001, 0.31, -0.0)); }
  float scanLook(){ return vScanY < scan.z ? 0.0 : vScanY < scan.y ? 2.0 : fromFace() < scan.x ? 1.0 : 0.0; }
  float ring(float d){ return 1.0 - smoothstep(0.0, 0.006, abs(d)); }
  float scanLine(){
    float glow = 0.0;
    if (scan.x > 0.005 && scan.x < ${(REACH - 0.005).toFixed(3)}) glow = ring(fromFace() - scan.x);
    for (int i = 1; i < 3; i++) {
      float h = scan[i];
      if (h > ${(LOW + 0.005).toFixed(3)} && h < ${(HIGH - 0.005).toFixed(3)}) glow = max(glow, ring(vScanY - h));
    }
    return glow;
  }`;

function inject(shader, discardWhen) {
  Object.assign(shader.uniforms, scanUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vScanY; varying vec3 vScanP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScanY = position.y; vScanP = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GLSL}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (${discardWhen}) discard;`);
}

// Polished gold painted from the surface direction, so it looks the same under any scene light.
const GOLD = `
  vec3 burnishedGold(vec3 n, vec3 v) {
    vec3 r = reflect(-v, n);
    float sky = smoothstep(-0.55, 1.0, r.y);
    float side = pow(max(dot(r, normalize(vec3(-0.75, 0.25, 0.6))), 0.0), 3.0);
    float glint = pow(max(dot(r, normalize(vec3(0.35, 0.75, 0.55))), 0.0), 26.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 col = mix(vec3(0.012, 0.005, 0.001), vec3(0.34, 0.16, 0.032), sky * sky);
    col += vec3(0.5, 0.27, 0.07) * side;
    col += vec3(1.7, 1.15, 0.5) * glint;
    col += vec3(0.75, 0.3, 0.05) * rim;
    return col;
  }`;

// Adds the gold look and the glowing scan line to the stone material.
export function scanSolid(material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    inject(shader, 'scanLook() == 1.0');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${GOLD}\nvoid main() {`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (scanLook() == 2.0) gl_FragColor.rgb = burnishedGold(normal, normalize(vViewPosition));
      gl_FragColor.rgb += vec3(6.0, 2.4, 0.45) * scanLine();`);
  };
}

// The wireframe: a black body that hides the far side, with gold edges on top.
export function createWireframe(mesh) {
  const black = new THREE.MeshBasicMaterial({ color: 0x050302, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const lines = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 0.72, 0.32), wireframe: true, transparent: true, opacity: 0.3 });
  for (const m of [black, lines]) m.onBeforeCompile = (shader) => inject(shader, 'scanLook() != 1.0');
  // same program source would otherwise be shared with other basic materials
  black.customProgramCacheKey = lines.customProgramCacheKey = () => 'scan-wire';

  mesh.material = black;
  mesh.frustumCulled = false;
  const edges = new THREE.SkinnedMesh(mesh.geometry, lines);
  edges.bind(mesh.skeleton, mesh.bindMatrix);
  edges.position.copy(mesh.position);
  edges.quaternion.copy(mesh.quaternion);
  edges.scale.copy(mesh.scale);
  edges.frustumCulled = false;
  mesh.parent.add(edges);
  return { set visible(v) { mesh.visible = edges.visible = v; } };
}
