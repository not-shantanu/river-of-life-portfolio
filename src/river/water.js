import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { BOUNDS, riverX, halfWidth, heightGLSL, paletteGLSL } from './land.js';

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
uniform vec3 uAmbient;
uniform samplerCube uSkyCube;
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
  float speed = 1.3 + 1.2 * exp(-pow((t - 0.54) / 0.06, 2.0)) - 0.6 * smoothstep(0.8, 1.0, t);

  vec3 q = vec3(vW.x * 0.45, (vW.z + uTime * speed) * 0.36, uTime * 0.22);
  float e = 0.2;
  float nx = snoise(q + vec3(e, 0.0, 0.0)) - snoise(q - vec3(e, 0.0, 0.0));
  float nz = snoise(q + vec3(0.0, e, 0.0)) - snoise(q - vec3(0.0, e, 0.0));
  vec3 q2 = vec3(vW.x * 2.1, (vW.z + uTime * speed * 1.3) * 1.1, uTime * 0.5);
  nx += 0.4 * (snoise(q2 + vec3(e, 0.0, 0.0)) - snoise(q2 - vec3(e, 0.0, 0.0)));
  nz += 0.4 * (snoise(q2 + vec3(0.0, e, 0.0)) - snoise(q2 - vec3(0.0, e, 0.0)));
  vec3 N = normalize(vec3(-nx * 0.24, 1.0, -nz * 0.24));

  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.5);
  vec3 R = reflect(-V, N);

  vec3 col = mix(pal(5.0, vW.z), pal(6.0, vW.z), smoothstep(0.05, 1.7, depth)) * uAmbient;
  vec3 sky = textureCube(uSkyCube, vec3(R.x, max(R.y, 0.02), R.z)).rgb;
  col = mix(col, sky, clamp(fres * 0.5 + 0.04, 0.0, 0.45));

  float bankShade = 1.0 - smoothstep(0.15, 1.0, depth);
  col *= 1.0 - bankShade * 0.25;

  float n = snoise(vec3(vW.xz * 0.45 + vec2(0.0, uTime * speed * 0.25), uTime * 0.2));
  float foam = 1.0 - smoothstep(0.01, 0.16 + n * 0.06, depth);
  foam *= 0.55 + 0.45 * smoothstep(0.55, 0.9, snoise(vec3(vW.xz * 2.4, uTime * 0.8)));
  col = mix(col, vec3(0.93, 0.96, 0.95) * uAmbient, clamp(foam * 0.7, 0.0, 0.85));

  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0) * 1.3;
  col += uSunColor * spec;

  float alpha = mix(0.68, 0.97, smoothstep(0.0, 1.1, depth));
  alpha = max(alpha, foam);
  alpha *= 1.0 - smoothstep(0.95, 0.984, t);
  gl_FragColor = vec4(col, alpha);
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
    uAmbient: shared.uAmbient,
  };
  const river = new THREE.Mesh(
    ribbon(59, -985, 0.4, 48, (z) => halfWidth(z) * 1.15 + 0.8, () => 0),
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
        uSkyCube: shared.uSkyCube,
      },
      fog: true,
      transparent: true,
    }),
  );

  const group = new THREE.Group();
  group.add(river);
  group.renderOrder = 1;
  return { group, materials: [river.material] };
}
