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
export function masonryMaterial(color, { roughness = 0.88, streaks = 1, course = 0, joint = 0.35 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uStreaks = { value: streaks };
    s.uniforms.uCourse = { value: new THREE.Vector2(course, joint) };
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
      .replace('#include <common>', `#include <common>\n${masonryGLSL}\nvarying float vMasonY;\nuniform float uStreaks;\nuniform vec2 uCourse;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float tone = masonFbm(vMason * 0.35);
        float grit = masonNoise(vMason * 9.0);
        float streak = masonFbm(vec3(vMason.x * 2.2, vMason.y * 0.09, vMason.z * 2.2));
        float vertical = 1.0 - abs(vMasonN.y);
        float relief = 0.0;
        diffuseColor.rgb *= 0.8 + tone * 0.32 + grit * 0.1;
        // Broad patches where the wall was repaired, or has seen more sun or more rain.
        float patches = masonFbm(vMason * 0.11 + 3.7);
        diffuseColor.rgb *= mix(vec3(0.84, 0.86, 0.9), vec3(1.1, 1.06, 1.0), smoothstep(0.32, 0.62, patches));
        diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.78, streak) * 0.38 * vertical * uStreaks;
        // Courses of cut stone with staggered joints; they fade out before they could shimmer.
        if (uCourse.x > 0.0) {
          float along = abs(vMasonN.x) > abs(vMasonN.z) ? vMason.z : vMason.x;
          vec2 q = vec2(along / (uCourse.x * 2.3), vMason.y / uCourse.x);
          vec2 fw = fwidth(q);
          float row = floor(q.y);
          q.x += 0.5 * mod(row, 2.0) + 0.17 * masonHash(vec3(row, 3.0, 1.0));
          vec2 f = abs(fract(q) - 0.5);
          // Round towers turn from one axis to the other: upright joints fade out across the change.
          float facing = smoothstep(0.04, 0.3, abs(abs(vMasonN.x) - abs(vMasonN.z)));
          float line = max(smoothstep(0.472 - fw.x, 0.492, f.x) * facing, smoothstep(0.44 - fw.y, 0.485, f.y));
          float keep = vertical * (1.0 - smoothstep(0.18, 0.5, max(fw.x, fw.y)));
          diffuseColor.rgb *= 1.0 + (masonHash(vec3(floor(q), 5.0)) - 0.5) * 0.26 * keep * facing;
          diffuseColor.rgb *= 1.0 - line * uCourse.y * keep;
          relief = (masonHash(vec3(floor(q), 5.0)) * 0.35 - line) * uCourse.x * 0.1 * keep * facing;
        }
        // Ground damp and soot creep up the base.
        diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 2.5, vMasonY - masonNoise(vMason * 0.6) * 1.5));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Raised blocks, sunk joints and a rough face, so low sun rakes across the wall.
        {
          float high = relief + (grit * 0.012 + masonNoise(vMason * 3.1) * 0.03) * (1.0 - smoothstep(25.0, 80.0, length(vViewPosition)));
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 slopeN = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
          // Seen edge-on there is nothing to measure the slope with, so the face stays plain there.
          float square = smoothstep(0.35, 0.7, dot(normal, normalize(vViewPosition)));
          vec3 raised = normalize(max(abs(det), 1e-7) * normal - slopeN);
          normal = normalize(mix(normal, raised, square * step(0.2, dot(raised, normal))));
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.9 + grit * 0.2), 0.0, 1.0);',
      );
  };
  material.customProgramCacheKey = () => 'masonry';
  return material;
}
