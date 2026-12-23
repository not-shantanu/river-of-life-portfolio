import * as THREE from 'three';
import { heightGLSL } from './land.js';
import { skyGLSL, airGLSL, depthGLSL } from '../core/pipeline.js';

/**
 * One water surface for the spring, the river and the sea. It is drawn after the land and reads the
 * land's colour and depth: you look through it to a bed that fades with real depth, and it mirrors
 * the banks, trees and buildings by tracing against the same depth buffer.
 */
export function createWater(shared, tex, pipe, quality) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    defines: { SSR_STEPS: quality.ssr },
    uniforms: {
      ...shared,
      ...pipe.view,
      tLand: { value: pipe.land.texture },
      tWater: { value: tex.water },
      uNoise: shared.uNoise,
      uExt: { value: new THREE.Vector3() },
      uScatter: { value: new THREE.Vector3() },
      uViewProj: { value: new THREE.Matrix4() },
      uFwd: { value: new THREE.Vector3() },
      uBoat: { value: new THREE.Vector4() },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vP = vec3(position.x * 16000.0, 0.0, -position.z * -9000.0 - 4200.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyAmbient;
      uniform vec3 uExt;
      uniform vec3 uScatter;
      uniform sampler2D tLand;
      uniform sampler2D tWater;
      uniform sampler2D uNoise;
      uniform mat4 uViewProj;
      uniform vec3 uFwd;
      uniform vec4 uBoat;
      varying vec3 vP;
      ${heightGLSL}
      ${skyGLSL}
      ${airGLSL}
      ${depthGLSL}

      vec2 slope(vec2 uv) { vec2 n = texture2D(tWater, uv).rg * 2.0 - 1.0; return vec2(n.x, -n.y); }

      void main() {
        vec3 ray = normalize(vP - cameraPosition);
        float dist = -cameraPosition.y / min(ray.y, -1e-5);
        vec3 P = cameraPosition + ray * dist;
        P.y = 0.0;
        float cosF = dot(ray, uFwd);
        vec4 clip = uViewProj * vec4(P, 1.0);
        vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
        float sceneD = linDepth(suv) / cosF;
        if (sceneD < dist - 0.02) discard;

        float bed = -landHeight(P.xz);
        float sea = smoothstep(-930.0, -1010.0, P.z);
        bool offMap = P.z < -1055.0 || abs(P.x) > 168.0;
        if (offMap) bed = 6.0;

        // The current follows the channel; the sea rolls in from the horizon.
        float bend = cos(P.z * 0.011) * 0.33 + cos(P.z * 0.027 + 1.3) * 0.324;
        vec2 dir = normalize(vec2(-bend, -1.0));
        float quick = mix(0.55, 1.15, smoothstep(0.1, 1.2, bed)) * (1.0 + 0.9 * exp(-pow((P.z + 540.0) / 60.0, 2.0)));
        vec2 flow = mix(dir * quick, vec2(0.05, 0.42), sea);

        // Two overlapping phases carry the ripples downstream without stretching them.
        float ph = uTime * 0.16;
        float f1 = fract(ph), f2 = fract(ph + 0.5);
        float w1 = 1.0 - abs(f1 * 2.0 - 1.0);
        vec2 p1 = P.xz - flow * f1 * 6.25, p2 = P.xz - flow * f2 * 6.25 + 7.3;
        float gusts = textureLod(uNoise, P.xz * 0.006 + uTime * 0.0016, 0.0).r;
        float calm = mix(smoothstep(0.25, 0.8, gusts), 1.0, sea * 0.7);
        vec2 s = mix(slope(p2 * 0.19), slope(p1 * 0.19), w1) * 0.075;
        s += mix(slope(p2 * 0.61 + 0.4), slope(p1 * 0.61 + 0.4), w1) * mix(0.03, 0.12, calm);
        s += mix(slope(p2.yx * 0.052), slope(p1.yx * 0.052), w1) * mix(0.03, 0.05, calm);
        if (sea > 0.0) {
          vec2 g = vec2(0.0);
          for (int i = 0; i < 6; i++) {
            float fi = float(i), a = 1.45 + sin(fi * 2.3) * 0.5, k = 0.09 * pow(1.55, fi);
            vec2 d = vec2(cos(a), sin(a));
            float lod = 1.0 - smoothstep(0.5, 2.5, k * dist * 0.012);
            float c = cos(dot(d, P.xz) * k - sqrt(9.8 * k) * uTime + fi * 1.9 + textureLod(uNoise, P.xz * 0.0021, 0.0).r * 9.0);
            g += d * c * abs(c) * 0.055 * lod;
          }
          s += g * sea * smoothstep(0.2, 2.5, bed);
          s += slope(P.xz * 0.021 + vec2(0.0, uTime * 0.012)) * 0.09 * sea;
        }
        // Rings and a soft V behind the paper boat.
        vec2 b = P.xz - uBoat.xy;
        float br = length(b);
        if (br < 9.0) {
          float back = dot(b, -uBoat.zw), across = abs(dot(b, vec2(-uBoat.w, uBoat.z)));
          float ring = sin(br * 7.0 - uTime * 5.0) * exp(-br * 0.75) * 0.13;
          float vee = exp(-pow((across - back * 0.34) * 3.2, 2.0)) * step(0.0, back) * exp(-back * 0.32) * 0.2;
          s += b / max(br, 0.05) * (ring + vee * sin(back * 5.0 - uTime * 3.0));
        }
        // Average slope of ripples smaller than a pixel still blurs the mirror a little.
        float far = smoothstep(20.0, 400.0, dist);
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
        vec3 V = -ray;

        /* Look down: refracted bed, absorbed by the water in between. */
        vec2 off = s * 0.55 / (1.0 + dist * 0.12) * clamp(bed, 0.0, 1.0);
        vec2 ruv = suv + off;
        float rd = linDepth(ruv) / cosF;
        if (rd < dist) { ruv = suv; rd = sceneD; }
        float path = offMap ? 60.0 : max(rd - dist, 0.0);
        vec3 T = exp(-uExt * min(path, 80.0) * 1.15);
        vec3 light = uSkyAmbient + uSunColor * max(uSunDir.y, 0.0) * 0.318;
        vec3 under = textureLod(tLand, ruv, 0.0).rgb * T + uScatter * light * 3.0 * (1.0 - T);
        // Sun coming through the back of a wave.
        float thru = pow(max(dot(-V, uSunDir), 0.0), 4.0) * max(dot(s, normalize(uSunDir.xz)), 0.0);
        under += uScatter * uSunColor * thru * 2.5;

        /* Look across: trace the mirror ray through the depth buffer, else read the sky. */
        vec3 R = reflect(ray, N);
        R.y = abs(R.y) + 0.004;
        R = normalize(R);
        float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        vec3 mirror = skyColor(R, 2.0);
        #if SSR_STEPS > 0
        if (dist < 420.0) {
          float t = 0.25 + dist * 0.006, last = 0.0;
          float jit = 0.75 + 0.5 * ign(gl_FragCoord.xy);
          float grow = 1.0 + 7.6 / float(SSR_STEPS);
          for (int i = 0; i < SSR_STEPS; i++) {
            vec3 q = P + R * t * jit;
            vec4 c = uViewProj * vec4(q, 1.0);
            if (c.w <= 0.0) break;
            vec2 h = c.xy / c.w * 0.5 + 0.5;
            if (h.x < 0.0 || h.x > 1.0 || h.y > 1.0) break;
            float gap = c.w - linDepth(h);
            if (gap > 0.0) {
              if (gap < 1.0 + t * 0.55) {
                float lo = last, hi = t * jit;
                for (int k = 0; k < 5; k++) {
                  float m = (lo + hi) * 0.5;
                  c = uViewProj * vec4(P + R * m, 1.0);
                  h = c.xy / c.w * 0.5 + 0.5;
                  if (c.w > linDepth(h)) hi = m; else lo = m;
                }
                vec2 e = smoothstep(vec2(0.0), vec2(0.08, 0.04), h) * smoothstep(vec2(0.0), vec2(0.08, 0.12), 1.0 - h);
                mirror = mix(mirror, textureLod(tLand, h, 0.0).rgb, e.x * e.y);
              }
              break;
            }
            last = t * jit;
            t *= grow;
          }
        }
        #endif
        vec3 col = mix(under, mirror, F);

        // Sun glitter: many tiny mirrors, broader the further away they are.
        vec3 H = normalize(V + uSunDir);
        float rough = mix(0.045, 0.16, max(far, 1.0 - smoothstep(0.02, 0.35, uSunDir.y) * 0.4 - 0.6));
        float a2 = rough * rough;
        float nh = max(dot(N, H), 0.0);
        float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
        col += uSunColor * min(D, 60.0) * (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * 0.22;

        /* Foam where water meets anything solid, streaks in the fast stretch, surf on the beach. */
        float touch = min(max(sceneD - dist, 0.0) * max(-ray.y, 0.12) * 1.4, max(bed, 0.0) + 0.02);
        float lace = mix(textureLod(uNoise, p2 * 0.16, 0.0).b, textureLod(uNoise, p1 * 0.16, 0.0).b, w1);
        float fine = textureLod(uNoise, P.xz * 0.61 + uTime * 0.03, 0.0).r;
        float edge = 1.0 - smoothstep(0.0, 0.055 + 0.05 * fine, touch);
        float foam = edge * smoothstep(0.35, 0.8, fine + lace * 0.4) * 0.22;
        float rapid = exp(-pow((P.z + 540.0) / 50.0, 2.0)) * smoothstep(1.7, 0.7, bed);
        foam += rapid * smoothstep(0.35, 0.9, lace) * 0.3;
        if (sea > 0.0 && !offMap) {
          float roll = fract(bed * 0.55 + uTime * 0.085 + textureLod(uNoise, P.xz * 0.012, 0.0).r * 0.7);
          float surf = smoothstep(0.72, 0.98, roll) * (1.0 - smoothstep(0.98, 1.0, roll)) * smoothstep(2.6, 0.3, bed);
          foam += (surf * smoothstep(0.1, 0.55, lace + fine * 0.35) + edge * 0.6) * sea * 0.8;
        }
        foam *= 1.0 - smoothstep(60.0, 260.0, dist) * 0.7;
        col = mix(col, vec3(0.78, 0.8, 0.79) * light, clamp(foam, 0.0, 0.9));

        col = applyAir(col, P - cameraPosition);
        if (any(isnan(col)) || any(isinf(col))) col = horizonColor(ray);
        // Fades into the ground over the last few millimetres, so there is no hard waterline.
        gl_FragColor = vec4(min(col, vec3(60.0)), smoothstep(0.0, 0.05, touch + foam * 0.03));
      }`,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const u = material.uniforms;
  mesh.userData.update = (camera) => {
    u.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    camera.getWorldDirection(u.uFwd.value);
  };
  return mesh;
}
