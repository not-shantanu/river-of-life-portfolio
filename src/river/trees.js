import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';

/*
 * Procedural trees in the style games use: a branching bark skeleton carrying hundreds of
 * alpha-tested leaf cards, each card a painted cluster of leaves or flowers. Leaf-card normals
 * bend outward from the crown centre so the canopy shades as one soft volume.
 */

/* ---------- Painted textures ---------- */

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function toTexture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const hsl = (h, s, l) => `hsl(${h}, ${s}%, ${l}%)`;

function leaf(ctx, x, y, len, wid, angle, fill, rib) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(wid, len * 0.38, 0, len);
  ctx.quadraticCurveTo(-wid, len * 0.38, 0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  if (rib) {
    ctx.strokeStyle = rib;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, len * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function flower(ctx, x, y, r, petal, centre, petals = 5) {
  const a0 = Math.random() * Math.PI;
  ctx.fillStyle = petal;
  for (let k = 0; k < petals; k++) {
    const a = a0 + (k / petals) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.62, r * 0.45, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centre;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

// A point inside the card's round cluster, denser towards the middle so card edges never read.
function clusterPoint(random, size) {
  const a = random() * Math.PI * 2;
  const r = Math.sqrt(random()) * size * 0.42;
  return [size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, a];
}

function broadLeaves(ctx, random, size, count, { hue, sat, light }) {
  for (let i = 0; i < count; i++) {
    const [x, y, a] = clusterPoint(random, size);
    const back = i < count * 0.4;
    const l = light[0] + random() * (light[1] - light[0]) - (back ? 7 : 0);
    const h = hue[0] + random() * (hue[1] - hue[0]);
    const s = sat[0] + random() * (sat[1] - sat[0]);
    leaf(ctx, x, y, 22 + random() * 18, 7 + random() * 6, a - Math.PI / 2 + (random() - 0.5) * 1.4, hsl(h, s, l), hsl(h - 4, s - 4, l + 4));
  }
}

const textures = {};

/** Painted leaf-cluster card for a species, cached. */
export function leafTexture(kind) {
  if (kind === 'bush') kind = 'leafy';
  if (textures[kind]) return textures[kind];
  // Drawn in 512 units on a 2x canvas so close-up canopies stay sharp.
  const size = 512;
  const [c, ctx] = canvas(size * 2);
  ctx.scale(2, 2);
  const random = rng({ leafy: 3, neem: 5, babul: 13, blossom: 7, gulmohar: 11, palm: 17, banyan: 23, ashoka: 31 }[kind]);

  if (kind === 'leafy') {
    // Neem / mango: dense dark olive leaves with a few sunlit yellow-green ones.
    broadLeaves(ctx, random, size, 330, { hue: [74, 92], sat: [36, 52], light: [22, 34] });
    broadLeaves(ctx, random, size, 90, { hue: [68, 82], sat: [44, 58], light: [34, 44] });
  } else if (kind === 'neem') {
    // Neem: drooping sprays of narrow, slightly curved leaflets.
    for (let i = 0; i < 74; i++) {
      const [x, y] = clusterPoint(random, size);
      const dir = Math.PI / 2 + (random() - 0.5) * 1.7;
      const len = 62 + random() * 44;
      const l = 20 + random() * 20;
      for (let k = 1; k < 9; k++) {
        const px = x + Math.cos(dir) * ((len * k) / 9);
        const py = y - size * 0.06 + Math.sin(dir) * ((len * k) / 9);
        for (const side of [-1, 1]) leaf(ctx, px, py, 21 - k * 0.9, 3.6, dir - Math.PI / 2 + side * 0.95, hsl(82 + random() * 14, 38 + random() * 14, l), null);
      }
    }
  } else if (kind === 'babul') {
    // Babul: tiny feathery leaflets on grey twigs, with sky between them.
    for (let i = 0; i < 88; i++) {
      const [x, y, a] = clusterPoint(random, size);
      const dir = a + (random() - 0.5) * 1.6;
      const len = 34 + random() * 30;
      const l = 26 + random() * 18;
      ctx.strokeStyle = hsl(40, 12, 34);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
      ctx.stroke();
      for (let k = 1; k < 10; k++)
        for (const side of [-1, 1]) leaf(ctx, x + (Math.cos(dir) * len * k) / 10, y + (Math.sin(dir) * len * k) / 10, 10, 2.8, dir - Math.PI / 2 + side * 1.2, hsl(70 + random() * 14, 24 + random() * 12, l), null);
    }
  } else if (kind === 'banyan') {
    // Banyan: broad, leathery, deep green ovals.
    broadLeaves(ctx, random, size, 300, { hue: [86, 102], sat: [32, 46], light: [19, 30] });
    broadLeaves(ctx, random, size, 80, { hue: [78, 92], sat: [38, 50], light: [30, 40] });
  } else if (kind === 'ashoka') {
    // Polyalthia: long, narrow, wavy leaves hanging down the column.
    for (let i = 0; i < 260; i++) {
      const [x, y] = clusterPoint(random, size);
      const l = 18 + random() * 14;
      leaf(ctx, x, y, 44 + random() * 26, 5 + random() * 3, (random() - 0.5) * 0.9, hsl(84 + random() * 14, 40 + random() * 14, l), hsl(80, 34, l + 5));
    }
  } else if (kind === 'blossom') {
    // Pink trumpet tree, the Deccan's cherry blossom: a few leaves under masses of pink flowers.
    broadLeaves(ctx, random, size, 90, { hue: [82, 98], sat: [26, 38], light: [20, 28] });
    for (let i = 0; i < 170; i++) {
      const [x, y] = clusterPoint(random, size);
      flower(ctx, x, y, 9 + random() * 6, hsl(328 + random() * 16, 40 + random() * 20, 70 + random() * 16), hsl(48, 80, 70));
    }
  } else if (kind === 'gulmohar') {
    // Flame tree: feathery bipinnate leaves and clusters of scarlet-orange flowers.
    for (let i = 0; i < 60; i++) {
      const [x, y, a] = clusterPoint(random, size);
      const dir = a + (random() - 0.5) * 0.8;
      const len = 40 + random() * 40;
      const l = 20 + random() * 16;
      ctx.strokeStyle = hsl(90, 30, l - 6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
      ctx.stroke();
      for (let k = 2; k < 14; k++) {
        const px = x + Math.cos(dir) * (len * k) / 14;
        const py = y + Math.sin(dir) * (len * k) / 14;
        for (const sgn of [-1, 1]) leaf(ctx, px, py, 9, 3, dir + sgn * 1.2 - Math.PI / 2, hsl(88 + random() * 14, 38, l), null);
      }
    }
    for (let i = 0; i < 46; i++) {
      const [x, y] = clusterPoint(random, size);
      flower(ctx, x, y, 8 + random() * 5, hsl(4 + random() * 14, 62 + random() * 12, 38 + random() * 11), hsl(45, 90, 60), 5);
    }
  } else if (kind === 'palm') {
    // One frond, base at the bottom of the card: a rachis with long tapering leaflets.
    ctx.translate(0, size);
    ctx.scale(1, -1);
    for (let i = 0; i < 52; i++) {
      const t = 0.05 + (i / 52) * 0.93;
      const y = t * size;
      const len = Math.sin(Math.PI * Math.min(1, t * 1.08)) * size * 0.47 + 8;
      for (const sgn of [-1, 1]) {
        const l = 26 + random() * 16;
        // Leaflets angle outward and towards the frond tip.
        leaf(ctx, size / 2, y, len * (0.86 + random() * 0.2), 5.4, -sgn * (0.92 + random() * 0.2), hsl(66 + random() * 18, 44 + random() * 15, l + 4), null);
      }
    }
    ctx.strokeStyle = hsl(55, 35, 40);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
  }
  return (textures[kind] = toTexture(c));
}

/** Streaky bark, tiling. */
export function barkTexture() {
  if (textures.bark) return textures.bark;
  const size = 256;
  const [c, ctx] = canvas(size);
  const random = rng(29);
  ctx.fillStyle = hsl(28, 18, 34);
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = random() * size;
    const w = 1 + random() * 4;
    const l = 18 + random() * 30;
    ctx.fillStyle = hsl(26 + random() * 10, 12 + random() * 12, l);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x, 0, w, size);
    ctx.fillRect(x - size, 0, w, size);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = hsl(25, 15, 12 + random() * 8);
    ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 10 + random() * 40);
  }
  return (textures.bark = toTexture(c, true));
}

/* ---------- Geometry builder ---------- */

class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }
  vertex(p, n, u, v, c = 1) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(c, c, c);
    return this.pos.length / 3 - 1;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

function perpendicular(d, out) {
  return out.crossVectors(Math.abs(d.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0), d).normalize();
}

// A tapered tube along a polyline, with parallel-transported rings so it never twists.
function tube(b, pts, radii, sides, shade = 1) {
  const base = b.pos.length / 3;
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const bn = new THREE.Vector3();
  const p = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let along = 0;
  perpendicular(t.subVectors(pts[1], pts[0]).normalize(), n);
  for (let i = 0; i < pts.length; i++) {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    n.addScaledVector(t, -n.dot(t)).normalize();
    bn.crossVectors(t, n);
    if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      dir.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a));
      p.copy(pts[i]).addScaledVector(dir, radii[i]);
      b.vertex(p, dir, j / sides, along * 0.7, shade * (0.75 + 0.25 * Math.min(1, pts[i].y / 2)));
    }
  }
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = base + i * (sides + 1) + j;
      const c = a + sides + 1;
      b.idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
}

