import * as THREE from 'three';
import { skyGLSL, airGLSL } from './sky.js';

const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const depthGLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uNearFar;
float linDepth(vec2 uv) {
  float z = textureLod(tDepth, uv, 0.0).r;
  return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x));
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/**
 * River render chain, written for this scene instead of assembled from general-purpose effects:
 *   land (MSAA, HDR) -> half-res ambient occlusion -> water (reads land colour and depth, so it can
 *   refract the bed and reflect the banks) -> light shafts + wide soft bloom.
 * Tone mapping happens later, in the compositor.
 */
export function createPipeline(renderer, camera, quality, sky) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene().add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };
  const mat = (uniforms, fragmentShader, extra) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader, depthTest: false, depthWrite: false, ...extra });
  const hdr = (opts) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });

  const aoUniform = { value: quality.ao ? 1 : 0 };
  const land = hdr({ depthBuffer: true, samples: quality.msaa });
  land.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const frame = hdr();
  const aoRT = [0, 1].map(() => hdr({ type: THREE.UnsignedByteType }));
  const LEVELS = 6;
  const mips = Array.from({ length: LEVELS }, () => hdr());
  const rays = hdr();

  const view = {
    tDepth: { value: land.depthTexture },
    uNearFar: { value: new THREE.Vector2(camera.near, camera.far) },
    uTan: { value: new THREE.Vector2() },
    uTexel: { value: new THREE.Vector2() },
  };

  const aoMat = mat(
    { ...view },
    /* glsl */ `
    varying vec2 vUv;
    uniform vec2 uTan;
    uniform vec2 uTexel;
    ${depthGLSL}
    vec3 at(vec2 uv) { float z = linDepth(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
    void main() {
      vec3 p = at(vUv);
      if (-p.z > 160.0) { gl_FragColor = vec4(1.0); return; }
      vec2 e = uTexel;
      vec3 l = p - at(vUv - vec2(e.x, 0.0)), r = at(vUv + vec2(e.x, 0.0)) - p;
      vec3 d = p - at(vUv - vec2(0.0, e.y)), u = at(vUv + vec2(0.0, e.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float a0 = ign(gl_FragCoord.xy) * 6.2831853;
      float R = 1.5;
      float rad = clamp(R / (-p.z * uTan.y) * 0.5, 3.0 * e.y, 0.12);
      float occ = 0.0;
      for (int i = 0; i < 10; i++) {
        float k = (float(i) + 0.5) / 10.0;
        float a = a0 + float(i) * 2.39996;
        vec2 o = vec2(cos(a), sin(a)) * sqrt(k) * rad;
        o.x *= uTan.y / uTan.x;
        vec3 v = at(vUv + o) - p;
        float vv = dot(v, v);
        occ += max(dot(v, n) - 0.02 + p.z * 0.0012, 0.0) / (vv + 0.06) * (1.0 - smoothstep(0.0, R * R * 2.5, vv));
      }
      float ao = max(1.0 - occ * 0.17, 0.0);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(70.0, 160.0, -p.z)), 0.0, 0.0, 1.0);
    }`,
  );
  const aoBlur = mat(
    { ...view, tAo: { value: null } },
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tAo;
    uniform vec2 uTexel;
    ${depthGLSL}
    void main() {
      float z = linDepth(vUv), s = 0.0, w = 0.0;
      for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) {
        vec2 uv = vUv + (vec2(x, y) + 0.5) * uTexel;
        float k = max(0.0, 1.0 - abs(linDepth(uv) - z) / (0.4 + z * 0.03)) + 1e-3;
        s += texture2D(tAo, uv).r * k; w += k;
      }
      gl_FragColor = vec4(s / w, 0.0, 0.0, 1.0);
    }`,
  );
  const combine = mat(
    { tLand: { value: land.texture }, tAo: { value: aoRT[1].texture }, uAo: aoUniform },
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tLand;
    uniform sampler2D tAo;
    uniform float uAo;
    void main() {
      vec3 c = texture2D(tLand, vUv).rgb;
      if (uAo > 0.5) c *= texture2D(tAo, vUv).r;
      gl_FragColor = vec4(c, 1.0);
    }`,
  );

  // Wide 13-tap downsample and tent upsample: soft glow without flicker or a hard threshold.
  const down = mat(
    { tA: { value: null }, uT: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tA;
    uniform vec2 uT;
    uniform float uFirst;
    vec3 s(float x, float y) { vec3 c = texture2D(tA, vUv + vec2(x, y) * uT).rgb; return clamp(c, vec3(0.0), vec3(40.0)); }
    float k(vec3 c) { return uFirst > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
    void main() {
      vec3 a = (s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 0.25;
      vec3 b = (s(-2.0, -2.0) + s(0.0, -2.0) + s(-2.0, 0.0) + s(0.0, 0.0)) * 0.25;
      vec3 c = (s(2.0, -2.0) + s(0.0, -2.0) + s(2.0, 0.0) + s(0.0, 0.0)) * 0.25;
      vec3 d = (s(-2.0, 2.0) + s(0.0, 2.0) + s(-2.0, 0.0) + s(0.0, 0.0)) * 0.25;
      vec3 e = (s(2.0, 2.0) + s(0.0, 2.0) + s(2.0, 0.0) + s(0.0, 0.0)) * 0.25;
      float wa = k(a) * 0.5, wb = k(b) * 0.125, wc = k(c) * 0.125, wd = k(d) * 0.125, we = k(e) * 0.125;
      gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.0);
    }`,
  );
  const upMat = mat(
    { tA: { value: null }, uT: { value: new THREE.Vector2() }, uK: { value: 1 } },
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tA;
    uniform vec2 uT;
    uniform float uK;
    vec3 s(float x, float y) { return texture2D(tA, vUv + vec2(x, y) * uT).rgb; }
    void main() {
      vec3 c = s(0.0, 0.0) * 4.0 + (s(1.0, 0.0) + s(-1.0, 0.0) + s(0.0, 1.0) + s(0.0, -1.0)) * 2.0 + s(1.0, 1.0) + s(-1.0, 1.0) + s(1.0, -1.0) + s(-1.0, -1.0);
      gl_FragColor = vec4(c / 16.0 * uK, uK);
    }`,
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
  );
  // Shafts: bright sky smeared away from the sun; anything in front of the sky casts shade.
  const raysMat = mat(
    { ...view, tA: { value: mips[1].texture }, uSun: { value: new THREE.Vector3() } },
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tA;
    uniform vec3 uSun;
    ${depthGLSL}
    void main() {
      vec2 d = (uSun.xy - vUv) * 0.75 / 20.0;
      vec2 uv = vUv + d * ign(gl_FragCoord.xy);
      vec3 c = vec3(0.0); float w = 1.0, s = 0.0;
      for (int i = 0; i < 20; i++) {
        vec2 q = clamp(uv, 0.002, 0.998);
        float open = step(0.99999, textureLod(tDepth, q, 0.0).r);
        c += min(texture2D(tA, q).rgb, vec3(3.0)) * open * w; s += w; w *= 0.94; uv += d;
      }
      gl_FragColor = vec4(c / s * uSun.z, 1.0);
    }`,
  );

  const size = new THREE.Vector2(1, 1);
  const sun = new THREE.Vector3();
  const setT = (m, rt) => m.uniforms.uT.value.set(1 / rt.width, 1 / rt.height);

  let plain = false;
  return {
    /** For devices that stay slow: no contact shading or light shafts, everything else as before. */
    simplify() {
      plain = true;
      aoUniform.value = 0;
    },
    land,
    frame,
    view,
    bloom: mips[0],
    rays,
    size,
    setSize(w, h) {
      size.set(w, h);
      land.setSize(w, h);
      frame.setSize(w, h);
      const hw = Math.max(1, w >> 1);
      const hh = Math.max(1, h >> 1);
      aoRT.forEach((t) => t.setSize(hw, hh));
      mips.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
      rays.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      view.uTexel.value.set(1 / hw, 1 / hh);
    },
    render(scene, water) {
      const auto = renderer.autoClear;
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      view.uTan.value.set(tan * camera.aspect, tan);
      view.uNearFar.value.set(camera.near, camera.far);
      renderer.setRenderTarget(land);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.autoClear = false;
      if (quality.ao && !plain) {
        pass(aoMat, aoRT[0]);
        aoBlur.uniforms.tAo.value = aoRT[0].texture;
        pass(aoBlur, aoRT[1]);
      }
      pass(combine, frame);
      renderer.setRenderTarget(frame);
      renderer.render(water, camera);

      let src = frame;
      mips.forEach((m, i) => {
        down.uniforms.tA.value = src.texture;
        down.uniforms.uFirst.value = i === 0 ? 1 : 0;
        setT(down, src);
        pass(down, m);
        src = m;
      });
      // Before the glow is folded back up, level 1 is still a clean small copy of the frame.
      sun.copy(sky.uniforms.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
      const facing = sky.uniforms.uSunDir.value.dot(camera.getWorldDirection(raysMat.dir ??= new THREE.Vector3()));
      const off = Math.max(Math.abs(sun.x), Math.abs(sun.y));
      const strength = facing > 0 && quality.rays && !plain ? 1 - THREE.MathUtils.smoothstep(off, 0.9, 2.2) : 0;
      raysMat.uniforms.uSun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, strength);
      if (strength > 0) pass(raysMat, rays);
      else {
        renderer.setRenderTarget(rays);
        renderer.clear();
      }
      for (let i = LEVELS - 2; i >= 0; i--) {
        upMat.uniforms.tA.value = mips[i + 1].texture;
        upMat.uniforms.uK.value = 0.62;
        setT(upMat, mips[i + 1]);
        pass(upMat, mips[i]);
      }
      renderer.autoClear = auto;
      renderer.setRenderTarget(null);
      return frame.texture;
    },
  };
}

export { depthGLSL, skyGLSL, airGLSL };
