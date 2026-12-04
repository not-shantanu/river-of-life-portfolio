import * as THREE from 'three';
import { fbm2 } from '../lib/jsnoise.js';
import { CHAPTERS, MOODS } from './story.js';

export const LEN = 1000;
export const BOUNDS = { x0: -170, x1: 170, z0: 70, z1: -1060 };
const NX = BOUNDS.x1 - BOUNDS.x0 + 1;
const NZ = BOUNDS.z0 - BOUNDS.z1 + 1;

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
export const progressAt = (z) => clamp(-z / LEN, 0, 1);

export const riverX = (z) => Math.sin(z * 0.011) * 30 + Math.sin(z * 0.027 + 1.3) * 12;

export function halfWidth(z) {
  const t = progressAt(z);
  // A spring-fed stream that keeps growing all the way down, opening into the estuary at the coast.
  return 2.2 + 16 * Math.pow(t, 1.2) + 5 * smooth(0.8, 0.92, t);
}

// Distance from the channel, with the channel closed off in a rounded pool at the spring.
function channelDistance(x, z) {
  const d = Math.abs(x - riverX(z));
  // The spring sits behind the opening camera, so the river already runs in from off screen.
  const past = Math.max(z - 58, 0) * 1.6;
  return Math.hypot(d, past);
}

function rawHeight(x, z) {
  const t = progressAt(z);
  const W = halfWidth(z);
  const dd = channelDistance(x, z);

  const bed = -1.25 - 0.7 * (1 - smooth(0, W * 0.8, dd)) + fbm2(x * 0.2, z * 0.2, 2) * 0.25;
  const bank = smooth(W * 0.55, W * 1.25, dd);
  const near = smooth(W, W + 9, dd);
  const far = smooth(W + 6, W + 95, dd);

  // Keep a clear air corridor over the river so the camera never sits inside a canyon.
  const open = smooth(W + 14, W + 70, dd);
  const hilly = 10 + 18 * bump(t, 0, 0.1) + 5 * bump(t, 0.54, 0.08) + 3 * bump(t, 0.9, 0.08);
  const hills = Math.max(0, fbm2(x * 0.011 + 3.1, z * 0.011, 5) + 0.28) * hilly * open;
  const roll = fbm2(x * 0.045 + 11, z * 0.045, 4) * 1.15 * near;
  const micro = fbm2(x * 0.33, z * 0.33, 2) * 0.12 * bank;
  let land = 0.35 + 0.7 * near + roll + hills + micro;

  // Soft spring headland — never a cave mouth over the channel.
  const cliff = smooth(58, 78, z) * smooth(W + 6, W + 30, dd);
  land += cliff * (10 + fbm2(x * 0.06, 7, 3) * 3);

  // Coastline: the land shelves under the sea past the ocean chapter, with a ragged shore.
  const shore = smooth(0.955, 0.99, t + fbm2(x * 0.018, 3.3, 3) * 0.012);
  return (bed + (land - bed) * bank) * (1 - shore) + (-2.6 + fbm2(x * 0.05, z * 0.05, 2) * 0.4) * shore;
}

// 0 on land, 1 out at sea. Shared by the outer skirt so the horizon past the mouth stays open water.
const seaward = (z) => smooth(-960, -1010, z);

/* ---------- Height field ---------- */

const heights = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) {
  const z = BOUNDS.z0 - j;
  for (let i = 0; i < NX; i++) heights[j * NX + i] = rawHeight(BOUNDS.x0 + i, z);
}

