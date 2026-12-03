import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, rng } from '../lib/jsnoise.js';

// Two crossed 2D projections stand in for 3D noise on the rock surface.
const surfaceNoise = (v, f, seed, octaves) => (fbm2(v.x * f + v.z * 0.37 * f, v.y * f + seed, octaves) + fbm2(v.z * f + seed * 3.1, v.y * f - v.x * 0.5 * f, octaves)) * 0.5;

/**
 * Weathered basalt boulder around a unit radius. Vertices are welded before shaping so faces never
 * tear apart; random cutting planes give it chunky facets, noise breaks the faces up. The same seed
 * at a lower detail gives a matching low-poly stand-in for the shadow pass.
 */
export function rockGeometry(seed, detail = 3) {
  const random = rng(seed * 7919 + 13);
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);

  const planes = [];
  const cuts = 10 + Math.floor(random() * 5);
  for (let i = 0; i < cuts; i++) {
    const n = new THREE.Vector3(random() * 2 - 1, (random() * 2 - 1) * 0.7, random() * 2 - 1).normalize();
    planes.push([n, 0.55 + random() * 0.35]);
  }
  // Flat underside so it sits in the ground rather than balancing on a point.
  planes.push([new THREE.Vector3(0, -1, 0), 0.38 + random() * 0.15]);
  const stretch = new THREE.Vector3(0.95 + random() * 0.4, 0.62 + random() * 0.3, 0.85 + random() * 0.35);

  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const colors = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k);
    const dir = v.clone();
    for (const [n, d] of planes) {
      const e = v.dot(n) - d;
      if (e > 0) v.addScaledVector(n, -e);
    }
    const broad = surfaceNoise(dir, 1.7, seed, 3);
    const fine = surfaceNoise(dir, 6.5, seed + 4, 2);
    v.multiplyScalar(1 + broad * 0.12 + fine * 0.035);
    v.multiply(stretch);
    p.setXYZ(k, v.x, v.y, v.z);

    // Darker crevices and underside, lighter weathered tops, a little mottling.
    const shade = 0.72 + 0.28 * THREE.MathUtils.smoothstep(v.y, -0.3, 0.45) + broad * 0.18 + fine * 0.12;
    colors.set([shade, shade * 0.98, shade * 0.95], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Hard edges where the cuts meet, smooth shading across the weathered faces.
  const out = toCreasedNormals(g, 0.5);
  out.computeBoundingSphere();
  return out;
}

// Surface detail in object space so it sticks to each boulder however it is scaled or turned.
const rockDetailGLSL = /* glsl */ `
varying float vUp;
varying float vY;
varying vec3 vRock;
varying float vBase;
uniform vec3 uMoss;
uniform float uMossAmount;
float rockHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float rockNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rockHash(i), rockHash(i + vec3(1, 0, 0)), f.x), mix(rockHash(i + vec3(0, 1, 0)), rockHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rockHash(i + vec3(0, 0, 1)), rockHash(i + vec3(1, 0, 1)), f.x), mix(rockHash(i + vec3(0, 1, 1)), rockHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float rockFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * rockNoise(p); p = p * 2.07 + 13.1; a *= 0.5; }
  return s;
}
// Bump from a procedural height using screen-space derivatives, as three's bump map does.
vec3 rockBump(vec3 surfPos, vec3 n, float h) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}
`;

/** Rock surface: pitted grain, crevices, lichen, and moss settling on upward faces above the waterline. */
export function rockMaterial({ color = '#ffffff', moss = 0.55 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.9, metalness: 0.02 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uMoss = { value: new THREE.Color('#6f8a3c') };
    s.uniforms.uMossAmount = { value: moss };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying float vY;\nvarying vec3 vRock;\nvarying float vBase;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 rockWorld = modelMatrix * instanceMatrix;
          vRock = position * 2.2 + instanceMatrix[3].xyz * 0.37;
        #else
          mat4 rockWorld = modelMatrix;
          vRock = position * 2.2;
        #endif
        vUp = normalize(mat3(rockWorld) * normal).y;
        vY = (rockWorld * vec4(position, 1.0)).y;
        vBase = position.y;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${rockDetailGLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grain = rockFbm(vRock * 3.0);
        float blotch = rockFbm(vRock * 0.7 + 5.0);
        float strata = 0.5 + 0.5 * sin(vRock.y * 7.0 + blotch * 6.0);
        diffuseColor.rgb *= (0.5 + grain * 0.85) * (0.82 + strata * 0.25);
        // Pale crusty lichen on the exposed upper faces, darker weathering streaks below.
        float lichen = smoothstep(0.58, 0.66, blotch) * smoothstep(0.1, 0.6, vUp);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.48), lichen * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * 0.8, smoothstep(0.55, 0.85, vUp) * uMossAmount * step(0.25, vY) * smoothstep(0.35, 0.6, blotch));
        // Damp, earthy darkening where the stone meets the ground.
        diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.45, 0.1, vBase));
        // Wet and dark at the waterline.
        diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(-0.1, 0.35, vY));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float pits = rockFbm(vRock * 9.0);
        normal = rockBump(-vViewPosition, normal, (grain * 0.6 + pits * 0.4) * 0.12);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.85 + grain * 0.3), 0.0, 1.0);');
  };
  material.customProgramCacheKey = () => 'rock';
  return material;
}