/* ---------- Broadleaf trees ---------- */

const SPECS = {
  // Neem / mango: rounded, dense, everywhere along the Deccan.
  leafy: {
    trunk: { length: 3.2, radius: 0.3, segs: 8, sides: 10 },
    levels: [
      { children: 5, start: 0.5, angle: 0.75, length: 3.1, radius: 0.5, segs: 6, sides: 7, lift: 0.05 },
      { children: 4, start: 0.3, angle: 0.8, length: 1.7, radius: 0.55, segs: 4, sides: 5, lift: 0.08 },
      { children: 3, start: 0.35, angle: 0.9, length: 0.9, radius: 0.55, segs: 2, sides: 3, lift: 0.1 },
    ],
    leaves: { per: 10, spread: 0.6, size: 1.2, flatten: 1.0 },
    gnarl: 0.12,
  },
  // Neem: taller and airier, sky showing between the boughs.
  neem: {
    trunk: { length: 4.3, radius: 0.27, segs: 9, sides: 9 },
    levels: [
      { children: 5, start: 0.45, angle: 0.55, length: 3.6, radius: 0.5, segs: 6, sides: 7, lift: 0.08 },
      { children: 4, start: 0.35, angle: 0.8, length: 1.9, radius: 0.55, segs: 4, sides: 5, lift: 0.03 },
      { children: 3, start: 0.4, angle: 1.0, length: 1.0, radius: 0.55, segs: 2, sides: 3, lift: -0.04 },
    ],
    leaves: { per: 7, spread: 0.55, size: 1.05, flatten: 0.9 },
    gnarl: 0.16,
  },
  // Babul, the thorn tree of the plateau: thin, crooked, flat-topped, barely casting shade.
  babul: {
    trunk: { length: 2.1, radius: 0.2, segs: 7, sides: 8 },
    levels: [
      { children: 4, start: 0.4, angle: 0.95, length: 3.0, radius: 0.55, segs: 6, sides: 6, lift: 0.06 },
      { children: 4, start: 0.4, angle: 0.95, length: 1.7, radius: 0.55, segs: 4, sides: 5, lift: 0.02 },
      { children: 2, start: 0.4, angle: 1.0, length: 0.9, radius: 0.55, segs: 2, sides: 3, lift: 0.0 },
    ],
    leaves: { per: 6, spread: 0.5, size: 0.95, flatten: 2.6 },
    gnarl: 0.24,
  },
  // Pink trumpet tree: upright, lighter crown.
  blossom: {
    trunk: { length: 2.9, radius: 0.24, segs: 8, sides: 9 },
    levels: [
      { children: 5, start: 0.55, angle: 0.6, length: 2.9, radius: 0.5, segs: 6, sides: 6, lift: 0.07 },
      { children: 4, start: 0.35, angle: 0.7, length: 1.5, radius: 0.55, segs: 4, sides: 5, lift: 0.1 },
      { children: 3, start: 0.4, angle: 0.85, length: 0.8, radius: 0.55, segs: 2, sides: 3, lift: 0.1 },
    ],
    leaves: { per: 8, spread: 0.5, size: 1.05, flatten: 1.0 },
    gnarl: 0.1,
  },
  // Gulmohar: short thick trunk under a wide, flat umbrella.
  gulmohar: {
    trunk: { length: 2.4, radius: 0.34, segs: 7, sides: 10 },
    levels: [
      { children: 6, start: 0.6, angle: 1.12, length: 4.0, radius: 0.48, segs: 6, sides: 7, lift: 0.015 },
      { children: 4, start: 0.3, angle: 0.9, length: 2.0, radius: 0.55, segs: 4, sides: 5, lift: 0.04 },
      { children: 3, start: 0.4, angle: 0.9, length: 1.0, radius: 0.55, segs: 2, sides: 3, lift: 0.06 },
    ],
    leaves: { per: 8, spread: 0.55, size: 1.25, flatten: 2.2 },
    gnarl: 0.14,
  },
  // Banyan: massive low trunk, limbs spreading flat, aerial roots dropping to the ground.
  banyan: {
    trunk: { length: 2.4, radius: 0.62, segs: 7, sides: 12 },
    levels: [
      { children: 8, start: 0.5, angle: 1.1, length: 4.6, radius: 0.45, segs: 6, sides: 7, lift: 0.035 },
      { children: 4, start: 0.3, angle: 0.85, length: 2.4, radius: 0.55, segs: 4, sides: 5, lift: 0.05 },
      { children: 3, start: 0.35, angle: 0.9, length: 1.1, radius: 0.55, segs: 2, sides: 3, lift: 0.08 },
    ],
    leaves: { per: 9, spread: 0.6, size: 1.3, flatten: 2.0 },
    gnarl: 0.07,
    roots: 4,
  },
  // Ashoka (Polyalthia longifolia): a tall slim column of drooping branches.
  ashoka: {
    trunk: { length: 9.5, radius: 0.22, segs: 12, sides: 8 },
    levels: [
      { children: 46, start: 0.1, angle: 1.95, length: 1.3, radius: 0.35, segs: 3, sides: 4, lift: -0.04 },
      { children: 2, start: 0.4, angle: 0.5, length: 0.6, radius: 0.6, segs: 2, sides: 3, lift: -0.05 },
    ],
    leaves: { per: 6, spread: 0.35, size: 1.0, flatten: 0.5 },
    gnarl: 0.04,
    taper: 0.85,
  },
};