export function heightAt(x, z) {
  const fx = clamp(x - BOUNDS.x0, 0, NX - 1.001);
  const fz = clamp(BOUNDS.z0 - z, 0, NZ - 1.001);
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const v = fz - j;
  const a = heights[j * NX + i];
  const b = heights[j * NX + i + 1];
  const c = heights[(j + 1) * NX + i];
  const d = heights[(j + 1) * NX + i + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function slopeAt(x, z) {
  const dx = heightAt(x + 1, z) - heightAt(x - 1, z);
  const dz = heightAt(x, z + 1) - heightAt(x, z - 1);
  return Math.hypot(dx, dz) / 2;
}

export const heightTexture = (() => {
  const tex = new THREE.DataTexture(heights, NX, NZ, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
})();

// x0, z0, width, depth: world xz -> texture uv is ((x - x0) / width, (z0 - z) / depth).
export const heightBounds = new THREE.Vector4(BOUNDS.x0, BOUNDS.z0, NX - 1, NZ - 1);

export const heightGLSL = /* glsl */ `
uniform sampler2D uHeight;
uniform vec4 uHeightBounds;
float landHeight(vec2 p) {
  vec2 uv = vec2((p.x - uHeightBounds.x) / uHeightBounds.z, (uHeightBounds.y - p.y) / uHeightBounds.w);
  vec2 texel = vec2(1.0) / (uHeightBounds.zw + 1.0);
  return texture2D(uHeight, uv * (1.0 - texel) + texel * 0.5).r;
}
`;

/* ---------- Terrain meshes ---------- */

function terrainChunk(j0, j1) {
  const rows = j1 - j0 + 1;
  const pos = new Float32Array(NX * rows * 3);
  const nor = new Float32Array(NX * rows * 3);
  const H = (i, j) => heights[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
  for (let r = 0; r < rows; r++) {
    const j = j0 + r;
    for (let i = 0; i < NX; i++) {
      const k = (r * NX + i) * 3;
      pos[k] = BOUNDS.x0 + i;
      pos[k + 1] = H(i, j);
      pos[k + 2] = BOUNDS.z0 - j;
      const nx = H(i - 1, j) - H(i + 1, j);
      const nz = H(i, j + 1) - H(i, j - 1);
      const l = Math.hypot(nx, 2, nz);
      nor[k] = nx / l;
      nor[k + 1] = 2 / l;
      nor[k + 2] = nz / l;
    }
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let i = 0; i < NX - 1; i++) {
      const a = r * NX + i;
      const b = a + NX;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export function terrainGeometries(chunks = 12) {
  const out = [];
  const step = Math.ceil((NZ - 1) / chunks);
  for (let j = 0; j < NZ - 1; j += step) out.push(terrainChunk(j, Math.min(j + step, NZ - 1)));
  return out;
}

// Low-detail skirt of mountains around the playable land, sunk wherever the detailed terrain is.
export function outerGeometry() {
  const g = new THREE.PlaneGeometry(2600, 2800, 200, 220);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -500);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k);
    const z = p.getZ(k);
    const inset = (m) => x > BOUNDS.x0 + m && x < BOUNDS.x1 - m && z < BOUNDS.z0 - m && z > BOUNDS.z1 + m;
    const inside = inset(16);
    const edge = Math.max(0, Math.abs(x) - BOUNDS.x1) + Math.max(0, z - BOUNDS.z0) + Math.max(0, BOUNDS.z1 - z);
    const ridge = Math.max(0, fbm2(x * 0.004 + 8, z * 0.004, 5) + 0.35);
    let h = rawHeight(clamp(x, BOUNDS.x0, BOUNDS.x1), clamp(z, BOUNDS.z1, BOUNDS.z0));
    h += ridge * smooth(40, 420, edge) * 120 + fbm2(x * 0.02, z * 0.02, 3) * 5 * smooth(20, 80, edge);
    h = h * (1 - seaward(z)) - 4 * seaward(z);
    p.setY(k, inside ? h - 30 : inset(0) ? h - 0.5 : h);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- Moods ---------- */

const MOOD_KEYS = Object.keys(MOODS[0]);
const moodColors = MOODS.map((m) =>
  Object.fromEntries(MOOD_KEYS.map((k) => [k, typeof m[k] === 'string' ? new THREE.Color(m[k]) : m[k]])),
);

export function moodAt(t, out = {}) {
  let a = 0;
  while (a < CHAPTERS.length - 2 && t > CHAPTERS[a + 1].t) a++;
  const ta = CHAPTERS[a].t;
  const tb = CHAPTERS[a + 1].t;
  const f = smooth(0.3, 0.8, (t - ta) / (tb - ta));
  const A = moodColors[a];
  const B = moodColors[a + 1];
  for (const k of MOOD_KEYS) {
    if (A[k].isColor) (out[k] ??= new THREE.Color()).copy(A[k]).lerp(B[k], f);
    else if (Array.isArray(A[k])) out[k] = A[k].map((v, i) => v + (B[k][i] - v) * f);
    else out[k] = A[k] + (B[k] - A[k]) * f;
  }
  return out;
}

export const PALETTE_ROWS = ['grassA', 'grassB', 'dry', 'sand', 'rock', 'water', 'waterDeep', 'tree'];

export const paletteTexture = (() => {
  const W = 128;
  const data = new Float32Array(W * PALETTE_ROWS.length * 4);
  const m = {};
  for (let i = 0; i < W; i++) {
    moodAt(i / (W - 1), m);
    PALETTE_ROWS.forEach((key, r) => {
      const k = (r * W + i) * 4;
      data[k] = m[key].r;
      data[k + 1] = m[key].g;
      data[k + 2] = m[key].b;
      data[k + 3] = 1;
    });
  }
  const tex = new THREE.DataTexture(data, W, PALETTE_ROWS.length, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
})();

export const paletteGLSL = /* glsl */ `
uniform sampler2D uPalette;
uniform float uLen;
vec3 pal(float row, float z) {
  float t = clamp(-z / uLen, 0.0, 1.0);
  return texture2D(uPalette, vec2(t * (127.0 / 128.0) + 0.5 / 128.0, (row + 0.5) / ${PALETTE_ROWS.length}.0)).rgb;
}
`;
