import * as THREE from 'three';
import { retry, toHalf } from './net.js';

/**
 * Chapter skies. Each one is a panorama rendered offline (tools/sky): physical atmosphere and
 * ray-marched clouds, for the runtime price of a texture read. This module cross-fades between
 * neighbouring chapters, keeps sun, ambient and haze colours in step, and relights the scene from
 * the same picture, so land, water and sky always agree.
 */
export const SKY_IDS = ['nanded', 'pune', 'mumbai', 'hyderabad', 'ocean'];

export const skyGLSL = /* glsl */ `
uniform sampler2D uSkyA;
uniform sampler2D uSkyB;
uniform float uSkyMix;
uniform vec2 uSkyLod;
vec3 skyDecode(vec3 e) { e *= e; return e / (1.004 - e); }
vec2 skyUv(vec3 d) {
  float phi = atan(d.x, -d.z);
  return vec2(0.5 + (phi + 0.6 * sin(phi)) / 6.2831853, clamp(pow(max(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.0), 0.6667), 0.001, 0.999));
}
vec3 skyColor(vec3 d, float lod) {
  vec2 uv = skyUv(d);
  vec3 c = vec3(0.0);
  if (uSkyMix < 1.0) c += skyDecode(textureLod(uSkyA, uv, max(lod - uSkyLod.x, 0.0)).rgb) * (1.0 - uSkyMix);
  if (uSkyMix > 0.0) c += skyDecode(textureLod(uSkyB, uv, max(lod - uSkyLod.y, 0.0)).rgb) * uSkyMix;
  return c;
}
`;

// Aerial perspective: height-dependent haze that takes the colour of the horizon behind it, so
// distant hills dissolve into the sky instead of into a flat fog colour.
export const airGLSL = /* glsl */ `
uniform sampler2D uHorizonTex;
uniform vec2 uAir;
vec3 horizonColor(vec3 ray) { return texture2D(uHorizonTex, vec2(atan(ray.x, -ray.z) / 6.2831853 + 0.5, 0.5)).rgb; }
vec3 airAmount(vec3 ray) {
  float d = length(ray);
  float k = ray.y / uAir.y;
  float h = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k;
  float od = uAir.x * max(d - 12.0, 0.0) * h * exp(-cameraPosition.y / uAir.y);
  return 1.0 - exp(-od * vec3(0.78, 1.0, 1.3));
}
vec3 applyAir(vec3 col, vec3 ray) {
  // Hills stand in front of sky that is bluer and deeper than the horizon line, so their haze is too;
  // and it never quite closes, or they turn into paper cut-outs.
  float up = smoothstep(0.015, 0.2, ray.y / max(length(ray), 1e-3));
  return mix(col, horizonColor(ray) * mix(vec3(1.0), vec3(0.52, 0.68, 0.88), up), min(airAmount(ray), mix(1.0, 0.8, up)));
}
`;

