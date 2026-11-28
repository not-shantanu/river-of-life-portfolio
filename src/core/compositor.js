import * as THREE from 'three';
import { noise } from '../lib/noise.js';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D tA;
  uniform sampler2D tB;
  uniform float uProgress;
  uniform float uTime;
  uniform float uToneA;
  uniform float uToneB;
  uniform vec2 uRes;
  varying vec2 vUv;
  ${noise}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  // Always soft ACES — matches renderer ACESFilmic for Blender-like grade.
  vec3 tone(vec3 c, float mode) { return aces(c * (mode > 0.5 ? 0.9 : 1.05)); }

  // Five taps weighted across the spectrum so the split reads as a rainbow fringe, not RGB ghosts.
  vec3 spectral(sampler2D t, vec2 uv, vec2 off) {
    vec3 c = texture2D(t, uv - 2.0 * off).rgb * vec3(1.0, 0.0, 0.0)
           + texture2D(t, uv - off).rgb * vec3(0.5, 0.5, 0.0)
           + texture2D(t, uv).rgb * vec3(0.0, 1.0, 0.0)
           + texture2D(t, uv + off).rgb * vec3(0.0, 0.5, 0.5)
           + texture2D(t, uv + 2.0 * off).rgb * vec3(0.0, 0.0, 1.0);
    return c / vec3(1.5, 2.0, 1.5);
  }

  void main() {
    vec2 uv = vUv;
    vec2 asp = vec2(uRes.x / uRes.y, 1.0);
    vec2 c = uv - 0.5;
    // Tiny fringe only — Blender/Three.js look is soft, not heavy CA.
    vec2 edgeCA = c * 0.0016 * dot(c * asp, c * asp);
    vec3 col;

    if (uProgress <= 0.0) {
      col = tone(spectral(tA, uv, edgeCA), uToneA);
    } else {
      vec2 q = uv * asp;
      float diag = uv.y + (uv.x - 0.5) * 0.35;
      float crack = (abs(snoise(vec3(q * 7.0, 0.0))) - 0.35) * 0.05 + snoise(vec3(q * 1.7, 4.0)) * 0.06;
      float d = diag + crack - mix(-0.4, 1.4, uProgress);
      float band = 1.0 - smoothstep(0.0, 0.16, abs(d));

      vec2 cell = floor(uv * vec2(24.0, 40.0));
      float h = hash(cell + floor(uTime * 10.0));
      vec2 disp = vec2((h - 0.5) * 0.07 * step(0.6, h), 0.0) * band;
      vec2 off = vec2(0.014, 0.004) * band + edgeCA;

      vec3 a = tone(spectral(tA, uv + vec2(0.0, uProgress * 0.1) + disp, off), uToneA);
      vec3 b = tone(spectral(tB, uv - vec2(0.0, (1.0 - uProgress) * 0.1) + disp, off), uToneB);
      col = mix(a, b, smoothstep(0.003, -0.003, d));

      float frost = band * band * (0.55 + 0.45 * snoise(vec3(q * 30.0, uTime * 0.5)));
      col = mix(col, vec3(0.93, 0.96, 1.0), frost * 0.45);
    }

    // Soft cinematic grade + bloom (Three.js / Blender ref look).
    float vig = smoothstep(1.5, 0.5, length(c * vec2(1.02, 0.88)) * 1.05);
    col *= mix(0.96, 1.0, vig);

    // UnrealBloom already ran — only a whisper of film grain (Awwwards Pass 5).
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, 1.03);
    col = (col - 0.5) * 1.02 + 0.5;
    col += (hash(uv * uRes + fract(uTime) * 100.0) - 0.5) * 0.008;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createCompositor() {
  const uniforms = {
    tA: { value: null },
    tB: { value: null },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uToneA: { value: 1 },
    uToneB: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    uniforms,
    render(renderer) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
  };
}