function broadleaf(kind, seed) {
  const spec = SPECS[kind];
  const random = rng(seed);
  const bark = new Builder();
  const coarse = new Builder();
  const cards = [];
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();

  function grow(origin, dir, level, length, radius) {
    const cfg = level === 0 ? spec.trunk : spec.levels[level - 1];
    const pts = [origin.clone()];
    const radii = [radius];
    const p = origin.clone();
    const d = dir.clone();
    for (let i = 1; i <= cfg.segs; i++) {
      d.x += (random() - 0.5) * spec.gnarl;
      d.z += (random() - 0.5) * spec.gnarl;
      d.y += (cfg.lift ?? 0.02) + (random() - 0.5) * spec.gnarl * 0.5;
      d.normalize();
      p.addScaledVector(d, length / cfg.segs);
      pts.push(p.clone());
      radii.push(radius * (1 - (i / cfg.segs) * 0.65));
    }
    tube(bark, pts, radii, cfg.sides);
    if (level <= 1) tube(coarse, pts, radii, 4);
    if (level === 1 && spec.roots) {
      for (let k = 0; k < spec.roots; k++) {
        const fi = (0.35 + random() * 0.6) * cfg.segs;
        const i0 = Math.min(Math.floor(fi), cfg.segs - 1);
        const top = pts[i0].clone().lerp(pts[i0 + 1], fi - i0);
        const drop = [];
        for (let j = 0; j <= 5; j++) {
          const y = top.y + (-0.3 - top.y) * (j / 5);
          drop.push(new THREE.Vector3(top.x + Math.sin(j * 1.7 + k) * 0.06, y, top.z + Math.cos(j * 1.3 + k) * 0.06));
        }
        tube(bark, drop, drop.map((_, j) => 0.035 + 0.035 * (j / 5)), 4);
      }
    }

    const next = spec.levels[level];
    if (next) {
      const phase = random() * Math.PI * 2;
      for (let k = 0; k < next.children; k++) {
        const f = next.start + (1 - next.start) * ((k + 0.3 + random() * 0.5) / next.children);
        const fi = f * cfg.segs;
        const i0 = Math.min(Math.floor(fi), cfg.segs - 1);
        const at = pts[i0].clone().lerp(pts[i0 + 1], fi - i0);
        const r = radii[i0] + (radii[i0 + 1] - radii[i0]) * (fi - i0);
        const pd = tmp.subVectors(pts[i0 + 1], pts[i0]).normalize().clone();
        perpendicular(pd, side).applyAxisAngle(pd, phase + k * 2.39996);
        const tilt = next.angle * (0.8 + random() * 0.4);
        const cd = pd.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.sin(tilt)).normalize();
        grow(at, cd, level + 1, next.length * (0.75 + random() * 0.5) * (1.1 - f * (spec.taper ?? 0.3)), Math.min(r * 0.95, radius * next.radius));
      }
    }
    // Leaves cluster on the twigs and the outer half of the last branches.
    if (level >= spec.levels.length - 1) {
      const per = level === spec.levels.length ? spec.leaves.per : 1;
      for (let k = 0; k < per; k++) {
        const f = 0.4 + random() * 0.6;
        const i0 = Math.min(Math.floor(f * cfg.segs), cfg.segs - 1);
        cards.push(pts[i0].clone().lerp(pts[i0 + 1], f * cfg.segs - i0));
      }
    }
  }

  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((random() - 0.5) * 0.15, 1, (random() - 0.5) * 0.15).normalize(), 0, spec.trunk.length + 0.3, spec.trunk.radius);
  const leaves = leafCards(cards, spec.leaves, random);
  // Shadow stand-ins: trunk and main limbs only, and half the cards at a larger size.
  const sparse = leafCards(cards.filter((_, i) => i % 2 === 0), { ...spec.leaves, size: spec.leaves.size * 1.4 }, rng(seed + 1));
  return { bark: bark.geometry(), leaves, barkProxy: coarse.geometry(), leavesProxy: sparse };
}

