import * as THREE from 'three';
import { fbm2, rng } from '../lib/jsnoise.js';
import { BOUNDS, heightAt, slopeAt, riverX, halfWidth, progressAt, moodAt, paintShade } from './land.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import { buildTree, leafTexture, barkTexture, TREE_KINDS } from './trees.js';
import { createPool } from './scatter.js';
import { bakeImpostors, createImpostors } from './impostors.js';

/** Low-detail stand-ins drawn only into shadow maps; shadow cameras must enable this layer. */
export const SHADOW_PROXY_LAYER = 1;

const ss = THREE.MathUtils.smoothstep;

// What grows where: neem and mango everywhere, banyan by the water, gulmohar and trumpet trees as
// accents rather than confetti, ashoka near the towns, coconut palms thickening towards the coast.
function speciesFor(t, d, r, town) {
  const palm = 0.02 + 0.5 * ss(t, 0.66, 0.9);
  if (r < palm) return 'palm';
  r = (r - palm) / (1 - palm);
  if (r < 0.018) return 'blossom';
  if (r < 0.05) return 'gulmohar';
  if (r < 0.075 + (d < 22 ? 0.2 : 0.1)) return 'banyan';
  // Ashoka is planted by people, in rows and gardens, so it keeps close to the towns.
  if (town && d > 11 && r < 0.36) return 'ashoka';
  if (r > 0.86) return 'babul';
  return r > 0.5 ? 'neem' : 'leafy';
}

const windGLSL = /* glsl */ `
vec3 ip = instanceMatrix[3].xyz;
float bend = pow(max(position.y - 0.8, 0.0), 2.0) * 0.003;
float gust = sin(uTime * 1.1 + ip.x * 0.13 + ip.z * 0.09) + 0.5 * sin(uTime * 2.3 + ip.z * 0.21);
transformed.x += gust * bend;
transformed.z += cos(uTime * 0.9 + ip.z * 0.17) * bend * 0.7;
#ifdef LEAF
  float flutter = 0.03;
  transformed += vec3(sin(uTime * 5.5 + position.x * 7.0 + ip.x), 0.5 * sin(uTime * 4.0 + position.z * 6.0), cos(uTime * 4.8 + position.z * 7.5 + ip.z)) * flutter;
#endif
vCamD = distance(cameraPosition.xz, ip.xz);
`;

function plantMaterial(shared, near, { leaf = false, ...params }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true, ...params });
  if (leaf) m.defines = { LEAF: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uNear: { value: near } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vCamD;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${windGLSL}`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir, uSunColor; uniform float uNear; varying float vCamD;
        float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`,
      )
      // Hands over to the billboard with a stipple; the two patterns are exact complements.
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'if (ign(gl_FragCoord.xy) <= smoothstep(uNear - 1.4, uNear, vCamD)) discard;\nvec4 diffuseColor = vec4(diffuse, opacity);');
    if (!leaf) return;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <alphatest_fragment>',
        `float cover = clamp((diffuseColor.a - 0.42) / max(fwidth(diffuseColor.a), 0.05) + 0.5, 0.0, 1.0);
        if (cover < 0.05) discard;
        diffuseColor.a = cover;`,
      )
      // Cards carry the crown's rounded normals on both faces and never turn away from the eye.
      .replace(
        '#include <normal_fragment_begin>',
        `vec3 normal = normalize(vNormal);
        vec3 leafV = normalize(vViewPosition);
        normal = normalize(normal + leafV * max(0.2 - dot(normal, leafV), 0.0));
        vec3 nonPerturbedNormal = normal;`,
      )
      .replace(
        '#include <aomap_fragment>',
        `vec3 sunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
        float back = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
        reflectedLight.directDiffuse *= 1.0 + back * 1.4;
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * (0.04 + back * 0.14);
        reflectedLight.directSpecular *= 0.15;
        reflectedLight.indirectSpecular *= 0.3;
        #ifdef USE_COLOR
          reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vColor.r;
        #endif`,
      );
  };
  m.customProgramCacheKey = () => (leaf ? 'plant-leaf' : 'plant');
  return m;
}

function scatterPoints(count, random, accept) {
  const out = [];
  let guard = count * 60;
  while (out.length < count && guard-- > 0) {
    const x = BOUNDS.x0 + 4 + random() * (BOUNDS.x1 - BOUNDS.x0 - 8);
    const z = BOUNDS.z1 + 4 + random() * (BOUNDS.z0 - BOUNDS.z1 - 8);
    const it = accept(x, z);
    if (it) out.push(it);
  }
  return out;
}

function spacing(cell) {
  const grid = new Map();
  const key = (i, k) => i * 4096 + k;
  return {
    free(x, z, r) {
      const cx = Math.floor(x / cell);
      const cz = Math.floor(z / cell);
      const n = Math.ceil(r / cell);
      for (let i = -n; i <= n; i++)
        for (let k = -n; k <= n; k++)
          for (const [px, pz] of grid.get(key(cx + i, cz + k)) ?? []) if ((px - x) ** 2 + (pz - z) ** 2 < r * r) return false;
      return true;
    },
    add(x, z) {
      const k = key(Math.floor(x / cell), Math.floor(z / cell));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([x, z]);
    },
  };
}

