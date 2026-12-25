import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';
import { heightGLSL, paletteGLSL } from './land.js';
import { groundColorGLSL } from './terrain.js';

/**
 * Two rings of tufts that wrap around a point ahead of the camera: fine ones close by, broader ones
 * further out. Height, colour and growth are read from the same maps as the ground, so nothing is
 * stored per blade and the outer edge dissolves into the terrain. By the water it grows into reeds.
 */
function ring(shared, { count, size, blades, scale, inner, seed }) {
  const random = rng(seed);
  const pos = [];
  const side = [];
  const index = [];
  for (let b = 0; b < blades; b++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 0.16 * scale;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const yaw = random() * Math.PI * 2;
    const tall = 0.65 + random() * 0.5;
    const lean = 0.25 + random() * 0.55;
    const i0 = pos.length / 3;
    // xy holds the root, z the height along the blade; `side` holds width direction, height and lean.
    for (const [w, y] of [[-0.5, 0], [0.5, 0], [-0.85, 0.45], [0.85, 0.45], [-0.6, 0.76], [0.6, 0.76], [0, 1]]) {
      pos.push(x, y, z);
      side.push(Math.cos(yaw) * w, Math.sin(yaw) * w, tall, lean);
    }
    index.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 4, i0 + 3, i0 + 5, i0 + 4, i0 + 4, i0 + 5, i0 + 6);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 4));
  g.setIndex(index);
  const n = Math.ceil(Math.sqrt(count));
  const data = new Float32Array(n * n * 4);
  // Shuffled, so drawing fewer thins the whole field evenly instead of cutting a corner off it.
  const order = Array.from({ length: n * n }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let k = 0; k < n * n; k++) {
    data[k * 4] = ((order[k] % n) + random()) * (size / n);
    data[k * 4 + 1] = (Math.floor(order[k] / n) + random()) * (size / n);
    data[k * 4 + 2] = random();
    data[k * 4 + 3] = random();
  }
  g.setAttribute('aTuft', new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = n * n;

  const uniforms = { uCenter: { value: new THREE.Vector2() }, uSize: { value: size }, uInner: { value: inner }, uScale: { value: scale } };
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uCenter;
        uniform float uSize, uTime, uInner, uScale;
        attribute vec4 aSide;
        attribute vec4 aTuft;
        varying vec3 vBlade;
        varying float vTip;
        varying float vShade;
        ${heightGLSL}
        ${paletteGLSL}
        ${groundColorGLSL}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 w = aTuft.xy + uSize * floor((uCenter - aTuft.xy) / uSize + 0.5);
        // Tufts outside the picture stop here, before any of the map lookups below.
        vec4 seen = projectionMatrix * viewMatrix * vec4(w.x, 1.0, w.y, 1.0);
        bool off = seen.w < -1.5 || abs(seen.x) > seen.w * 1.06 + 2.5;
        float ground = 0.0, hx = 0.0, hz = 0.0;
        vec4 T = vec4(0.0), S = vec4(1.0, 0.0, 0.0, 0.0);
        vec2 wild = vec2(0.0);
        if (!off) {
          ground = landHeight(w);
          hx = landHeight(w + vec2(1.0, 0.0)) - landHeight(w - vec2(1.0, 0.0));
          hz = landHeight(w + vec2(0.0, 1.0)) - landHeight(w - vec2(0.0, 1.0));
          T = turf(w, ground);
          S = landShade(w);
          wild = vec2(nz(w * 0.031 + 0.2).g, nz(w * 0.011 + 0.6).r);
        }
        float slope = length(vec2(hx, hz)) * 0.5;
        float reed = smoothstep(0.54, 0.8, wild.y + (aTuft.z - 0.5) * 0.12) * smoothstep(0.12, 0.3, ground) * (1.0 - smoothstep(0.75, 1.15, ground)) * smoothstep(80.0, 940.0, 1000.0 + w.y);
        float grow = max(smoothstep(0.35, 0.75, T.a), reed) * (1.0 - smoothstep(0.55, 0.8, slope)) * (1.0 - S.b) * (1.0 - S.g * 0.65);
        float edge = length(w - uCenter) / (uSize * 0.5);
        grow *= 1.0 - smoothstep(0.72, 0.98, edge + (aTuft.z - 0.5) * 0.3);
        float camD = distance(w, cameraPosition.xz);
        grow *= smoothstep(uInner - 6.0, uInner + 4.0, camD + aTuft.w * 5.0 + 1.0);
        float H = mix(0.16, 0.52, wild.x * wild.x) * (0.7 + 0.6 * aTuft.w) * mix(1.0, 1.25, step(1.5, uScale));
        H = mix(H, 0.55 + wild.x * 0.95 + aTuft.w * 0.75, reed) * smoothstep(0.0, 0.5, grow);
        if (H < 0.07) H = 0.0;
        vec3 objectNormal = normalize(vec3(-hx * 0.5 + aSide.y * 0.35, 1.0, -hz * 0.5 - aSide.x * 0.35));`,
      )
      .replace(
        '#include <begin_vertex>',
        `float a = aTuft.z * 6.2831853;
        mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
        float y = position.y;
        float plume = step(0.62, aTuft.w) * step(0.4, reed);
        float wide = mix(mix(0.011, 0.015, reed), 0.023, plume * smoothstep(0.3, 0.5, y) * (1.0 - smoothstep(0.93, 1.0, y))) * uScale * (0.8 + 0.5 * aTuft.w) + camD * 0.00042;
        wide *= smoothstep(0.0, 0.45, grow);
        vec2 root = turn * position.xz;
        vec2 across = turn * aSide.xy;
        vec2 fwd = vec2(-across.y, across.x);
        float tall = H * mix(aSide.z, aSide.z * (0.55 + 0.6 * fract(aSide.w * 7.0)), reed);
        float gust = nz(w * 0.012 - uTime * vec2(0.021, 0.034)).r;
        vec2 wind = vec2(0.45, 0.89) * (gust * gust * 0.75 + 0.05 * sin(uTime * 3.1 + a * 5.0 + w.x)) ;
        vec2 bend = (fwd * sign(aSide.x + 0.001) * aSide.w * mix(0.45, 0.62, reed) * (1.0 + plume * 0.5) + wind) * y * y * tall;
        vec3 transformed = vec3(w.x + root.x + bend.x, ground + dot(root, vec2(hx, hz)) * 0.5 - mix(0.04, 0.14, reed) + tall * y * (1.0 - 0.18 * dot(bend, bend) / max(tall * tall, 0.01)), w.y + root.y + bend.y);
        transformed.xz += across * wide * step(0.01, H);
        if (off || H < 0.01) transformed = vec3(0.0, -999.0, 0.0);
        vec3 tipC = mix(T.rgb * vec3(1.3, 1.22, 0.95), pal(2.0, w.y) * 1.25, smoothstep(0.45, 1.0, aTuft.w) * 0.6);
        vec3 rootC = T.rgb * 0.78;
        if (reed > 0.4) { tipC = mix(vec3(0.15, 0.19, 0.055), vec3(0.36, 0.3, 0.14), aTuft.w * aTuft.w); rootC = vec3(0.09, 0.115, 0.04);
          // Kans grass: silver plumes that catch the sun along Deccan rivers after the rains.
          if (aTuft.w > 0.62) tipC = mix(tipC, vec3(0.62, 0.54, 0.41), smoothstep(0.42, 0.8, y) * (0.72 + 0.28 * fract(aSide.w * 13.0))); }
        vBlade = mix(rootC, tipC, y * (1.0 - 0.25 * step(1.5, uScale)));
        vTip = y;
        vShade = S.r;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlade;\nvarying float vTip;\nvarying float vShade;\nuniform vec3 uSunColor;\nuniform vec3 uSunDir;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4(vBlade, opacity);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace(
        '#include <aomap_fragment>',
        `// Thin blades glow when the sun is behind them, and the thicket is dark at its feet.
        vec3 sunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
        float back = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
        reflectedLight.directDiffuse *= 1.0 + back * 1.6 * vTip;
        reflectedLight.directSpecular *= 0.25;
        reflectedLight.indirectSpecular *= 0.3;
        reflectedLight.indirectDiffuse *= vShade * mix(0.5, 1.25, vTip);`,
      );
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // Everything behind the lens is wasted, so the patch sits mostly in front of it.
  mesh.userData.update = (x, z) => uniforms.uCenter.value.set(x, z - size * 0.36);
  return mesh;
}

export function createGrass(shared, density) {
  const group = new THREE.Group();
  const near = ring(shared, { count: 52000 * density, size: 62, blades: 5, scale: 1, inner: 0, seed: 42 });
  const far = ring(shared, { count: 46000 * density, size: 170, blades: 3, scale: 2.6, inner: 40, seed: 43 });
  group.add(near, far);
  const full = [near, far].map((m) => m.geometry.instanceCount);
  let keep = 1;
  group.userData.thin = (k) => (keep = k);
  group.userData.update = (x, z) => {
    // Hardly anything grows by the sea, so hardly anything is sent.
    const coast = 1 - 0.65 * THREE.MathUtils.smoothstep(-z, 700, 900);
    group.children.forEach((m, i) => {
      m.geometry.instanceCount = Math.round(full[i] * keep * coast);
      m.userData.update(x, z);
    });
  };
  return group;
}
