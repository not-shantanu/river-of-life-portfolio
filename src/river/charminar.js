import * as THREE from 'three';
import { masonryMaterial } from './masonry.js';

/*
 * Charminar in metres, with compacted minarets: a 20 m square with an 11 m pointed arch on each face
 * (clocks above them), an arcaded upper storey and a pierced parapet, and four 48 m faceted
 * minarets with a double balcony and an onion dome over a ring of petals.
 */

const PLINTH = 0.8;
const HALF = 10;
const PIER = 4.5;
const ARCH = { a: 5.5, ys: PLINTH + 11, h: 7.5 };
const GROUND_TOP = 23.5;
const UPPER_TOP = 29.2;
const ROOF_TOP = 31.6;

// A two-centred pointed arch from (-a, ys) over the apex to (a, ys); `t` offsets it outward.
export function archPoints(a, ys, h, t = 0, steps = 14) {
  const R = (a * a + h * h) / (2 * a);
  const c = R - a;
  const r = R + t;
  const top = Math.acos(c / r);
  const left = [];
  for (let i = 0; i <= steps; i++) {
    const phi = (i / steps) * top;
    left.push(new THREE.Vector2(-(-c + r * Math.cos(phi)), ys + r * Math.sin(phi)));
  }
  const right = left.slice(0, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y));
  return [...left, ...right];
}

function archHole(cx, a, sill, ys, h, steps = 6) {
  const pts = [new THREE.Vector2(cx - a, sill), ...archPoints(a, ys, h, 0, steps).map((p) => p.setX(p.x + cx)), new THREE.Vector2(cx + a, sill)];
  return new THREE.Path(pts.reverse());
}

function extrude(shape, depth) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
}

