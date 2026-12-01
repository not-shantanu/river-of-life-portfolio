import * as THREE from 'three';
import { fbm2, rng } from '../lib/jsnoise.js';
import { BOUNDS, heightAt, slopeAt, riverX, halfWidth, progressAt, moodAt } from './land.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import { buildTree, leafTexture, barkTexture, TREE_KINDS } from './trees.js';

/** Layer for low-detail stand-ins rendered only into shadow maps; shadow cameras must enable it. */
export const SHADOW_PROXY_LAYER = 1;

/* ---------- Placement ---------- */

// Indian trees along the whole river: mostly neem and mango, with banyan, ashoka columns and
// gulmohar, a few pink trumpet trees, and coconut palms growing more common towards the coast.
function speciesFor(t, r) {
  const palm = 0.1 + 0.2 * THREE.MathUtils.smoothstep(t, 0.6, 0.78);
  if (r < palm) return 'palm';
  if (r < palm + 0.05) return 'blossom';
  if (r < palm + 0.17) return 'gulmohar';
  if (r < palm + 0.27) return 'banyan';
  if (r < palm + 0.41) return 'ashoka';
  return 'leafy';
}

function scatter(count, random, accept) {
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = BOUNDS.x0 + 4 + random() * (BOUNDS.x1 - BOUNDS.x0 - 8);
    const z = BOUNDS.z1 + 4 + random() * (BOUNDS.z0 - BOUNDS.z1 - 30);
    const item = accept(x, z);
    if (item) out.push(item);
  }
  return out;
}

// Whole-tree sway that grows with height, plus leaf flutter on the leaf cards.
const windGLSL = /* glsl */ `
vec3 ip = instanceMatrix[3].xyz;
float bend = pow(max(position.y - 0.8, 0.0), 2.0) * 0.004;
float gust = sin(uTime * 1.1 + ip.x * 0.13 + ip.z * 0.09) + 0.5 * sin(uTime * 2.3 + ip.z * 0.21);
transformed.x += gust * bend;
transformed.z += cos(uTime * 0.9 + ip.z * 0.17) * bend * 0.7;
#ifdef LEAF_FLUTTER
  float flutter = smoothstep(1.5, 3.0, position.y) * 0.035;
  transformed += vec3(sin(uTime * 6.5 + position.x * 7.0 + ip.x), 0.5 * sin(uTime * 5.0 + position.z * 6.0), cos(uTime * 5.8 + position.z * 7.5 + ip.z)) * flutter;
#endif
`;

