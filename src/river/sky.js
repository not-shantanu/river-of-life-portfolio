import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { rng } from '../lib/jsnoise.js';

// Full-dome atmosphere: soft gradient, sun disc, haze, and drifting cloud sheets.
// Kept fog-free so chapter fog never paints a weird wall across the sky.
export function createSky(shared) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uSkyTop: shared.uSkyTop,
      uHorizon: shared.uHorizon,
      uSunDir: shared.uSunDir,
      uSunColor: shared.uSunColor,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSkyTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vDir;
      ${noise}
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        float h = smoothstep(-0.12, 0.72, y);

        // Clean atmosphere — never pull fog into the dome.
        vec3 zenith = uSkyTop * 0.92;
        vec3 mid = mix(uHorizon, uSkyTop, 0.45);
        vec3 col = mix(uHorizon * 1.05, mid, smoothstep(-0.05, 0.28, y));
        col = mix(col, zenith, pow(h, 1.15));

        // Warm ground bounce near the horizon line only.
        col = mix(col, uHorizon * vec3(1.08, 0.98, 0.9), (1.0 - smoothstep(-0.02, 0.12, y)) * 0.35);

        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        // Soft corona + hard disc.
        col += uSunColor * pow(sunDot, 8.0) * 0.22;
        col += uSunColor * pow(sunDot, 48.0) * 0.55;
        col += uSunColor * smoothstep(0.9994, 0.99985, sunDot) * 2.4;

        // Projected cloud field (stable near zenith).
        float denom = max(y, 0.08);
        vec2 uv = d.xz / denom;
        uv += vec2(uTime * 0.0035, uTime * 0.0015);
        float c = fbm(vec3(uv * 0.55, 0.2));
        c += 0.28 * snoise(vec3(uv * 2.4, uTime * 0.008));
        float cloudMask = smoothstep(0.42, 0.72, c);
        cloudMask *= smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.55, 0.92, y));
        float lit = smoothstep(0.15, 0.85, c + dot(normalize(uSunDir.xz), normalize(uv + 0.001)) * 0.2);
        vec3 cloudCol = mix(mix(uHorizon, uSkyTop, 0.25) * 0.88, vec3(1.0, 0.985, 0.97), lit);
        cloudCol += uSunColor * pow(sunDot, 3.0) * 0.2;
        col = mix(col, cloudCol, cloudMask * 0.82);

        // Subtle aerial perspective tint high up.
        col = mix(col, uSkyTop, 0.08 * h);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 64, 32), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  // Position is updated every frame to follow the camera (see hub.js).
  return mesh;
}

export function createMotes(shared, count = 900, box = new THREE.Vector3(52, 16, 52)) {
  const random = rng(3);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    pos.set([random() * box.x, random() * box.y, random() * box.z], k * 3);
    seed[k] = random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    uTime: shared.uTime,
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: box },
    uColor: shared.uSunColor,
    uPixel: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCenter;
      uniform vec3 uBox;
      uniform float uPixel;
      attribute float aSeed;
      varying float vA;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.3 + aSeed * 40.0) * 1.5, sin(uTime * 0.2 + aSeed * 13.0) * 0.8 + uTime * 0.15 * aSeed, uTime * 0.6);
        vec3 w = uCenter + mod(p - uCenter, uBox) - uBox * 0.5;
        w.y = uCenter.y + mod(p.y, uBox.y) - uBox.y * 0.35;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPixel * (0.6 + aSeed * 1.4) * 28.0 / -mv.z;
        vA = (0.35 + 0.65 * fract(aSeed * 7.0)) * (0.5 + 0.5 * sin(uTime * (0.8 + aSeed) + aSeed * 30.0));
        vA *= smoothstep(1.0, 4.0, -mv.z) * (1.0 - smoothstep(16.0, 24.0, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        gl_FragColor = vec4(uColor * 0.55 + 0.25, a * 0.75);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.update = (center, pixel) => {
    uniforms.uCenter.value.copy(center);
    uniforms.uPixel.value = pixel;
  };
  return points;
}