// Flat-shaded copy, so lathed and cylindrical shafts read as cut stone facets.
function faceted(geometry) {
  const g = geometry.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

export function createCharminar() {
  const root = new THREE.Group();
  const stone = masonryMaterial('#cdb894', { course: 0.36, joint: 0.06 });
  const light = masonryMaterial('#e2d3b4', { streaks: 0.6 });
  const shade = masonryMaterial('#a8946f');
  const deep = new THREE.MeshStandardMaterial({ color: '#54463a', roughness: 1 });
  const brass = new THREE.MeshStandardMaterial({ color: '#a88a4e', roughness: 0.4, metalness: 0.6 });
  const dial = new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.5 });

  const add = (geometry, material, x = 0, y = 0, z = 0, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y + h / 2, z, parent);

  // Stepped plinth and the four corner piers carrying the vaults.
  box(26, 0.4, 26, shade, 0, 0, 0);
  box(23.6, 0.4, 23.6, stone, 0, 0.4, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(PIER, GROUND_TOP - PLINTH, PIER, stone, sx * (HALF - PIER / 2), PLINTH, sz * (HALF - PIER / 2));
  box(2 * HALF, 0.3, 2 * HALF, stone, 0, GROUND_TOP - 0.3, 0);

  const { a, ys, h } = ARCH;
  for (let k = 0; k < 4; k++) {
    const face = new THREE.Group();
    face.rotation.y = (k * Math.PI) / 2;
    root.add(face);

    // Spandrel wall over the great arch; its extruded underside is the vault of the passage.
    const spandrel = new THREE.Shape([...archPoints(a, ys, h, 0, 18), new THREE.Vector2(a, GROUND_TOP - 0.3), new THREE.Vector2(-a, GROUND_TOP - 0.3)]);
    add(extrude(spandrel, PIER), stone, 0, 0, HALF - PIER, face);

    // Moulded archivolt continuing down the jambs as pilasters.
    const outer = archPoints(a, ys, h, 0.7, 18);
    const inner = archPoints(a, ys, h, 0, 18).reverse();
    add(extrude(new THREE.Shape([...outer, ...inner]), 0.35), light, 0, 0, HALF, face);
    for (const s of [-1, 1]) {
      box(0.7, ys - PLINTH, 0.35, light, s * (a + 0.35), PLINTH, HALF + 0.175, face);
      box(0.3, 0.35, 0.55, light, s * (a + 0.35), ys - 0.35, HALF + 0.27, face);
    }

    // Rectangular frame round the arch, with rosettes in the spandrels.
    const frameTop = ys + h + 1.3;
    box(2 * (a + 1.3) + 0.3, 0.3, 0.25, light, 0, frameTop, HALF + 0.125, face);
    for (const s of [-1, 1]) {
      box(0.3, frameTop - PLINTH, 0.25, light, s * (a + 1.3), PLINTH, HALF + 0.125, face);
      const rosette = add(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 16), light, s * 4.6, 19.2, HALF + 0.1, face);
      rosette.rotation.x = Math.PI / 2;
      const boss = add(new THREE.SphereGeometry(0.22, 10, 6), shade, s * 4.6, 19.2, HALF + 0.22, face);
      boss.scale.z = 0.6;
    }

    // The clock above each arch.
    const clockY = (frameTop + 0.3 + GROUND_TOP) / 2;
    const face0 = add(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 32), dial, 0, clockY, HALF + 0.08, face);
    face0.rotation.x = Math.PI / 2;
    const rim = add(new THREE.TorusGeometry(1.05, 0.12, 6, 32), shade, 0, clockY, HALF + 0.14, face);
    rim.rotation.z = 0.1;
    const hour = add(new THREE.BoxGeometry(0.08, 0.55, 0.04), deep, 0.12, clockY + 0.2, HALF + 0.17, face);
    hour.rotation.z = -0.5;
    const minute = add(new THREE.BoxGeometry(0.06, 0.8, 0.04), deep, -0.18, clockY + 0.33, HALF + 0.18, face);
    minute.rotation.z = 0.45;

    // First chhajja: a deep eave on a row of corbels.
    box(2 * HALF + 2.4, 0.35, 1.2, light, 0, GROUND_TOP, HALF + 0.6, face);
    for (let x = -HALF + 0.6; x <= HALF - 0.6; x += 0.9) box(0.25, 0.45, 1.0, shade, x, GROUND_TOP - 0.45, HALF + 0.5, face);

    // Upper storey: an arcade of nine pointed openings in front of a dark gallery.
    const span = 7.9;
    const upper = new THREE.Shape([new THREE.Vector2(-span, GROUND_TOP + 0.35), new THREE.Vector2(span, GROUND_TOP + 0.35), new THREE.Vector2(span, UPPER_TOP), new THREE.Vector2(-span, UPPER_TOP)]);
    const bay = (2 * span) / 9;
    for (let i = 0; i < 9; i++) upper.holes.push(archHole(-span + bay * (i + 0.5), 0.55, GROUND_TOP + 0.9, GROUND_TOP + 3.4, 1.1));
    add(extrude(upper, 0.7), stone, 0, 0, HALF - 1.0, face);
    for (let i = 0; i < 9; i++) box(1.1, 0.12, 0.3, light, -span + bay * (i + 0.5), GROUND_TOP + 0.9, HALF - 0.15, face);

    // Second chhajja and the pierced parapet with its little pinnacles.
    box(2 * HALF + 1.6, 0.3, 0.9, light, 0, UPPER_TOP, HALF - 0.1, face);
    for (let x = -HALF + 0.9; x <= HALF - 0.9; x += 0.8) box(0.2, 0.35, 0.7, shade, x, UPPER_TOP - 0.35, HALF - 0.05, face);
    const pspan = 7.8;
    const parapet = new THREE.Shape([new THREE.Vector2(-pspan, UPPER_TOP + 0.3), new THREE.Vector2(pspan, UPPER_TOP + 0.3), new THREE.Vector2(pspan, ROOF_TOP), new THREE.Vector2(-pspan, ROOF_TOP)]);
    const pbay = (2 * pspan) / 15;
    for (let i = 0; i < 15; i++) parapet.holes.push(archHole(-pspan + pbay * (i + 0.5), 0.3, UPPER_TOP + 0.7, UPPER_TOP + 1.5, 0.45, 4));
    add(extrude(parapet, 0.35), light, 0, 0, HALF - 0.6, face);
    box(2 * pspan, 0.15, 0.5, light, 0, ROOF_TOP, HALF - 0.42, face);
    for (let i = 0; i <= 15; i++) {
      const x = -pspan + pbay * i;
      box(0.18, 0.35, 0.18, light, x, ROOF_TOP + 0.15, HALF - 0.42, face);
      add(new THREE.ConeGeometry(0.11, 0.3, 4), light, x, ROOF_TOP + 0.65, HALF - 0.42, face);
    }
  }
  box(2 * HALF - 0.4, 0.3, 2 * HALF - 0.4, stone, 0, UPPER_TOP, 0);
  box(15.2, UPPER_TOP - GROUND_TOP - 0.35, 15.2, deep, 0, GROUND_TOP + 0.35, 0);

  // The roof mosque on the west side.
  box(4, 2.6, 12, stone, -6, UPPER_TOP + 0.3, 0);
  for (const z of [-3.5, 0, 3.5]) add(new THREE.SphereGeometry(1.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), light, -6, UPPER_TOP + 2.9, z);

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(minaret({ stone, light, shade, deep, brass }, sx * HALF, sz * HALF));

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return root;
}

