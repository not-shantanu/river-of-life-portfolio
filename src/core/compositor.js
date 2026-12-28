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
  uniform float uMist;
  uniform vec2 uCentre;
  uniform float uProgress;
  uniform float uTime;
  uniform sampler2D tBloom;
  uniform sampler2D tRays;
  uniform vec3 uExposureA;
  uniform float uCalm;
  uniform vec2 uRes;
  varying vec2 vUv;
  ${noise}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 rot(vec2 p, float a) { float s = sin(a), k = cos(a); return mat2(k, s, -s, k) * p; }
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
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

  uniform vec4 uMood;   // saturation, contrast, lifted shade, glow
  uniform vec3 uShade;  // colour the shade leans to
  uniform float uAiry;
  uniform vec3 uWarm;
  uniform vec3 uGlow;   // colour of the glow
  vec3 grade(vec3 c) {
    vec3 col = agx(c * uExposureA);
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // Leaf green is what shouts first on a screen: ease it towards sage. Sky blue gets a little of the same.
    float leaf = clamp((col.g - max(col.r * 0.92, col.b)) * 5.0, 0.0, 1.0);
    float sky = clamp((col.b - col.r) * 2.2, 0.0, 1.0);
    col = mix(vec3(l), col, uMood.x * (1.0 - 0.3 * leaf - 0.16 * sky));
    col = mix(col, vec3(l) * vec3(0.98, 1.02, 0.92), leaf * 0.12);
    col = mix(col, col * col * (3.0 - 2.0 * col), uMood.y);
    // Open the middle tones: airy rather than dim, with the whites left where they were.
    col = pow(max(col, vec3(0.0)), vec3(uAiry));
    col = col * (1.0 - uShade * uMood.z) + uShade * uMood.z;
    col *= mix(vec3(1.0), uWarm, smoothstep(0.12, 0.8, l));
    return clamp(col, 0.0, 1.0);
  }
  vec3 river(vec2 uv) {
    vec3 c = texture2D(tA, uv).rgb;
    vec3 soft = texture2D(tBloom, uv).rgb;
    c = mix(c, soft, 0.1);
    c += texture2D(tRays, uv).rgb * 0.068;
    vec3 col = grade(c);
    // Glow: the blurred picture laid over the sharp one like breath on a lens, strongest where it is bright.
    vec3 g = grade(soft);
    float b = smoothstep(0.3, 0.9, dot(g, vec3(0.2126, 0.7152, 0.0722)));
    return 1.0 - (1.0 - col) * (1.0 - g * uGlow * b * uMood.w);
  }

  // The study goes through the same film look as the river, so stepping inside never shifts colour.
  vec3 room(vec2 uv) {
    vec3 c = agx(texture2D(tB, uv).rgb * vec3(1.8, 1.77, 1.72));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.06);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);
    c = pow(max(c, vec3(0.0)), vec3(0.92)) * mix(vec3(1.0), vec3(1.03, 1.0, 0.95), smoothstep(0.12, 0.8, l));
    return clamp(c, 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    vec2 asp = vec2(uRes.x / uRes.y, 1.0);
    vec2 c = uv - 0.5;
    vec3 col;

    if (uProgress <= 0.0) {
      col = river(uv);
    } else if (uCalm > 0.5) {
      col = mix(river(uv), room(uv), uProgress);
    } else {
      // Portal: a ring opens at the landmark's door, the river ripples away from it and the world shows through.
      float e = uProgress;
      float open = smoothstep(0.0, 1.0, e);
      float mid = sin(3.14159 * e);
      vec2 p = (uv - uCentre) * asp;
      float r = length(p);
      float ang = atan(p.y, p.x);
      float R = pow(e, 1.6) * 2.3;
      float wob = (snoise(vec3(cos(ang) * 1.5, sin(ang) * 1.5, uTime * 0.9)) * 0.5 + snoise(vec3(p * 5.0, uTime * 1.3)) * 0.25) * 0.05 * R;
      float d = r - R - wob;

      float pull = exp(-max(d, 0.0) * 3.5) * mid;
      vec2 pa = p * (1.0 + pull * 0.28 + sin(d * 46.0 - uTime * 9.0) * 0.035 * exp(-max(d, 0.0) * 7.0) * mid);
      float inside = clamp(-d / max(R, 1e-3), 0.0, 1.0);
      vec2 pb = p * mix(0.72, 1.0, open) * (1.0 + sin(d * 46.0 - uTime * 9.0) * 0.02 * (1.0 - inside) * mid);

      vec3 a = river(pa / asp + uCentre);
      vec3 b = room(pb / asp + uCentre);
      float m = 1.0 - smoothstep(-0.006, 0.006, d);
      col = mix(a, b, m);
      col *= 1.0 - (1.0 - m) * 0.3 * mid * smoothstep(0.05, 0.9, d);

      // The edge of the opening catches light like the rim of a drop of water.
      float rimOn = smoothstep(0.0, 0.08, e) * (1.0 - smoothstep(0.8, 1.0, e));
      col += vec3(1.0, 0.92, 0.78) * (exp(-abs(d) * 90.0) * 0.5 + exp(-abs(d) * 14.0) * 0.12) * rimOn;
    }

    col = mix(col, vec3(0.93, 0.9, 0.85), uMist);
    col *= 1.0 - 0.07 * smoothstep(0.45, 1.1, length(c * vec2(1.05, 0.95)));
    // Dither in display space: invisible, but it keeps the sky gradient from banding.
    col += (hash(uv * uRes + fract(uTime) * 100.0) - 0.5) / 255.0 * sqrt(max(col, 0.02));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createCompositor() {
  const uniforms = {
    tA: { value: null },
    tB: { value: null },
    uMist: { value: 0 },
    uCentre: { value: new THREE.Vector2(0.5, 0.5) },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    tBloom: { value: null },
    tRays: { value: null },
    uCalm: { value: 0 },
    uMood: { value: new THREE.Vector4(1.22, 0.13, 1, 0.5) },
    uShade: { value: new THREE.Vector3(0.011, 0.012, 0.019) },
    uAiry: { value: 0.82 },
    uWarm: { value: new THREE.Vector3(1.06, 1, 0.905) },
    uGlow: { value: new THREE.Vector3(1, 0.87, 0.7) },
    uExposureA: { value: new THREE.Vector3(1, 1, 1) },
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
