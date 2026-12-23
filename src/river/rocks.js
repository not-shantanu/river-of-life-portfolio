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

/** Scanned basalt projected from three sides, with lichen, moss on top and a wet foot at the water. */
export function rockMaterial(tex, { color = '#ffffff', moss = 0.55 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.92, metalness: 0 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRock: { value: tex.rock }, tRockN: { value: tex.rockN }, uMossAmount: { value: moss } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying vec3 vRN;\nvarying float vBase;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 rockWorld = modelMatrix * instanceMatrix;
        #else
          mat4 rockWorld = modelMatrix;
        #endif
        vRW = (rockWorld * vec4(position, 1.0)).xyz;
        vRN = mat3(rockWorld) * normal;
        vBase = position.y;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tRock, tRockN;\nuniform float uMossAmount;\nvarying vec3 vRW;\nvarying vec3 vRN;\nvarying float vBase;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 rN = normalize(vRN + vec3(0.0, 1e-4, 0.0));
        vec3 w3 = pow(abs(rN), vec3(3.0)); w3 /= w3.x + w3.y + w3.z;
        vec3 q = vRW * 0.33;
        vec3 scan = texture2D(tRock, q.zy).rgb * w3.x + texture2D(tRock, q.xz).rgb * w3.y + texture2D(tRock, q.xy).rgb * w3.z;
        vec3 sx = texture2D(tRockN, q.zy).rgb, sy = texture2D(tRockN, q.xz).rgb, sz = texture2D(tRockN, q.xy).rgb;
        float relief = sx.b * w3.x + sy.b * w3.y + sz.b * w3.z;
        diffuseColor.rgb *= scan / 0.26 * mix(0.6, 1.15, relief);
        float crust = smoothstep(0.55, 0.75, relief) * smoothstep(0.1, 0.7, rN.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.24), crust * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.1, 0.03) * (0.6 + relief), smoothstep(0.45, 0.9, rN.y - relief * 0.3) * uMossAmount * smoothstep(0.25, 0.5, vRW.y));
        diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(-0.45, 0.1, vBase));
        float damp = 1.0 - smoothstep(0.02, 0.3, vRW.y);
        diffuseColor.rgb *= 1.0 - damp * 0.55;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 bump = vec3(0.0, sx.g * 2.0 - 1.0, sx.r * 2.0 - 1.0) * w3.x + vec3(sy.r * 2.0 - 1.0, 0.0, sy.g * 2.0 - 1.0) * w3.y + vec3(sz.r * 2.0 - 1.0, sz.g * 2.0 - 1.0, 0.0) * w3.z;
        normal = normalize(normal + (viewMatrix * vec4(bump * 1.1, 0.0)).xyz);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.35, damp);');
  };
  material.customProgramCacheKey = () => 'rock';
  return material;
}