function leafCards(points, { spread, size, flatten }, random) {
  const b = new Builder();
  const centre = new THREE.Vector3();
  points.forEach((p) => centre.add(p));
  centre.divideScalar(points.length);
  let reach = 0;
  points.forEach((p) => (reach = Math.max(reach, p.distanceTo(centre))));

  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  const bt = new THREE.Vector3();
  const out = new THREE.Vector3();
  const c = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (const p of points) {
    c.copy(p).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(spread * 2));
    out.subVectors(c, centre);
    out.y *= flatten;
    out.normalize();
    n.copy(out).multiplyScalar(0.6).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).add(UP.clone().multiplyScalar(0.25)).normalize();
    perpendicular(n, t).applyAxisAngle(n, random() * Math.PI * 2);
    bt.crossVectors(n, t);
    const s = size * (0.75 + random() * 0.5) * 0.5;
    normal.copy(n).lerp(out, 0.8).normalize();
    // Darker deep inside and underneath the crown.
    const depth = c.distanceTo(centre) / Math.max(reach, 1e-3);
    const shade = 0.62 + 0.38 * THREE.MathUtils.smoothstep(depth, 0.15, 0.95) * (0.75 + 0.25 * Math.max(out.y, 0));
    const base = b.pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      corner.copy(c).addScaledVector(t, (u - 0.5) * 2 * s).addScaledVector(bt, (v - 0.5) * 2 * s);
      b.vertex(corner, normal, u, v, shade);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return b.geometry();
}

