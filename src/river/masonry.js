import * as THREE from 'three';

// Weathering in world space, so merged buildings keep one continuous surface across their parts.
const masonryGLSL = /* glsl */ `
varying vec3 vMason;
varying vec3 vMasonN;
float masonHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float masonNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(masonHash(i), masonHash(i + vec3(1, 0, 0)), f.x), mix(masonHash(i + vec3(0, 1, 0)), masonHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(masonHash(i + vec3(0, 0, 1)), masonHash(i + vec3(1, 0, 1)), f.x), mix(masonHash(i + vec3(0, 1, 1)), masonHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float masonFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * masonNoise(p); p = p * 2.03 + 7.7; a *= 0.5; }
  return s;
}
`;

/** Lime-plastered stone: mottled tone, fine grit and dark rain streaks down the walls. */
export function masonryMaterial(color, { roughness = 0.88, streaks = 1 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uStreaks = { value: streaks };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMason;\nvarying vec3 vMasonN;\nvarying float vMasonY;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMason = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vMasonY = transformed.y;
        vMasonN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${masonryGLSL}\nvarying float vMasonY;\nuniform float uStreaks;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float tone = masonFbm(vMason * 0.35);
        float grit = masonNoise(vMason * 9.0);
        float streak = masonFbm(vec3(vMason.x * 2.2, vMason.y * 0.09, vMason.z * 2.2));
        float vertical = 1.0 - abs(vMasonN.y);
        diffuseColor.rgb *= 0.8 + tone * 0.32 + grit * 0.1;
        diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.78, streak) * 0.38 * vertical * uStreaks;
        // Ground damp and soot creep up the base.
        diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 2.5, vMasonY - masonNoise(vMason * 0.6) * 1.5));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.9 + grit * 0.2), 0.0, 1.0);',
      );
  };
  material.customProgramCacheKey = () => 'masonry';
  return material;
}
