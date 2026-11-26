import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { BOUNDS, riverX, halfWidth, heightAt, heightGLSL, paletteGLSL } from './land.js';

function ribbon(z0, z1, step, across, widthAt, yAt) {
  const rows = Math.ceil(Math.abs(z1 - z0) / step) + 1;
  const pos = [];
  const uv = [];
  const index = [];
  for (let r = 0; r < rows; r++) {
    const z = z0 + (z1 - z0) * (r / (rows - 1));
    const w = widthAt(z);
    for (let c = 0; c <= across; c++) {
      const u = (c / across) * 2 - 1;
      const x = riverX(z) + u * w;
      pos.push(x, yAt(x, z), z);
      uv.push(u, r / (rows - 1));
    }
  }
  const n = across + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < across; c++) {
      const a = r * n + c;
      index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const vertex = /* glsl */ `
varying vec3 vW;
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const riverFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uHorizon;
varying vec3 vW;
varying vec2 vUv;
${noise}
${heightGLSL}
${paletteGLSL}
#include <fog_pars_fragment>

void main() {
  float depth = -landHeight(vW.xz);
  if (depth < -0.04) discard;
  float t = clamp(-vW.z / uLen, 0.0, 1.0);
  float speed = 1.3 + 3.2 * exp(-pow((t - 0.54) / 0.06, 2.0)) - 0.6 * smoothstep(0.8, 1.0, t);

  vec3 q = vec3(vW.x * 0.55, (vW.z + uTime * speed) * 0.28, uTime * 0.22);
  float e = 0.2;
  float nx = snoise(q + vec3(e, 0.0, 0.0)) - snoise(q - vec3(e, 0.0, 0.0));
  float nz = snoise(q + vec3(0.0, e, 0.0)) - snoise(q - vec3(0.0, e, 0.0));
  vec3 q2 = vec3(vW.x * 2.1, (vW.z + uTime * speed * 1.3) * 1.1, uTime * 0.5);
  nx += 0.4 * (snoise(q2 + vec3(e, 0.0, 0.0)) - snoise(q2 - vec3(e, 0.0, 0.0)));
  vec3 N = normalize(vec3(-nx * 0.32, 1.0, -nz * 0.32));

  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.5);
  vec3 R = reflect(-V, N);

  vec3 col = mix(pal(5.0, vW.z), pal(6.0, vW.z), smoothstep(0.05, 1.7, depth));
  vec3 sky = mix(uHorizon, uSkyTop, smoothstep(0.0, 0.6, R.y));
  col = mix(col, sky, clamp(fres * 0.9 + 0.06, 0.0, 1.0));

  float bankShade = 1.0 - smoothstep(0.15, 1.0, depth);
  col *= 1.0 - bankShade * 0.25;

  float lineNoise = snoise(vec3(vW.x * 1.1, (vW.z + uTime * speed) * 0.09, uTime * 0.06));
  float lines = smoothstep(0.84, 0.9, lineNoise) * (1.0 - smoothstep(0.9, 0.97, lineNoise));
  col = mix(col, vec3(1.0), lines * 0.45 * smoothstep(0.1, 0.6, depth));

  float n = snoise(vec3(vW.xz * 0.8 + vec2(0.0, uTime * speed * 0.4), uTime * 0.3));
  float foam = 1.0 - smoothstep(0.01, 0.16 + n * 0.06, depth);
  foam *= 0.55 + 0.45 * smoothstep(0.55, 0.9, snoise(vec3(vW.xz * 2.4, uTime * 0.8)));
  float ring = 1.0 - smoothstep(0.0, 0.045, abs(depth - 0.28 - n * 0.07 - sin(uTime * 1.2 + vW.z * 0.3) * 0.035));
  float rapidsFoam = smoothstep(0.58, 0.85, snoise(vec3(vW.xz * vec2(0.9, 0.35) + vec2(0.0, uTime * speed * 0.5), uTime))) * exp(-pow((t - 0.54) / 0.05, 2.0));
  col = mix(col, vec3(0.93, 0.96, 0.95), clamp(foam * 0.7 + ring * 0.35 + rapidsFoam * 0.55, 0.0, 0.85));

  float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * 6.0;
  float glitter = step(0.78, snoise(vec3(vW.xz * 2.6, uTime * 1.8))) * pow(max(dot(R, uSunDir), 0.0), 14.0) * 2.5;
  col += uSunColor * (spec + glitter);

  // Soft caustic blink in shallow water.
  float cau = pow(1.0 - abs(snoise(vec3(vW.xz * 1.4, uTime * 0.7))), 5.0);
  col += uSunColor * cau * (1.0 - smoothstep(0.05, 0.55, depth)) * 0.18;

  float alpha = mix(0.68, 0.97, smoothstep(0.0, 1.1, depth));
  alpha = max(alpha, foam);
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}
`;

const fallFragment = /* glsl */ `
uniform float uTime;
varying vec3 vW;
varying vec2 vUv;
${noise}
${paletteGLSL}
#include <fog_pars_fragment>
void main() {
  float s = snoise(vec3(vUv.x * 7.0, vUv.y * 5.0 - uTime * 3.2, uTime * 0.3));
  float streak = smoothstep(-0.1, 0.6, s);
  vec3 col = mix(pal(5.0, vW.z) * 1.2, vec3(0.96, 0.98, 1.0), streak * 0.8 + 0.15);
  col = mix(col, vec3(1.0), smoothstep(0.75, 1.0, vUv.y));
  float edge = 1.0 - smoothstep(0.65, 1.0, abs(vUv.x));
  gl_FragColor = vec4(col, edge * (0.82 + 0.18 * streak));
  #include <fog_fragment>
}
`;

export function createWater(shared) {
  const common = {
    uTime: shared.uTime,
    uHeight: shared.uHeight,
    uHeightBounds: shared.uHeightBounds,
    uPalette: shared.uPalette,
    uLen: shared.uLen,
  };
  const river = new THREE.Mesh(
    ribbon(3, BOUNDS.z1 + 2, 0.65, 36, (z) => halfWidth(z) * 1.45 + 1.5, () => 0),
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: riverFragment,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...common,
        uSunDir: shared.uSunDir,
        uSunColor: shared.uSunColor,
        uSkyTop: shared.uSkyTop,
        uHorizon: shared.uHorizon,
      },
      fog: true,
      transparent: true,
    }),
  );

  const fall = new THREE.Mesh(
    ribbon(21, 2.5, 0.25, 6, () => 1.5, (x, z) => Math.max(heightAt(x, z), 0) + 0.18),
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fallFragment,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...common },
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const group = new THREE.Group();
  group.add(river, fall);
  group.renderOrder = 1;
  return { group, materials: [river.material, fall.material] };
}