// Sunlight scattered through the leaves when the crown is between the camera and the sun.
const leafGLSL = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float back = pow(saturate(dot(-geometryViewDir, sunV)), 3.0);
  float thin = 0.5 + 0.5 * saturate(-dot(normal, sunV));
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * back * thin * 0.6 * RECIPROCAL_PI;
  // Thin cards seen edge-on against the sun catch a grazing GGX highlight that bleaches them.
  reflectedLight.directSpecular *= 0.2;
  reflectedLight.indirectSpecular *= 0.5;
}
`;

function windMaterial(shared, { leaf = false, ...params }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.02, ...params });
  if (leaf) m.defines = { LEAF_FLUTTER: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${windGLSL}`);
    if (!leaf) return;
    s.uniforms.uSunDir = shared.uSunDir;
    s.uniforms.uSunColor = shared.uSunColor;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;')
      // Leaf cards carry crown-shaped normals; keep them on both faces instead of flipping, but never
      // let them face away from the eye or the sky reflection's Fresnel turns the leaves white.
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        vec3 leafV = normalize(vViewPosition);
        normal = normalize(normal + leafV * max(0.2 - dot(normal, leafV), 0.0));`,
      )
      .replace('#include <lights_fragment_end>', leafGLSL);
  };
  m.customProgramCacheKey = () => (leaf ? 'wind-leaf' : 'wind');
  return m;
}

export function createFlora(shared, { avoid = [] } = {}) {
  const group = new THREE.Group();
  const random = rng(7);
  const mood = {};
  const blocked = (x, z) => avoid.some(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 < r * r);

  // Trees stand on their own, spread across the land with clear space around each one.
  const CELL = 10;
  const placed = new Map();
  const crowded = (x, z, r) => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const n = Math.ceil(r / CELL);
    for (let i = -n; i <= n; i++)
      for (let k = -n; k <= n; k++)
        for (const [px, pz] of placed.get(`${cx + i},${cz + k}`) ?? []) if ((px - x) ** 2 + (pz - z) ** 2 < r * r) return true;
    return false;
  };
  const trees = scatter(650, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z) * 1.3;
    if (h < 0.7 || h > 22 || d < 5.5 || slopeAt(x, z) > 0.55 || blocked(x, z)) return null;
    const t = progressAt(z);
    // Gentle groves and meadows, never thickets.
    const meadow = fbm2(x * 0.012 + 40, z * 0.012, 3);
    if (random() > 0.45 + 0.5 * THREE.MathUtils.smoothstep(meadow, 0.0, 0.5)) return null;
    if (crowded(x, z, 13 + random() * 9)) return null;
    // Keep the opening view open: only a few trees around the source and the house.
    const keep = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    if (Math.abs(keep) > 0.3 + 0.7 * THREE.MathUtils.smoothstep(t, 0.04, 0.13)) return null;
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    placed.set(key, [...(placed.get(key) ?? []), [x, z]]);
    return { x, z, h, t, kind: speciesFor(t, random()), variant: random() < 0.5 ? 0 : 1 };
  });

  const bark = barkTexture();
  const barkMat = windMaterial(shared, { map: bark, vertexColors: true, color: '#b8a690', roughness: 0.95 });
  const palmBark = windMaterial(shared, { map: bark, vertexColors: true, color: '#a0968a', roughness: 0.92 });
  const leafMats = Object.fromEntries(
    TREE_KINDS.map((kind) => [
      kind,
      windMaterial(shared, { leaf: true, map: leafTexture(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.78 }),
    ]),
  );

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  const tint = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  // Instances are banded along the river so the camera and each shadow cascade cull whole bands.
  const BAND = 100;
  for (const kind of TREE_KINDS) {
    for (const variant of [0, 1]) {
      const all = trees.filter((tr) => tr.kind === kind && tr.variant === variant);
      if (!all.length) continue;
      const geo = buildTree(kind, 101 + TREE_KINDS.indexOf(kind) * 17 + variant * 5);
      const bands = new Map();
      all.forEach((tr) => {
        const k = Math.floor(tr.z / BAND);
        if (!bands.has(k)) bands.set(k, []);
        bands.get(k).push(tr);
      });
      for (const list of bands.values()) {
        const leaves = new THREE.InstancedMesh(geo.leaves, leafMats[kind], list.length);
        const wood = new THREE.InstancedMesh(geo.bark, kind === 'palm' ? palmBark : barkMat, list.length);
        leaves.userData.tree = kind;
        list.forEach((tr, i) => {
          const scale = 0.72 + random() * 0.45;
          q.setFromAxisAngle(up, random() * Math.PI * 2);
          s.set(scale, scale * (0.9 + random() * 0.2), scale);
          m4.compose(new THREE.Vector3(tr.x, tr.h - 0.15, tr.z), q, s);
          leaves.setMatrixAt(i, m4);
          wood.setMatrixAt(i, m4);
          // Greens drift a little drier and warmer with the chapter; flowers just vary in tone.
          moodAt(tr.t, mood);
          tint.copy(mood.tree).multiplyScalar(1 / Math.max(mood.tree.r, mood.tree.g, mood.tree.b));
          color.copy(white).lerp(tint, kind === 'leafy' ? 0.22 : 0.05).offsetHSL((random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.12);
          leaves.setColorAt(i, color);
        });
        for (const mesh of [leaves, wood]) {
          mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          group.add(mesh);
        }
        for (const [proxyGeo, src] of [[geo.leavesProxy, leaves], [geo.barkProxy, wood]]) {
          const proxy = new THREE.InstancedMesh(proxyGeo, src.material, list.length);
          proxy.instanceMatrix = src.instanceMatrix;
          proxy.layers.set(SHADOW_PROXY_LAYER);
          proxy.castShadow = true;
          proxy.computeBoundingSphere();
          group.add(proxy);
        }
      }
    }
  }

  group.add(createRocks(shared, random, blocked));
  return group;
}

/* ---------- Rocks ---------- */

function createRocks(shared, random, blocked) {
  // Banks and rapids: stones along the waterline and in the shallows.
  const banks = scatter(420, random, (x, z) => {
    const t = progressAt(z);
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z);
    const rapids = Math.exp(-(((t - 0.54) / 0.05) ** 2));
    const boulders = THREE.MathUtils.smoothstep(t, 0.82, 0.9);
    const bank = Math.exp(-(d * d) / 6);
    const chance = bank * (0.25 + rapids * 0.8) + (d < -1 ? rapids * 0.6 : 0) + boulders * 0.35 * (h > 0.6 ? 1 : 0) + (slopeAt(x, z) > 0.5 ? 0.3 : 0);
    if (blocked(x, z) || random() > chance || h > 24) return null;
    const big = boulders > 0.5 && d > 4 && random() < 0.5;
    return { x, z, h, t, scale: big ? 1.6 + random() * 2.4 : 0.25 + random() * (d < 0 ? 0.9 : 0.6) };
  });

  // Out on the land: rocky patches of boulders and loose stones, more of them on slopes.
  const field = scatter(900, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z);
    if (d < 3 || h < 0.5 || h > 30 || blocked(x, z)) return null;
    const patch = THREE.MathUtils.smoothstep(fbm2(x * 0.028 + 70, z * 0.028 - 12, 3), 0.08, 0.4);
    const slope = slopeAt(x, z);
    if (random() > 0.03 + patch * 0.65 + (slope > 0.32 ? 0.22 : 0)) return null;
    const r = random();
    const scale = r < 0.1 ? 1.7 + random() * 2.3 : r < 0.42 ? 0.6 + random() * 0.8 : 0.18 + random() * 0.35;
    return { x, z, h, t: progressAt(z), scale, slope };
  });

  const shapes = [1, 5, 9, 14, 21];
  const geometries = shapes.map((seed) => rockGeometry(seed, 3));
  const proxies = shapes.map((seed) => rockGeometry(seed, 1));
  const material = rockMaterial();

  const group = new THREE.Group();
  const mood = {};
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  // Banded by shape and along the river so the camera and shadow cascades cull them in chunks.
  const BAND = 150;
  const buckets = new Map();
  [...banks, ...field].forEach((r, k) => {
    const key = `${k % shapes.length}:${Math.floor(r.z / BAND)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  });
  for (const [key, list] of buckets) {
    const vi = Number(key.split(':')[0]);
    const mesh = new THREE.InstancedMesh(geometries[vi], material, list.length);
    list.forEach((r, i) => {
      e.set((random() - 0.5) * 0.35, random() * Math.PI * 2, (random() - 0.5) * 0.35);
      q.setFromEuler(e);
      const sink = r.scale * (0.2 + (r.slope ?? 0) * 0.4);
      m4.compose(new THREE.Vector3(r.x, r.h - sink, r.z), q, s.setScalar(r.scale));
      mesh.setMatrixAt(i, m4);
      moodAt(r.t, mood);
      color.copy(mood.rock).offsetHSL(0, (random() - 0.5) * 0.08, (random() - 0.5) * 0.12);
      mesh.setColorAt(i, color);
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);

    const proxy = new THREE.InstancedMesh(proxies[vi], material, list.length);
    proxy.instanceMatrix = mesh.instanceMatrix;
    proxy.layers.set(SHADOW_PROXY_LAYER);
    proxy.castShadow = true;
    proxy.computeBoundingSphere();
    group.add(proxy);
  }
  return group;
}