export async function createSky(renderer, { small = false } = {}) {
  const meta = await retry(async () => {
    const r = await fetch('./sky/sky.json');
    if (!r.ok) throw new Error(`sky.json ${r.status}`);
    return r.json();
  });
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();
  const load = async (id, tiny) => {
    const t = await retry(() => loader.loadAsync(`./sky/${id}${tiny ? '-s' : small ? '-m' : ''}.webp`));
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = aniso;
    t.userData.lod = tiny ? 2 : small ? 1 : 0;
    return t;
  };

  // Small versions first so the river can start; the sharp ones replace them as they arrive.
  const maps = await Promise.all(SKY_IDS.map((id) => load(id, true)));
  let sharpFrom = 0;
  async function sharpen() {
    for (const i of [0, 1, 2, 3, 4]) {
      const t = await load(SKY_IDS[i], false);
      renderer.initTexture(t);
      maps[i].dispose();
      maps[i] = t;
      sharpFrom++;
    }
  }

  const horizonData = new Float32Array(32 * 4);
  const horizonHalf = toHalf(horizonData);
  const horizonTex = new THREE.DataTexture(horizonHalf, 32, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  horizonTex.wrapS = THREE.RepeatWrapping;
  horizonTex.minFilter = horizonTex.magFilter = THREE.LinearFilter;

  const uniforms = {
    uSkyA: { value: maps[0] },
    uSkyB: { value: maps[1] },
    uSkyMix: { value: 0 },
    uSkyLod: { value: new THREE.Vector2() },
    uHorizonTex: { value: horizonTex },
    uAir: { value: new THREE.Vector2(0.0012, 120) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uSkyAmbient: { value: new THREE.Color() },
    uSunDisc: { value: 0 },
  };

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0);
          gl_Position.z = gl_Position.w * 0.9999999;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunDisc;
        varying vec3 vDir;
        ${skyGLSL}
        ${airGLSL}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyColor(d, 0.0);
          c = mix(c, horizonColor(d), 1.0 - smoothstep(-0.004, 0.012, d.y));
          float a = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
          c += uSunColor * uSunDisc * ((1.0 - smoothstep(0.0052, 0.0078, a)) * 7.0 + exp(-a * 55.0) * 0.32 + exp(-a * 11.0) * 0.05);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;

  /* ---------- Image-based light from the same sky ---------- */

  const envScene = new THREE.Scene();
  const envMesh = new THREE.Mesh(
    new THREE.SphereGeometry(5, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uGround: { value: new THREE.Color() } },
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uGround;
        varying vec3 vDir;
        ${skyGLSL}
        void main() {
          vec3 d = normalize(vDir);
          // Clamped so a bright cloud edge never turns into a speckle on a wall.
          vec3 c = min(skyColor(vec3(d.x, max(d.y, 0.0), d.z), 4.0), vec3(3.0));
          gl_FragColor = vec4(mix(c, uGround, 1.0 - smoothstep(-0.12, 0.02, d.y)), 1.0);
        }`,
    }),
  );
  envScene.add(envMesh);
  const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 20, cube);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let env = null;
  let envAt = -1;

  const A = {};
  const parse = (id) => {
    const m = meta[id];
    return (A[id] ??= { sun: new THREE.Color(...m.sun), dir: new THREE.Vector3(...m.sunDir), sky: new THREE.Color(...m.sky), hor: m.horizon });
  };
  const smooth = (a, b, v) => {
    const x = Math.min(Math.max((v - a) / (b - a), 0), 1);
    return x * x * (3 - 2 * x);
  };

  return {
    uniforms,
    mesh,
    sharpen,
    get sharp() {
      return sharpFrom;
    },
    /** `pos` runs 0..4 through the chapters; whole numbers sit exactly on a chapter's sky. */
    set(pos, scene) {
      const i = Math.min(Math.floor(pos), SKY_IDS.length - 2);
      const f = smooth(0.28, 0.8, pos - i);
      const a = parse(SKY_IDS[i]);
      const b = parse(SKY_IDS[i + 1]);
      uniforms.uSkyA.value = maps[i];
      uniforms.uSkyB.value = maps[i + 1];
      uniforms.uSkyLod.value.set(maps[i].userData.lod, maps[i + 1].userData.lod);
      uniforms.uSkyMix.value = f;
      uniforms.uSunColor.value.copy(a.sun).lerp(b.sun, f);
      uniforms.uSunDir.value.copy(a.dir).lerp(b.dir, f).normalize();
      uniforms.uSkyAmbient.value.copy(a.sky).lerp(b.sky, f);
      uniforms.uSunDisc.value = 1;
      for (let k = 0; k < 32; k++) for (let c = 0; c < 3; c++) horizonData[k * 4 + c] = a.hor[k][c] + (b.hor[k][c] - a.hor[k][c]) * f;
      toHalf(horizonData, horizonHalf);
      horizonTex.needsUpdate = true;

      const key = i + f;
      if (Math.abs(key - envAt) > 0.05 || (key !== envAt && (f === 0 || f === 1))) {
        envAt = key;
        const g = envMesh.material.uniforms.uGround.value;
        const lift = Math.max(uniforms.uSunDir.value.y, 0) / Math.PI;
        g.copy(uniforms.uSunColor.value).multiplyScalar(lift).add(uniforms.uSkyAmbient.value);
        g.multiply(new THREE.Color(0.13, 0.13, 0.07));
        cubeCam.update(renderer, envScene);
        env = pmrem.fromCubemap(cube.texture, env ?? undefined);
        scene.environment = env.texture;
      }
    },
  };
}
