import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, rng } from '../lib/jsnoise.js';
import { BOUNDS, heightAt, slopeAt, riverX, halfWidth, progressAt, moodAt } from './land.js';

/* ---------- Geometry ---------- */

// Blobby canopy: lumpy spheres whose normals bend towards the canopy centre, so the light
// wraps around the whole crown softly instead of shading every lump.
function canopy(blobs, center, seed) {
  const random = rng(seed);
  // Soft Blender-style crowns: high-res lobes, gentle displacement, wrapped normals.
  const parts = blobs.map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 3);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, k);
      const n = fbm2(v.x * 1.1 + seed, v.y * 1.0 + v.z * 0.7, 3);
      v.multiplyScalar(1 + n * 0.16);
      v.y *= 0.92 + n * 0.06;
      p.setXYZ(k, v.x + x, v.y + y, v.z + z);
    }
    return g;
  });
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k);
    s.copy(v).sub(center).normalize();
    c.fromBufferAttribute(n, k).lerp(s, 0.78).normalize();
    n.setXYZ(k, c.x, c.y, c.z);
    const ao = THREE.MathUtils.smoothstep(v.y - center.y, -1.5, 1.4);
    const shade = 0.55 + 0.42 * ao + (random() - 0.5) * 0.04;
    colors.set([shade * 0.92, shade, shade * 0.78], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function trunk(height, r0, r1, lean = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, height, 24, 10, true);
  g.translate(0, height / 2, 0);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) / height;
    p.setX(k, p.getX(k) + lean * y * y);
  }
  g.computeVertexNormals();
  return g;
}

function palmFronds(seed) {
  const random = rng(seed);
  const parts = [];
  const fronds = 8;
  for (let f = 0; f < fronds; f++) {
    const g = new THREE.PlaneGeometry(1, 1, 3, 18);
    const p = g.attributes.position;
    const len = 2.4 + random() * 0.6;
    for (let k = 0; k < p.count; k++) {
      const u = p.getX(k);
      const t = p.getY(k) + 0.5;
      const w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.42;
      const droop = -t * t * (2.4 + random() * 0.2);
      p.setXYZ(k, u * w * 2, droop + t * 0.5, t * len);
    }
    g.rotateX(-0.15 - random() * 0.2);
    g.rotateY((f / fronds) * Math.PI * 2 + random() * 0.3);
    parts.push(g);
  }
  const g = mergeGeometries(parts);
  const n = g.attributes.normal;
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  for (let k = 0; k < n.count; k++) {
    n.setXYZ(k, p.getX(k) * 0.3, 1, p.getZ(k) * 0.3);
    const r = Math.hypot(p.getX(k), p.getZ(k));
    const shade = 1.05 - r * 0.12;
    colors.set([shade, shade, shade], k * 3);
  }
  n.needsUpdate = true;
  g.normalizeNormals();
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const SPECIES = {
  // Broad, round crown: mango, neem, banyan.
  broad: {
    trunk: () => trunk(2.4, 0.32, 0.2, 0.2),
    crown: () =>
      canopy(
        [
          [0, 3.5, 0, 1.45],
          [1.05, 3.15, 0.35, 1.05],
          [-1.0, 3.2, -0.25, 1.08],
          [0.25, 3.2, 1.0, 1.0],
          [-0.3, 3.1, -1.0, 1.0],
          [0.85, 3.6, -0.7, 0.85],
          [-0.75, 3.55, 0.7, 0.85],
          [0.15, 4.35, -0.1, 0.95],
          [0.55, 2.85, 0.55, 0.7],
          [-0.5, 2.9, -0.45, 0.72],
        ],
        new THREE.Vector3(0, 3.4, 0),
        3,
      ),
  },
  // Tall and narrow: ashoka, eucalyptus.
  slim: {
    trunk: () => trunk(3.2, 0.2, 0.12, 0.1),
    crown: () =>
      canopy(
        [
          [0, 2.7, 0, 0.88],
          [0.15, 3.5, 0.12, 0.82],
          [-0.12, 4.3, 0, 0.72],
          [0.08, 5.0, -0.08, 0.58],
          [0, 5.55, 0, 0.42],
          [0.35, 3.9, -0.2, 0.48],
          [-0.32, 4.0, 0.18, 0.48],
        ],
        new THREE.Vector3(0, 4.0, 0),
        9,
      ),
  },
  // Coconut palm, mostly near the coast chapters.
  palm: {
    trunk: () => {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 3, 0), new THREE.Vector3(1.1, 6, 0));
      return new THREE.TubeGeometry(curve, 36, 0.17, 16, false);
    },
    crown: () => {
      const g = palmFronds(21);
      g.translate(1.1, 6, 0);
      return g;
    },
  },
};

/* ---------- Placement ---------- */