/* ---------- Coconut palm ---------- */

function palm(seed) {
  const random = rng(seed);
  const bark = new Builder();
  const fronds = new Builder();
  const H = 7.5 + random() * 2;
  const lean = 0.8 + random() * 1.2;
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean * 0.15, H * 0.55, 0), new THREE.Vector3(lean, H, 0));
  const pts = curve.getPoints(18);
  // Ring scars along the trunk.
  const radii = pts.map((p, i) => (0.2 - (i / 18) * 0.05) * (1 + 0.07 * Math.sin(p.y * 9)));
  tube(bark, pts, radii, 10);
  const coarse = new Builder();
  tube(coarse, pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1), radii.filter((_, i) => i % 3 === 0 || i === pts.length - 1), 4);
  const top = pts[pts.length - 1];

  // A few coconuts under the crown.
  const nut = new THREE.SphereGeometry(0.15, 8, 6);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + random();
    const o = new THREE.Vector3(Math.cos(a) * 0.22, -0.25 - random() * 0.1, Math.sin(a) * 0.22).add(top);
    const base = bark.pos.length / 3;
    const p = nut.attributes.position;
    const nn = nut.attributes.normal;
    const v = new THREE.Vector3();
    const nv = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) bark.vertex(v.fromBufferAttribute(p, i).add(o), nv.fromBufferAttribute(nn, i), 0.5, 0.5, 0.55);
    for (let i = 0; i < nut.index.count; i++) bark.idx.push(base + nut.index.getX(i));
  }

  const count = 30;
  const d = new THREE.Vector3();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const v = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const steps = 10;
  for (let f = 0; f < count; f++) {
    const az = (f / count) * Math.PI * 2 + random() * 0.3;
    // Young fronds stand up from the crown; older ones arch out and hang with their tips down.
    const el = f % 4 === 0 ? 0.85 + random() * 0.2 : 0.1 + random() * 0.45;
    const L = 3.8 + random() * 1.4;
    const droop = f % 4 === 0 ? 0.24 : 0.6 + random() * 0.4;
    d.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    p.copy(top);
    const base = fronds.pos.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      s.crossVectors(d, UP).normalize();
      const w = 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.04)), 0.7) + 0.05;
      n.crossVectors(s, d).normalize().lerp(UP, 0.4).normalize();
      const fold = w * 0.34;
      const shade = 0.6 + 0.4 * t;
      fronds.vertex(v.copy(p).addScaledVector(s, -w * 0.5).addScaledVector(down, fold), n, 0, t, shade);
      fronds.vertex(p, n, 0.5, t, shade);
      fronds.vertex(v.copy(p).addScaledVector(s, w * 0.5).addScaledVector(down, fold), n, 1, t, shade);
      d.y -= droop * (L / steps) * 0.6;
      d.normalize();
      p.addScaledVector(d, L / steps);
    }
    for (let i = 0; i < steps; i++) {
      const a = base + i * 3;
      fronds.idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
  }
  const leaves = fronds.geometry();
  return { bark: bark.geometry(), leaves, barkProxy: coarse.geometry(), leavesProxy: leaves };
}

