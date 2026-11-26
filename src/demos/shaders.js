import { createShaderStage } from '../lib/stage.js';
import { noise } from '../lib/noise.js';

const header = /* glsl */ `
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uMouse;
  varying vec2 vUv;
`;

const confluence = /* glsl */ `
  ${header}
  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }
  float map(vec3 p) {
    float d = 1e5;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float a = uTime * 0.35 + fi * 1.047;
      vec3 c = vec3(cos(a) * 1.6 * sin(uTime * 0.2 + fi), sin(a * 1.3) * 0.7, sin(a) * 0.6);
      d = smin(d, length(p - c) - (0.28 + 0.06 * sin(fi * 2.0 + uTime)), 0.55);
    }
    vec3 m = vec3(uMouse.x * 2.2, uMouse.y * 1.2, 0.3);
    return smin(d, length(p - m) - 0.38, 0.6);
  }
  vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.001, 0.0);
    return normalize(vec3(
      map(p + e.xyy) - map(p - e.xyy),
      map(p + e.yxy) - map(p - e.yxy),
      map(p + e.yyx) - map(p - e.yyx)));
  }
  vec3 palette(float t) {
    return 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.1, 0.2) + t));
  }
  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec3 ro = vec3(0.0, 0.0, 4.2);
    vec3 rd = normalize(vec3(uv, -1.6));
    float t = 0.0;
    bool hit = false;
    for (int i = 0; i < 90; i++) {
      float d = map(ro + rd * t);
      if (d < 0.001) { hit = true; break; }
      t += d;
      if (t > 12.0) break;
    }
    vec3 col = mix(vec3(0.03, 0.04, 0.05), vec3(0.06, 0.1, 0.12), uv.y + 0.5);
    if (hit) {
      vec3 p = ro + rd * t;
      vec3 n = calcNormal(p);
      float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
      vec3 l = normalize(vec3(0.6, 0.8, 0.5));
      float dif = max(dot(n, l), 0.0);
      float spec = pow(max(dot(reflect(rd, n), l), 0.0), 48.0);
      vec3 irid = palette(fres * 0.8 + n.y * 0.2 + uTime * 0.03);
      col = vec3(0.04, 0.08, 0.1) + dif * vec3(0.12, 0.2, 0.22) + irid * fres * 0.9 + spec * vec3(1.0, 0.9, 0.75);
    }
    col *= 1.0 - 0.35 * dot(uv, uv);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const topography = /* glsl */ `
  ${header}
  ${noise}
  float meander(float x) { return 0.15 * sin(x * 2.2 + 0.6) + 0.08 * sin(x * 5.1); }
  float contour(float k, float width) {
    float f = fract(k);
    return 1.0 - smoothstep(0.0, fwidth(k) * width, min(f, 1.0 - f));
  }
  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec2 m = uMouse * vec2(0.5 * aspect, 0.5);

    float h = fbm(vec3(uv * 2.2, uTime * 0.025)) * 0.5 + 0.5;
    float river = abs(uv.y - meander(uv.x));
    h = mix(h * 0.25, h, smoothstep(0.02, 0.18, river));

    float lens = smoothstep(0.35, 0.0, length(uv - m));
    float minor = contour(h * 18.0, 1.2);
    float major = contour(h * 18.0 / 5.0, 1.6);

    vec3 ink = mix(vec3(0.3, 0.45, 0.48), vec3(0.88, 0.72, 0.48), h);
    vec3 col = vec3(0.05, 0.06, 0.07) + ink * minor * (0.3 + lens * 0.9) + ink * major * 0.55;

    float water = smoothstep(0.03, 0.0, river);
    float shimmer = 0.5 + 0.5 * sin(uv.x * 60.0 - uTime * 2.0 + snoise(vec3(uv * 20.0, uTime)) * 2.0);
    col = mix(col, vec3(0.25, 0.6, 0.66) * (0.6 + 0.4 * shimmer), water * 0.9);

    vec2 home = vec2(-0.35, meander(-0.35) + 0.12);
    float dh = length(uv - home);
    float pulse = fract(uTime * 0.4);
    float ring = smoothstep(0.006, 0.0, abs(dh - pulse * 0.15)) * (1.0 - pulse);
    col += vec3(0.95, 0.75, 0.45) * (smoothstep(0.012, 0.0, dh) + ring);

    col *= 1.0 - 0.3 * dot(uv, uv);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const ink = /* glsl */ `
  ${header}
  ${noise}
  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec2 m = uMouse * vec2(0.5 * aspect, 0.5);
    float t = uTime * 0.08;

    vec2 p = uv * 1.6;
    p += (m - uv) * 0.8 * exp(-5.0 * length(uv - m));
    vec2 q = vec2(fbm(vec3(p, t)), fbm(vec3(p + vec2(5.2, 1.3), t)));
    vec2 r = vec2(
      fbm(vec3(p + 4.0 * q + vec2(1.7, 9.2), t * 1.3)),
      fbm(vec3(p + 4.0 * q + vec2(8.3, 2.8), t * 1.3)));
    float f = fbm(vec3(p + 4.0 * r, t * 0.7)) * 0.5 + 0.5;

    vec3 col = mix(vec3(0.03, 0.05, 0.07), vec3(0.12, 0.32, 0.38), clamp(f * f * 2.2, 0.0, 1.0));
    col = mix(col, vec3(0.85, 0.62, 0.38), clamp(length(q) * 1.1, 0.0, 1.0) * 0.55);
    col = mix(col, vec3(0.92, 0.9, 0.84), clamp(r.x * r.x * 2.0, 0.0, 1.0) * 0.45);
    col *= 0.55 + 0.7 * f;
    col *= 1.0 - 0.3 * dot(uv, uv);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const initConfluence = (canvas) => createShaderStage(canvas, confluence, { dpr: 1.25 });
export const initTopography = (canvas) => createShaderStage(canvas, topography, { dpr: 1.5, mouseEase: 0.08 });
export const initInk = (canvas) => createShaderStage(canvas, ink, { dpr: 1, mouseEase: 0.04 });
