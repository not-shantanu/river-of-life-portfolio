import * as THREE from 'three';
import { paletteGLSL, terrainStrips, outerGeometry } from './land.js';

/** Broad colour of the land, shared by ground and grass so blades melt into the soil they stand on. */
export const groundColorGLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uShade;
vec4 nz(vec2 p) { return textureLod(uNoise, p, 0.0); }
vec4 landShade(vec2 p) { return textureLod(uShade, vec2((p.x - uHeightBounds.x) / uHeightBounds.z, (uHeightBounds.y - p.y) / uHeightBounds.w), 0.0); }
// rgb: turf colour, a: how much of the ground is turf rather than bare soil.
vec4 turf(vec2 p, float y) {
  float n1 = nz(p * 0.0041).r, n2 = nz(p * 0.019 + 0.37).g, n3 = nz(p * 0.083 + 0.11).r;
  vec3 c = mix(pal(0.0, p.y), pal(1.0, p.y), smoothstep(0.2, 0.85, n1 * 0.55 + n2 * 0.45));
  float dry = smoothstep(0.52, 0.95, n2 * 0.6 + (1.0 - n1) * 0.4 + clamp(y - 7.0, 0.0, 14.0) * 0.018);
  c = mix(c, pal(2.0, p.y), dry * 0.85);
  c *= 0.82 + 0.36 * n3;
  float bare = smoothstep(0.66, 0.86, n3 * 0.45 + n1 * 0.35 + dry * 0.3);
  float bank = smoothstep(-0.02 + n2 * 0.62, 0.3 + n2 * 0.8, y + (n3 - 0.5) * 0.35);
  return vec4(c, (1.0 - bare * 0.8) * bank);
}
`;

export function createTerrain(shared, tex) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, {
      tGround: { value: tex.ground },
      tGroundN: { value: tex.groundN },
      tRock: { value: tex.rock },
      tRockN: { value: tex.rockN },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;\nvNw = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vW;
        varying vec3 vNw;
        uniform vec4 uHeightBounds;
        uniform sampler2D tGround, tGroundN, tRock, tRockN;
        ${paletteGLSL}
        ${groundColorGLSL}
        vec3 gBump; float gRough; float gShade;
        vec2 slopeOf(vec4 t) { return (t.rg * 2.0 - 1.0); }`,
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec3 Nw = normalize(vNw);
        float dist = length(cameraPosition - vW);
        vec4 T = turf(vW.xz, vW.y);
        bool inside = vW.x > uHeightBounds.x && vW.x < uHeightBounds.x + uHeightBounds.z && vW.z < uHeightBounds.y && vW.z > uHeightBounds.y - uHeightBounds.w;
        vec4 S = inside ? landShade(vW.xz) : vec4(1.0, 0.0, 0.0, 0.0);

        // The scan at two scales, the second rotated, so the eye never finds the tile.
        vec2 uv = vW.xz * 0.21;
        vec2 uv2 = mat2(0.78, 0.62, -0.62, 0.78) * vW.xz * 0.047 + 0.3;
        vec3 a1 = texture2D(tGround, uv).rgb, a2 = texture2D(tGround, uv2).rgb;
        vec3 n1 = texture2D(tGroundN, uv).rgb, n2 = texture2D(tGroundN, uv2).rgb;
        float mixFar = smoothstep(14.0, 70.0, dist);
        vec3 detail = mix(a1, a2, 0.35 + 0.4 * mixFar);
        float lum = dot(detail, vec3(0.3, 0.6, 0.1)) / 0.27;
        float green = clamp((detail.g - detail.r) * 9.0 + 0.35, 0.0, 1.0);

        float cover = clamp(T.a * 1.25 - 0.12, 0.0, 1.0) * (1.0 - S.b);
        cover *= smoothstep(-0.25, 0.35, cover - 0.45 + (green - 0.4) * 0.5 + (n1.b - 0.5) * 0.5) ;
        vec3 soil = mix(pal(3.0, vW.z), pal(3.0, vW.z) * vec3(0.66, 0.6, 0.54), smoothstep(0.35, 1.3, vW.y));
        // Gravel and drift gather in bands along the bank.
        float grit = nz(vW.xz * 0.37).b * 0.7 + nz(vW.xz * 1.3).r * 0.3;
        soil *= 0.72 + 0.5 * grit;
        // Up close: crumbs of dry earth, scattered pebbles and a ragged tide line of darker silt.
        float nearby = 1.0 - smoothstep(10.0, 38.0, dist);
        float crumb = nz(vW.xz * 2.9 + 0.17).g * 0.6 + nz(vW.zx * 6.1).r * 0.4;
        soil *= mix(1.0, 0.62 + 0.72 * crumb, nearby);
        float pebble = smoothstep(0.71, 0.76, nz(vW.xz * 1.9 + 0.4).b) * smoothstep(0.35, 0.6, grit) * nearby;
        soil = mix(soil, pal(4.0, vW.z) * (0.8 + 0.7 * crumb), pebble * 0.75);
        soil *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.1, abs(vW.y - 0.42 - (grit - 0.5) * 0.35)));
        soil = mix(soil, vec3(0.105, 0.066, 0.038), S.g * 0.75);
        vec3 col = mix(soil, T.rgb * 0.86, cover) * mix(0.4, 1.35, clamp(lum * 0.72, 0.0, 1.0));

        // Rock wherever it is too steep for soil: projected from the sides, with strata showing.
        vec4 macro = nz(vW.xz * 0.013);
        float slope = 1.0 - Nw.y;
        float rocky = smoothstep(0.13, 0.27, slope + (macro.r - 0.5) * 0.09 + (n1.b - 0.5) * 0.06);
        gBump = vec3(slopeOf(vec4(n1, 0.0)).x, 0.0, -slopeOf(vec4(n1, 0.0)).y) * 1.5 * (1.0 - mixFar) + vec3(slopeOf(vec4(n2, 0.0)).x, 0.0, -slopeOf(vec4(n2, 0.0)).y) * 0.5;
        float wetness = 1.0 - smoothstep(0.02, 0.34 + (macro.g - 0.5) * 0.25, vW.y);
        vec3 wdx = dFdx(vW), wdy = dFdy(vW);
        if (rocky > 0.01) {
          float f = vW.y > 24.0 ? 0.018 : 0.085;
          vec2 w = abs(Nw.xz); w /= w.x + w.y + 1e-4;
          vec2 ux = vW.zy * f, uz = vW.xy * f;
          vec3 r = textureGrad(tRock, ux, wdx.zy * f, wdy.zy * f).rgb * w.x + textureGrad(tRock, uz, wdx.xy * f, wdy.xy * f).rgb * w.y;
          vec3 rn = textureGrad(tRockN, ux, wdx.zy * f, wdy.zy * f).rgb * w.x + textureGrad(tRockN, uz, wdx.xy * f, wdy.xy * f).rgb * w.y;
          float strata = 0.8 + 0.4 * nz(vec2(vW.y * 0.045, macro.r * 0.06)).r;
          vec3 rc = r / 0.25 * pal(4.0, vW.z) * strata * mix(0.62, 1.1, rn.b);
          rc = mix(rc, T.rgb * 0.7, smoothstep(0.5, 0.95, Nw.y + (macro.g - 0.5) * 0.5) * 0.5);
          col = mix(col, rc, rocky);
          vec2 rs = (rn.rg * 2.0 - 1.0) * 1.3;
          gBump = mix(gBump, vec3(rs.x * w.y, rs.y, rs.x * w.x), rocky);
        }
        // Wet margin: darker and shinier where the river laps the bank.
        col *= mix(1.0, 0.36, wetness);
        // Under water the bed is washed pale sand with darker stones here and there, as in a lagoon.
        float drowned = 1.0 - smoothstep(-0.55, -0.04, vW.y + (macro.b - 0.5) * 0.3);
        vec3 sand = vec3(0.66, 0.6, 0.47) * (0.72 + 0.5 * nz(vW.xz * 0.31).g) * (0.86 + 0.28 * nz(vW.xz * 1.7).r);
        sand = mix(sand, sand * vec3(0.4, 0.44, 0.4), smoothstep(0.63, 0.72, nz(vW.xz * 0.21 + 0.3).b) * 0.7);
        col = mix(col, sand, drowned * (1.0 - rocky * 0.5));
        gRough = mix(0.96, 0.66, wetness * (1.0 - smoothstep(-0.05, 0.3, -vW.y)));
        gShade = S.r;
        vec4 diffuseColor = vec4(col, opacity);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(Nw + gBump * (1.0 - smoothstep(60.0, 220.0, dist) * 0.7)), 0.0)).xyz);')
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.indirectDiffuse *= gShade;
        reflectedLight.directDiffuse *= mix(1.0, gShade, smoothstep(90.0, 160.0, dist));
        reflectedLight.indirectSpecular *= gShade * 0.6;
        reflectedLight.directSpecular *= 0.12;`,
      );
  };

  const group = new THREE.Group();
  const strips = terrainStrips().map(({ lods, z0, z1 }) => {
    const mesh = new THREE.Mesh(lods[0], material);
    mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, lods, z0, z1 };
  });
  const outer = new THREE.Mesh(outerGeometry(), material);
  group.add(outer);
  group.userData.update = (camera) => {
    for (const s of strips) {
      const d = Math.max(0, s.z1 - camera.z, camera.z - s.z0);
      s.mesh.geometry = s.lods[d < 60 ? 0 : d < 190 ? 1 : 2];
      s.mesh.visible = s.z1 < camera.z + 20;
    }
  };
  return group;
}
