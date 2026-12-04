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
  uniform float uExposureA;
  uniform vec2 uRes;
  varying vec2 vUv;
  ${noise}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 rot(vec2 p, float a) { float s = sin(a), k = cos(a); return mat2(k, s, -s, k) * p; }
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  // Always soft ACES — matches renderer ACESFilmic for Blender-like grade.
  vec3 tone(vec3 c, float mode) { return aces(c * (mode > 0.5 ? 0.9 : 1.05)); }

  // Blender / Filament AgX (same constants as three.js), inputs and outputs in linear sRGB.
  vec3 agxContrast(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }
  vec3 agx(vec3 color) {
    const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
    const mat3 toSRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
    const mat3 inset = mat3(
      vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
      vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),
      vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
    const mat3 outset = mat3(
      vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
      vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294),
      vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
    color = inset * (toRec2020 * color);
    color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.499999, 0.0, 1.0);
    color = outset * agxContrast(color);
    color = pow(max(vec3(0.0), color), vec3(2.2));
    return clamp(toSRGB * color, 0.0, 1.0);
  }

  // River grade: AgX with a painterly push — richer colour, cool shadows, warm highlights.
  vec3 toneRiver(vec3 c) {
    vec3 col = agx(c * uExposureA);
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 1.22);
    col *= mix(vec3(0.94, 0.98, 1.06), vec3(1.05, 1.0, 0.93), smoothstep(0.08, 0.75, l));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
    return clamp(col, 0.0, 1.0);
  }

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
      col = toneRiver(spectral(tA, uv, edgeCA));
    } else {
      // Portal: a ring opens at the centre, the river swirls into it and the world shows through.
      float e = uProgress;
      float open = smoothstep(0.0, 1.0, e);
      float mid = sin(3.14159 * e);
      vec2 p = c * asp;
      float r = length(p);
      float ang = atan(p.y, p.x);
      float R = pow(e, 1.6) * 1.6;
      float wob = (snoise(vec3(cos(ang) * 1.5, sin(ang) * 1.5, uTime * 0.9)) * 0.5 + snoise(vec3(p * 5.0, uTime * 1.3)) * 0.25) * 0.05 * R;
      float d = r - R - wob;

      float pull = exp(-max(d, 0.0) * 3.5) * mid;
      vec2 pa = rot(p, pull * 1.4) * (1.0 + pull * 0.35);
      float inside = clamp(-d / max(R, 1e-3), 0.0, 1.0);
      vec2 pb = rot(p, -(1.0 - e) * 1.2 * (1.0 - inside)) * mix(0.55, 1.0, open);

      vec3 a = toneRiver(spectral(tA, pa / asp + 0.5, edgeCA));
      vec3 b = tone(spectral(tB, pb / asp + 0.5, edgeCA), uToneB);
      float m = smoothstep(0.006, -0.006, d);
      col = mix(a, b, m);
      col *= 1.0 - (1.0 - m) * 0.3 * mid * smoothstep(0.05, 0.9, d);

      float rimOn = smoothstep(0.0, 0.06, e) * (1.0 - smoothstep(0.82, 1.0, e));
      float swirl = 0.5 + 0.5 * sin(ang * 9.0 - r * 26.0 + uTime * 7.0);
      float ring = exp(-abs(d) * 70.0) * (0.75 + 0.5 * swirl) + exp(-abs(d) * 16.0) * 0.35;
      vec3 rimCol = mix(vec3(1.0, 0.78, 0.42), vec3(0.62, 0.48, 1.0), 0.5 + 0.5 * sin(ang * 2.0 + uTime * 1.5));
      col += rimCol * ring * rimOn * 1.2;

      vec2 cell = floor(vec2(ang / 6.2831 * 90.0 + uTime * 4.0, (r + uTime * 0.25) * 60.0));
      float spark = step(0.985, hash(cell)) * exp(-max(d, 0.0) * 10.0) * step(0.0, d);
      col += vec3(1.0, 0.9, 0.7) * spark * rimOn;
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
    uExposureA: { value: 1 },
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