export function createForest(renderer, shared, tex, quality, { avoid = [], sight = [] } = {}) {
  const group = new THREE.Group();
  const random = rng(7);
  const mood = {};
  const blocked = (x, z, pad = 0) => avoid.some(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 < (r + pad) ** 2);
  // Keep the line of sight from the river to each landmark clear on the approach.
  const hides = (x, z) => sight.some((s) => z > s.z && z < s.z + 165 && (x - riverX(z)) * s.side > 0 && Math.abs(x - riverX(z)) < 34);

  const tintFor = (t, kind) => {
    moodAt(t, mood);
    const v = 0.76 + random() * 0.5;
    const warm = (random() - 0.42) * 0.3;
    const k = kind === 'gulmohar' || kind === 'blossom' ? 0 : 0.5;
    const c = mood.tree;
    const l = 1 / Math.max(c.g, 1e-3);
    return [v * (1 + (c.r * l - 1) * k * 0.6 + warm), v, v * (1 + (c.b * l - 1) * k * 0.35 - warm)];
  };

  const grove = (x, z) => fbm2(x * 0.0135 + 40, z * 0.0135, 4);
  const place = spacing(8);
  const trees = scatterPoints(quality.name === 'low' ? 1900 : 3000, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z) * 1.25;
    if (h < 0.75 || h > 34 || d < 3.4 || slopeAt(x, z) > 0.62 || blocked(x, z) || hides(x, z)) return null;
    const t = progressAt(z);
    const g = grove(x, z);
    // Woods with real edges and open meadows between them; denser away from the water and up slopes.
    const wood = ss(g + Math.min(d, 90) * 0.0022 + h * 0.006, 0.02, 0.34);
    if (random() > 0.05 + 0.95 * wood) return null;
    if (z > -30 && d < 12) return null;
    if (!place.free(x, z, 4.3 + (1 - wood) * 7 + random() * 2.5)) return null;
    place.add(x, z);
    const kind = speciesFor(t, d, random(), avoid.some(([ax, az]) => Math.hypot(x - ax, z - az) < 62));
    const scale = (kind === 'banyan' ? 0.85 : kind === 'babul' ? 0.7 : 0.66) + random() * (kind === 'babul' ? 0.4 : 0.8);
    return { x, z, y: h - 0.15, t, kind, variant: random() < 0.5 ? 0 : 1, scale, tall: 0.84 + random() * 0.36, yaw: random() * 6.283 };
  });
  const bushes = scatterPoints(quality.name === 'low' ? 1500 : 3200, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z) * 1.25;
    if (h < 0.7 || h > 30 || d < 1.2 || slopeAt(x, z) > 0.75 || blocked(x, z, -1)) return null;
    const g = grove(x + 9, z - 4);
    if (random() > 0.04 + 0.7 * ss(g, -0.06, 0.12) * (1 - ss(g, 0.3, 0.5) * 0.5) + (slopeAt(x, z) > 0.35 ? 0.4 : 0)) return null;
    const scale = 0.45 + random() ** 2 * 1.35;
    if (hides(x, z) && scale > 0.8) return null;
    return { x, z, y: h - 0.12, t: progressAt(z), kind: 'bush', variant: Math.floor(random() * 3), scale, tall: 0.7 + random() * 0.5, yaw: random() * 6.283 };
  });

  for (const it of trees) paintShade(it.x, it.z, (it.kind === 'ashoka' ? 2 : it.kind === 'palm' ? 2.6 : it.kind === 'banyan' ? 6.5 : 4.6) * it.scale, { dark: it.kind === 'palm' ? 0.25 : 0.5, litter: it.kind === 'palm' ? 0.2 : 0.85 });
  for (const it of bushes) paintShade(it.x, it.z, 1.9 * it.scale, { dark: 0.35, litter: 0.5 });

  /* ---------- Trees and scrub: geometry near, billboards far ---------- */

  const near = quality.near;
  const bark = barkTexture();
  const barkMat = plantMaterial(shared, near, { map: bark, color: '#a08f7c' });
  const palmBark = plantMaterial(shared, near, { map: bark, color: '#a89e90' });
  const all = [...trees, ...bushes];
  const defs = [];
  for (const kind of TREE_KINDS) for (const variant of kind === 'bush' || kind === 'leafy' ? [0, 1, 2] : [0, 1]) defs.push({ kind, variant, geo: buildTree(kind, 101 + TREE_KINDS.indexOf(kind) * 17 + variant * 5), map: leafTexture(kind) });

  const mean = { blossom: '#a9868f', gulmohar: '#8a4a2a' };
  const atlas = bakeImpostors(
    renderer,
    defs.map((d) => ({ geo: d.geo, map: d.map, barkTint: new THREE.Color('#6a5a4a'), mean: new THREE.Color(mean[d.kind] ?? '#55632c').convertLinearToSRGB() })),
    quality.atlas,
  );
  all.forEach((it) => {
    it.row = defs.findIndex((d) => d.kind === it.kind && d.variant === it.variant);
    it.tint = tintFor(it.t, it.kind);
  });

  const pools = [];
  const leafMats = {};
  for (const d of defs) {
    const items = all.filter((it) => it.row === defs.indexOf(d));
    if (!items.length) continue;
    const leaf = (leafMats[d.kind] ??= plantMaterial(shared, near, { leaf: true, map: d.map, side: THREE.DoubleSide, alphaToCoverage: quality.msaa > 0, alphaTest: 0.42 }));
    const wood = d.kind === 'palm' ? palmBark : barkMat;
    const pool = createPool(
      [
        { geometry: d.geo.leaves, material: leaf, tinted: true },
        { geometry: d.geo.bark, material: wood },
      ],
      items,
      { range: near + 2, capacity: 220 },
    );
    // Shadows reach further than the detailed trees do, using light stand-ins.
    const shadow = createPool(
      [
        { geometry: d.geo.leavesProxy, material: leaf, shadowOnly: true, layer: SHADOW_PROXY_LAYER },
        { geometry: d.geo.barkProxy, material: wood, shadowOnly: true, layer: SHADOW_PROXY_LAYER },
      ],
      items.filter((it) => it.kind !== 'bush' || it.scale > 0.7).map((it) => ({ ...it })),
      { range: d.kind === 'bush' ? 60 : 150, capacity: 420 },
    );
    pools.push(pool, shadow);
    group.add(...pool.meshes, ...shadow.meshes);
  }
  const impostors = createImpostors(shared, atlas, all, near);
  group.add(impostors);

  /* ---------- Rocks ---------- */

  const rocks = scatterPoints(quality.small ? 1500 : 2300, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z);
    const t = progressAt(z);
    if (h > 34 || blocked(x, z)) return null;
    const rapids = Math.exp(-(((t - 0.54) / 0.05) ** 2));
    const coast = ss(t, 0.83, 0.9);
    const slope = slopeAt(x, z);
    const patch = ss(fbm2(x * 0.028 + 70, z * 0.028 - 12, 3), 0.12, 0.4);
    const bank = Math.exp(-(d * d) / 3) * (0.95 + rapids);
    const chance = (d < -1.4 ? rapids * 0.25 : bank) + (d > 3 ? patch * 0.3 + (slope > 0.4 ? 0.5 : 0) + coast * 0.2 + 0.01 : 0);
    if (random() > chance) return null;
    // Leave the middle of the channel open for the boat.
    if (d < -1.4 && Math.abs(x - riverX(z)) < 4.5) return null;
    const r = random();
    const scale = (r < 0.05 ? 1.4 + random() * 1.5 : r < 0.25 ? 0.5 + random() * 0.6 : 0.09 + random() * 0.3) * (d < 0 ? 0.8 : 1);
    return { x, z, y: h - scale * (0.44 + slope * 0.5), t, scale, yaw: random() * 6.283, tilt: (random() - 0.5) * 0.35, roll: (random() - 0.5) * 0.35, tall: 0.85 + random() * 0.6 };
  });
  rocks.forEach((it) => {
    moodAt(it.t, mood);
    const v = 1.9 * (0.8 + random() * 0.3);
    it.tint = [mood.rock.r * v, mood.rock.g * v, mood.rock.b * v];
    if (it.scale > 0.5) paintShade(it.x, it.z, it.scale * 1.7, { dark: 0.4, litter: 0.2 });
  });
  const rockMat = rockMaterial(tex);
  [1, 5, 9, 14].forEach((seed, k, seeds) => {
    const items = rocks.filter((_, i) => i % seeds.length === k);
    const hi = rockGeometry(seed, 3);
    const lo = rockGeometry(seed, 2);
    for (const [geometry, nearD, range] of [[hi, 0, 62], [lo, 62, 260]]) {
      const pool = createPool([{ geometry, material: rockMat, tinted: true }], items.map((it) => ({ ...it })), { near: nearD, range, capacity: 400 });
      pools.push(pool);
      group.add(...pool.meshes);
    }
    const sh = createPool([{ geometry: lo, material: rockMat, shadowOnly: true, layer: SHADOW_PROXY_LAYER }], items.filter((it) => it.scale > 0.4), { range: 110, capacity: 200 });
    pools.push(sh);
    group.add(...sh.meshes);
  });

  let lastX = 1e9;
  let lastZ = 1e9;
  group.userData.update = (x, z) => {
    if (Math.hypot(x - lastX, z - lastZ) < 1.5) return;
    lastX = x;
    lastZ = z;
    pools.forEach((p) => p.update(x, z));
    impostors.userData.update(z);
  };
  group.userData.stats = { trees: trees.length, bushes: bushes.length, rocks: rocks.length };
  return group;
}