function speciesFor(t, r) {
  const coast = THREE.MathUtils.smoothstep(t, 0.62, 0.72) * (1 - THREE.MathUtils.smoothstep(t, 0.85, 0.95));
  if (coast > 0.4 && r < 0.08) return 'palm';
  return r < 0.72 ? 'broad' : 'slim';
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

const windGLSL = /* glsl */ `
vec3 ip = instanceMatrix[3].xyz;
float sway = max(position.y - 0.6, 0.0);
float gust = sin(uTime * 1.35 + ip.x * 0.17 + ip.z * 0.11);
transformed.x += gust * 0.09 * sway;
transformed.z += cos(uTime * 1.05 + ip.z * 0.19) * 0.06 * sway;
// Leaf flutter — high frequency on anything above the trunk.
float leaf = smoothstep(1.4, 2.4, position.y);
transformed.x += sin(uTime * 7.5 + position.x * 9.0 + ip.x) * 0.045 * leaf;
transformed.z += cos(uTime * 6.2 + position.z * 8.0 + ip.z) * 0.04 * leaf;
transformed.y += sin(uTime * 5.0 + position.x * 6.0) * 0.02 * leaf;
`;

function windMaterial(shared, params) {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.35,
    ...params,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${windGLSL}`);
  };
  return m;
}

export function createFlora(shared, { avoid = [] } = {}) {
  const group = new THREE.Group();
  const random = rng(7);
  const mood = {};
  const blocked = (x, z) => avoid.some(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 < r * r);

  const trees = scatter(1400, random, (x, z) => {
    const h = heightAt(x, z);
    const d = Math.abs(x - riverX(z)) - halfWidth(z) * 1.3;
    if (h < 0.7 || h > 22 || d < 5.5 || slopeAt(x, z) > 0.55 || blocked(x, z)) return null;
    const t = progressAt(z);
    const forest = fbm2(x * 0.02 + 40, z * 0.02, 4) + 0.15 * Math.exp(-((d - 5) ** 2) / 30) - 0.12 * (t > 0.66 && t < 0.8);
    if (forest < 0.22 + random() * 0.4) return null;
    return { x, z, h, t, kind: speciesFor(t, random()) };
  });

  const crownMat = windMaterial(shared, { vertexColors: true, color: '#4a7a38', roughness: 0.92 });
  const palmMat = windMaterial(shared, { vertexColors: true, color: '#3d6b32', side: THREE.DoubleSide, roughness: 0.85 });
  const barkMat = windMaterial(shared, { color: '#6b5640', roughness: 0.95 });
  const palmBark = windMaterial(shared, { color: '#8a7559', roughness: 0.94 });

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);

  for (const kind of Object.keys(SPECIES)) {
    const list = trees.filter((tr) => tr.kind === kind);
    if (!list.length) continue;
    const spec = SPECIES[kind];
    const crown = new THREE.InstancedMesh(spec.crown(), kind === 'palm' ? palmMat : crownMat, list.length);
    const bark = new THREE.InstancedMesh(spec.trunk(), kind === 'palm' ? palmBark : barkMat, list.length);
    list.forEach((tr, i) => {
      const scale = (kind === 'palm' ? 0.95 : 0.8) + random() * 0.65;
      q.setFromAxisAngle(up, random() * Math.PI * 2);
      s.set(scale, scale * (0.9 + random() * 0.25), scale);
      m4.compose(new THREE.Vector3(tr.x, tr.h - 0.15, tr.z), q, s);
      crown.setMatrixAt(i, m4);
      bark.setMatrixAt(i, m4);
      moodAt(tr.t, mood);
      color.copy(mood.tree).offsetHSL((random() - 0.5) * 0.05, (random() - 0.5) * 0.12, (random() - 0.5) * 0.08);
      crown.setColorAt(i, color);
    });
    for (const mesh of [crown, bark]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  group.add(createRocks(shared, random, blocked));
  return group;
}

/* ---------- Rocks ---------- */

function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k);
    const n = fbm2(v.x * 1.6 + seed, v.z * 1.6 + v.y, 3);
    v.multiplyScalar(1 + n * 0.35);
    v.y *= 0.72;
    p.setXYZ(k, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function createRocks(shared, random, blocked) {
  const items = scatter(420, random, (x, z) => {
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

  const material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.04, envMapIntensity: 0.25 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uMoss = { value: new THREE.Color('#6f8a3c') };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying float vY;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvUp = normalize(mat3(modelMatrix * instanceMatrix) * normal).y;\nvY = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y;',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying float vY;\nuniform vec3 uMoss;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * 0.8, smoothstep(0.55, 0.85, vUp) * 0.55 * step(0.25, vY));
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(-0.4, 0.3, vY));`,
      );
  };

  const group = new THREE.Group();
  const variants = [rockGeometry(1), rockGeometry(5), rockGeometry(9)];
  const mood = {};
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const color = new THREE.Color();
  variants.forEach((geo, vi) => {
    const list = items.filter((_, k) => k % 3 === vi);
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((r, i) => {
      e.set((random() - 0.5) * 0.4, random() * Math.PI * 2, (random() - 0.5) * 0.4);
      q.setFromEuler(e);
      const sx = r.scale * (0.8 + random() * 0.5);
      m4.compose(new THREE.Vector3(r.x, r.h - r.scale * 0.25, r.z), q, new THREE.Vector3(sx, r.scale, r.scale * (0.8 + random() * 0.5)));
      mesh.setMatrixAt(i, m4);
      moodAt(r.t, mood);
      color.copy(mood.rock).offsetHSL(0, (random() - 0.5) * 0.08, (random() - 0.5) * 0.12);
      mesh.setColorAt(i, color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}