function minaret({ stone, light, shade, deep, brass }, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const add = (geometry, material, y = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.y = y;
    g.add(m);
    return m;
  };
  const shaft = (r, y0, y1, sides = 12) => add(faceted(new THREE.CylinderGeometry(r, r, y1 - y0, sides)), stone, (y0 + y1) / 2);
  const band = (r, y, hgt = 0.25) => add(faceted(new THREE.CylinderGeometry(r, r, hgt, 12)), light, y + hgt / 2);
  const balcony = (r, R, y, rail) => {
    add(new THREE.CylinderGeometry(R, R - 0.15, 0.4, 24), light, y + 0.2);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const c = add(new THREE.BoxGeometry(0.28, 0.5, R - r + 0.1), shade, y - 0.25);
      c.position.x = Math.cos(a) * (r + R) * 0.5;
      c.position.z = Math.sin(a) * (r + R) * 0.5;
      c.rotation.y = -a + Math.PI / 2;
    }
    if (!rail) return;
    const n = Math.round((Math.PI * 2 * R) / 0.32);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = add(new THREE.BoxGeometry(0.09, 0.8, 0.09), light, y + 0.8);
      p.position.x = Math.cos(a) * (R - 0.12);
      p.position.z = Math.sin(a) * (R - 0.12);
    }
    const top = add(new THREE.TorusGeometry(R - 0.12, 0.06, 5, 40), light, y + 1.22);
    top.rotation.x = Math.PI / 2;
  };

  shaft(2.0, PLINTH, GROUND_TOP);
  for (const y of [6, ARCH.ys, 17.5]) band(2.12, y);
  balcony(2.0, 2.6, GROUND_TOP, false);
  shaft(1.9, GROUND_TOP + 0.4, UPPER_TOP);
  balcony(1.9, 2.45, UPPER_TOP, false);
  shaft(1.8, UPPER_TOP + 0.4, ROOF_TOP);
  band(2.0, ROOF_TOP, 0.35);
  // Two compact stages above the roof keep the minarets from looking drawn out.
  const B1 = ROOF_TOP + 5.6;
  const B2 = B1 + 4.8;
  shaft(1.5, ROOF_TOP + 0.35, B1);
  for (const y of [ROOF_TOP + 2.0, ROOF_TOP + 3.8]) band(1.62, y);
  balcony(1.5, 2.35, B1, true);
  shaft(1.3, B1 + 0.4, B2);
  band(1.42, (B1 + 0.4 + B2) / 2);
  balcony(1.3, 2.1, B2, true);

  // Drum with blind arches, a petal ring, the onion dome and its brass finial.
  add(faceted(new THREE.CylinderGeometry(1.15, 1.15, 2.2, 16)), stone, B2 + 1.5);
  for (let i = 0; i < 8; i++) {
    // On alternate faces of the 16-sided drum.
    const a = (i * Math.PI) / 4 + (3 * Math.PI) / 16;
    const shape = new THREE.Shape([new THREE.Vector2(-0.24, 0), ...archPoints(0.24, 1.1, 0.35, 0, 4), new THREE.Vector2(0.24, 0)]);
    const niche = add(new THREE.ShapeGeometry(shape), deep, B2 + 0.7);
    niche.position.x = Math.cos(a) * 1.13;
    niche.position.z = Math.sin(a) * 1.13;
    niche.rotation.y = Math.PI / 2 - a;
  }
  add(new THREE.CylinderGeometry(1.38, 1.25, 0.25, 24), light, B2 + 2.7);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const petal = add(new THREE.SphereGeometry(0.45, 8, 6), light, B2 + 3.05);
    petal.scale.set(0.55, 0.9, 0.2);
    // Leaves cupping the base of the dome.
    petal.position.x = Math.cos(a) * 1.33;
    petal.position.z = Math.sin(a) * 1.33;
    petal.rotation.order = 'YXZ';
    petal.rotation.y = Math.PI / 2 - a;
    petal.rotation.x = -0.3;
  }
  const profile = [
    [0, 0], [1.25, 0], [1.48, 0.4], [1.6, 1.0], [1.55, 1.7], [1.28, 2.4], [0.85, 3.0], [0.4, 3.5], [0.14, 3.85], [0, 3.95],
  ].map(([r, y]) => new THREE.Vector2(r * 0.85, y));
  add(new THREE.LatheGeometry(profile, 28), light, B2 + 2.9);
  add(new THREE.SphereGeometry(0.22, 12, 8), brass, B2 + 7.0);
  add(new THREE.SphereGeometry(0.15, 12, 8), brass, B2 + 7.5);
  add(new THREE.ConeGeometry(0.07, 1.6, 8), brass, B2 + 8.4);
  return g;
}