// Scrub: a mound of leaves on the ground, cheap enough to fill the gaps between trees.
function bush(seed) {
  const random = rng(seed);
  const points = [];
  // Three uneven lobes leaning apart, and a few shoots that got ahead of the rest.
  const lobes = Array.from({ length: 3 }, (_, k) => {
    const a = (k / 3) * Math.PI * 2 + random() * 1.4;
    return { x: Math.cos(a) * (0.35 + random() * 0.4), z: Math.sin(a) * (0.35 + random() * 0.4), r: 0.5 + random() * 0.45, h: 0.6 + random() * 0.75 };
  });
  for (let i = 0; i < 74; i++) {
    const a = random() * Math.PI * 2;
    const l = lobes[i % 3];
    const y = random();
    const r = Math.sqrt(1 - y * y * 0.8) * (0.5 + random() * 0.6) * l.r;
    const shoot = i % 12 === 0 ? 1.35 : 1;
    points.push(new THREE.Vector3(l.x + Math.cos(a) * r * 1.25, (0.12 + y * l.h * 1.2) * shoot, l.z + Math.sin(a) * r * 1.1));
  }
  const spec = { spread: 0.16, size: 0.95, flatten: 1 };
  const leaves = leafCards(points, spec, random);
  const b = new Builder();
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + random();
    tube(b, [new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3), new THREE.Vector3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6)], [0.05, 0.035, 0.015], 4);
  }
  const bark = b.geometry();
  return { bark, leaves, barkProxy: bark, leavesProxy: leafCards(points.filter((_, i) => i % 2 === 0), { ...spec, size: 1.2 }, rng(seed + 1)) };
}

export const TREE_KINDS = ['leafy', 'neem', 'babul', 'blossom', 'gulmohar', 'palm', 'banyan', 'ashoka', 'bush'];

/** Bark and leaf geometry for one tree of a species; different seeds give different trees. */
export function buildTree(kind, seed) {
  if (kind === 'bush') return bush(seed);
  return kind === 'palm' ? palm(seed) : broadleaf(kind, seed);
}
