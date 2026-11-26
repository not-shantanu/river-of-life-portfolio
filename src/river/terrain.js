import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { paletteGLSL, terrainGeometries, outerGeometry } from './land.js';

// Shared by the terrain and grass so blades sit on ground of exactly the same colour.
export const groundColorGLSL = /* glsl */ `
vec3 groundColor(vec2 p, float y, float slope) {
  float n1 = snoise(vec3(p * 0.025, 0.0));
  float n2 = snoise(vec3(p * 0.13, 1.7));
  vec3 col = mix(pal(0.0, p.y), pal(1.0, p.y), smoothstep(-0.6, 0.8, n1 * 0.8 + n2 * 0.35));
  col = mix(col, pal(2.0, p.y), smoothstep(0.25, 0.85, n1 + n2 * 0.25) * 0.75);
  float sand = 1.0 - smoothstep(0.5 + n2 * 0.2, 1.0 + n2 * 0.35, y);
  col = mix(col, pal(3.0, p.y), sand);
  float rock = smoothstep(0.34, 0.52, slope + n2 * 0.06);
  float high = smoothstep(16.0, 34.0, y + n1 * 8.0) * 0.7;
  col = mix(col, pal(4.0, p.y), max(rock, high));
  return col;
}
`;

export function createTerrain(shared) {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (s) => {
    s.uniforms.uPalette = shared.uPalette;
    s.uniforms.uLen = shared.uLen;
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vNw;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;\nvNw = normalize(mat3(modelMatrix) * normal);',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vW;\nvarying vec3 vNw;\nuniform float uTime;\n${noise}\n${paletteGLSL}\n${groundColorGLSL}`,
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `float slope = 1.0 - clamp(vNw.y, 0.0, 1.0);
        vec3 col = groundColor(vW.xz, vW.y, slope);
        float brush = snoise(vec3(vW.x * 0.9, vW.z * 0.3, 3.1));
        float speck = snoise(vec3(vW.xz * 3.1, 5.0));
        col *= 0.9 + 0.1 * brush + 0.05 * speck;
        float wet = 1.0 - smoothstep(-0.2, 0.32, vW.y);
        col *= mix(1.0, 0.5, wet);
        float caustic = pow(1.0 - abs(snoise(vec3(vW.xz * 0.9, uTime * 0.5))), 6.0);
        col += pal(5.0, vW.z) * caustic * wet * 0.35;
        vec4 diffuseColor = vec4(col, opacity);`,
      );
  };

  const group = new THREE.Group();
  for (const g of terrainGeometries(12)) {
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const outer = new THREE.Mesh(outerGeometry(), material);
  outer.receiveShadow = false;
  group.add(outer);
  return group;
}
