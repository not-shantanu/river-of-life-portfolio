import * as THREE from 'three';
import { fbm2 } from '../lib/jsnoise.js';
import { CHAPTERS, MOODS } from './story.js';
import { toHalf } from '../core/net.js';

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
  return 3.4 + 15 * Math.pow(t, 1.15) + 5 * smooth(0.8, 0.92, t);
}

// Distance from the channel, with the channel closed off in a rounded pool at the spring.
function channelDistance(x, z) {
  const d = Math.abs(x - riverX(z));
  // The spring sits behind the opening camera, so the river already runs in from off screen.
  const past = Math.max(z - 58, 0) * 1.6;
  return Math.hypot(d, past);
}

// The Deccan is stacked lava flows: hills climb in steps, with a cliff under every flat top.
function traps(h, step, sharp) {
  const f = h / step;
  const i = Math.floor(f);
  const r = f - i;
  return h + ((i + smooth(0.5 - sharp, 0.5 + sharp, r)) * step - h) * 0.8;
}

function rawHeight(x, z) {
  const t = progressAt(z);
  const W = halfWidth(z);
  const dd = channelDistance(x, z);

  const bed = -1.25 - 0.7 * (1 - smooth(0, W * 0.8, dd)) + fbm2(x * 0.2, z * 0.2, 2) * 0.25;
  // Undercut in places, silted up in others, so the water's edge is never a ruled line.
  const wander = fbm2(x * 0.075 + 5.7, z * 0.075, 3) * 1.9;
  const bank = smooth(W * 0.55, W * 1.25, dd + wander);
  const lip = W * 1.18 + fbm2(x * 0.05, z * 0.05 + 9.1, 3) * 2.6;
  const ledge = 0.34 * smooth(lip, lip + 0.7, dd) * smooth(-0.1, 0.25, fbm2(x * 0.03 + 2.2, z * 0.03, 2));
  const near = smooth(W, W + 9, dd);
  const far = smooth(W + 6, W + 95, dd);

  // Keep a clear air corridor over the river so the camera never sits inside a canyon.
  const open = smooth(W + 14, W + 70, dd);
  const hilly = 10 + 18 * bump(t, 0, 0.1) + 5 * bump(t, 0.54, 0.08) + 3 * bump(t, 0.9, 0.08);
  const swell = Math.max(0, fbm2(x * 0.011 + 3.1, z * 0.011, 5) + 0.28) * hilly * open;
  const hills = swell + (traps(swell, 5.5, 0.16) - swell) * smooth(3, 8, swell);
  const roll = fbm2(x * 0.045 + 11, z * 0.045, 4) * 1.15 * near;
  const micro = fbm2(x * 0.33, z * 0.33, 2) * 0.12 * bank;
  let land = Math.max(0.28 + micro, 0.45 + 0.75 * near + ledge + roll + hills + micro);

  // Soft spring headland — never a cave mouth over the channel.
  const cliff = smooth(58, 78, z) * smooth(W + 6, W + 30, dd);
  land += cliff * (6 + fbm2(x * 0.06, 7, 3) * 3);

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
  const tex = new THREE.DataTexture(toHalf(heights), NX, NZ, THREE.RedFormat, THREE.HalfFloatType);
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

// One strip of ground with three index buffers (every 1, 2 or 4 metres) and a skirt that hides the
// seams between neighbours drawn at different detail.
function terrainStrip(j0, j1) {
  const rows = [j0, ...Array.from({ length: j1 - j0 + 1 }, (_, r) => j0 + r), j1];
  const R = rows.length;
  const pos = new Float32Array(NX * R * 3);
  const nor = new Float32Array(NX * R * 3);
  const H = (i, j) => heights[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
  rows.forEach((j, r) => {
    const drop = r === 0 || r === R - 1 ? 2 : 0;
    for (let i = 0; i < NX; i++) {
      const k = (r * NX + i) * 3;
      pos[k] = BOUNDS.x0 + i;
      pos[k + 1] = H(i, j) - drop;
      pos[k + 2] = BOUNDS.z0 - j;
      const nx = H(i - 1, j) - H(i + 1, j);
      const nz = H(i, j + 1) - H(i, j - 1);
      const l = Math.hypot(nx, 2, nz);
      nor[k] = nx / l;
      nor[k + 1] = 2 / l;
      nor[k + 2] = nz / l;
    }
  });
  const position = new THREE.BufferAttribute(pos, 3);
  const normal = new THREE.BufferAttribute(nor, 3);
  return [1, 2, 4].map((step) => {
    const pick = [0];
    for (let r = 1; r < R - 2; r += step) pick.push(r);
    pick.push(R - 2, R - 1);
    const index = [];
    for (let q = 0; q < pick.length - 1; q++) {
      for (let i = 0; i < NX - 1; i += step) {
        const a = pick[q] * NX + i;
        const b = pick[q + 1] * NX + i;
        index.push(a, a + step, b, a + step, b + step, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', position);
    g.setAttribute('normal', normal);
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  });
}

export function terrainStrips(size = 48) {
  const out = [];
  for (let j = 0; j < NZ - 1; j += size) {
    const j1 = Math.min(j + size, NZ - 1);
    out.push({ lods: terrainStrip(j, j1), z0: BOUNDS.z0 - j, z1: BOUNDS.z0 - j1 });
  }
  return out;
}

// Low-detail skirt of mountains around the playable land, sunk wherever the detailed terrain is.
export function outerGeometry() {
  const g = new THREE.PlaneGeometry(3000, 3200, 300, 320);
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
    const range = ridge * smooth(30, 420, edge) * 150;
    h += range + (traps(range, 26, 0.13) - range) * smooth(10, 40, range) + fbm2(x * 0.02, z * 0.02, 3) * 5 * smooth(20, 80, edge);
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

export const PALETTE_ROWS = ['grassA', 'grassB', 'dry', 'sand', 'rock', 'tree'];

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
  const tex = new THREE.DataTexture(toHalf(data), W, PALETTE_ROWS.length, THREE.RGBAFormat, THREE.HalfFloatType);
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

/* ---------- Ground shade map ---------- */

// Soft occlusion (R), leaf litter (G) and worn earth (B) painted once from where things stand, so
// trees and buildings sit in the ground at no cost per frame.
const shade = new Uint8Array(NX * NZ * 4).fill(0);
for (let k = 0; k < NX * NZ; k++) shade[k * 4] = 255;
export const shadeTexture = new THREE.DataTexture(shade, NX, NZ, THREE.RGBAFormat);
shadeTexture.minFilter = shadeTexture.magFilter = THREE.LinearFilter;

export function paintShade(x, z, radius, { dark = 0, litter = 0, worn = 0 }) {
  const r = Math.ceil(radius);
  const ci = Math.round(x - BOUNDS.x0);
  const cj = Math.round(BOUNDS.z0 - z);
  for (let j = Math.max(0, cj - r); j <= Math.min(NZ - 1, cj + r); j++) {
    for (let i = Math.max(0, ci - r); i <= Math.min(NX - 1, ci + r); i++) {
      const d = Math.hypot(BOUNDS.x0 + i - x, BOUNDS.z0 - j - z) / radius;
      if (d >= 1) continue;
      const f = (1 - d * d) ** 2;
      const k = (j * NX + i) * 4;
      shade[k] *= 1 - dark * f;
      shade[k + 1] = Math.max(shade[k + 1], litter * f * 255);
      shade[k + 2] = Math.max(shade[k + 2], worn * Math.min(1, f * 2) * 255);
    }
  }
  shadeTexture.needsUpdate = true;
}
