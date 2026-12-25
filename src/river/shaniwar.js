import * as THREE from 'three';
import { archPoints } from './charminar.js';
import { masonryMaterial } from './masonry.js';

/*
 * Shaniwar Wada, Pune, in metres with the enclosure compressed to fit the bank. What survives
 * today: basalt-and-brick walls with Maratha kangura battlements, nine bastions, the Delhi
 * Darwaza with its spiked teak doors and nagarkhana gallery, the plinths of the palace that
 * burned in 1828, and the lotus-shaped Hazari Karanje fountain. The gate faces +z.
 */

const W = 64;
const D = 48;
const WALL_H = 11;
const STONE_H = 5;
const T = 3;
const GATE = { w: 16, d: 9, h: 19, a: 3.75, spring: 7.5, rise: 4.5, recess: 1.6 };

function extrude(shape, depth) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
}

export function createShaniwarWada() {
  const root = new THREE.Group();
  const basalt = masonryMaterial('#6a645e', { course: 0.62, joint: 0.42 });
  const brick = masonryMaterial('#8a7262', { course: 0.36, joint: 0.26 });
  const light = masonryMaterial('#a59c90', { streaks: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3226', roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#2c1e16', roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: '#5a5754', roughness: 0.45, metalness: 0.75 });
  const deep = new THREE.MeshStandardMaterial({ color: '#241c16', roughness: 1 });
  const lawn = new THREE.MeshStandardMaterial({ color: '#5f8a42', roughness: 0.95 });
  const gravel = new THREE.MeshStandardMaterial({ color: '#b9a888', roughness: 0.98 });
  const water = new THREE.MeshStandardMaterial({ color: '#2f6a78', roughness: 0.08, metalness: 0.3 });

  const add = (geometry, material, x = 0, y = 0, z = 0, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y + h / 2, z, parent);

  // Kangura: the pointed Maratha merlon, with an arrow slit.
  const kangura = new THREE.Shape([new THREE.Vector2(-0.55, 0), new THREE.Vector2(0.55, 0), ...archPoints(0.55, 0.85, 0.98, 0, 5).reverse()]);
  kangura.holes.push(new THREE.Path([new THREE.Vector2(-0.07, 0.3), new THREE.Vector2(-0.07, 0.85), new THREE.Vector2(0.07, 0.85), new THREE.Vector2(0.07, 0.3)]));
  const kanguraGeo = extrude(kangura, 0.6).translate(0, 0, -0.3);
  const battlements = (length, parent, y, z) => {
    const n = Math.floor(length / 1.5);
    for (let i = 0; i < n; i++) add(kanguraGeo, brick, -length / 2 + (i + 0.5) * (length / n), y, z, parent);
  };

  // A wall run between two points, listed so that the outside is on the right when walking it:
  // basalt below, brick above, a walkway, an inner parapet and battlements on the outer edge.
  const wall = (x0, z0, x1, z1) => {
    const g = new THREE.Group();
    const L = Math.hypot(x1 - x0, z1 - z0);
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    g.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    root.add(g);
    box(L, STONE_H, T, basalt, 0, 0, 0, g);
    box(L, 0.4, T + 0.3, light, 0, STONE_H, 0, g);
    box(L, WALL_H - STONE_H - 0.4, T - 0.3, brick, 0, STONE_H + 0.4, 0, g);
    box(L, 0.9, 0.35, brick, 0, WALL_H, -(T - 0.3) / 2 + 0.17, g);
    battlements(L, g, WALL_H, (T - 0.3) / 2 - 0.3);
  };

  const bastion = (x, z, r, h) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    root.add(g);
    add(new THREE.CylinderGeometry(r, r * 1.08, STONE_H + 1, 16), basalt, 0, (STONE_H + 1) / 2, 0, g);
    add(new THREE.CylinderGeometry(r * 1.02 + 0.2, r * 1.02 + 0.2, 0.4, 16), light, 0, STONE_H + 1.2, 0, g);
    add(new THREE.CylinderGeometry(r * 0.97, r, h - STONE_H - 1.4, 16), brick, 0, (h + STONE_H + 1.4) / 2, 0, g);
    add(new THREE.CylinderGeometry(r * 0.97 + 0.15, r * 0.97 + 0.15, 0.3, 16), light, 0, h - 0.15, 0, g);
    const n = Math.round((Math.PI * 2 * r) / 1.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = add(kanguraGeo, brick, Math.cos(a) * (r * 0.97 - 0.2), h, Math.sin(a) * (r * 0.97 - 0.2), g);
      m.rotation.y = Math.PI / 2 - a;
    }
  };

  // Walls and nine bastions: the corners, mid-sides, the back, and two flanking the Delhi Darwaza.
  const gz = D / 2 + T / 2;
  const flank = GATE.w / 2 + 5.5;
  wall(W / 2, -D / 2, -W / 2, -D / 2);
  wall(-W / 2, -D / 2, -W / 2, D / 2);
  wall(W / 2, D / 2, W / 2, -D / 2);
  wall(-W / 2, D / 2, -flank, D / 2);
  wall(flank, D / 2, W / 2, D / 2);
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) bastion(x, z, 5.5, 14);
  for (const [x, z] of [[-W / 2, 0], [W / 2, 0], [0, -D / 2]]) bastion(x, z, 4.5, 13);
  for (const s of [-1, 1]) bastion(s * flank, gz, 6, 17);

  // Delhi Darwaza.
  const gate = new THREE.Group();
  gate.position.set(0, 0, gz);
  root.add(gate);
  const { w, d, h, a, spring, rise, recess } = GATE;
  const front = d / 2;
  const back = front - recess;
  box(w, STONE_H, d - recess, basalt, 0, 0, (back - d / 2) / 2, gate);
  box(w, h - STONE_H, d - recess, brick, 0, STONE_H, (back - d / 2) / 2, gate);
  // Front screen: stone jambs below, brick above with the great arch and the nagarkhana windows.
  for (const s of [-1, 1]) box(w / 2 - a, STONE_H, recess, basalt, s * (w / 2 + a) / 2, 0, back + recess / 2, gate);
  const screen = new THREE.Shape([
    new THREE.Vector2(-w / 2, STONE_H), new THREE.Vector2(-a, STONE_H), ...archPoints(a, spring, rise, 0, 16),
    new THREE.Vector2(a, STONE_H), new THREE.Vector2(w / 2, STONE_H), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h),
  ]);
  for (let i = 0; i < 5; i++) {
    const cx = (i - 2) * 2.4;
    screen.holes.push(new THREE.Path([new THREE.Vector2(cx - 0.65, 13.8), new THREE.Vector2(cx + 0.65, 13.8), ...archPoints(0.65, 15.8, 0.8, 0, 5).map((p) => p.setX(p.x + cx)).reverse()]));
  }
  add(extrude(screen, recess), brick, 0, 0, back, gate);
  for (const s of [-1, 1]) box(w / 2 - a + 0.2, 0.4, recess + 0.3, light, s * (a + (w / 2 - a + 0.2) / 2), STONE_H, back + recess / 2, gate);
  const outer = archPoints(a, spring, rise, 0.6, 16);
  const inner = archPoints(a, spring, rise, 0, 16).reverse();
  add(extrude(new THREE.Shape([...outer, ...inner]), 0.25), light, 0, 0, front, gate);
  for (const s of [-1, 1]) box(0.6, spring - STONE_H - 0.4, 0.25, light, s * (a + 0.3), STONE_H + 0.4, front + 0.125, gate);

  // Teak doors with iron straps and the 72 spikes set against elephants, and the wicket.
  const tympanum = new THREE.Shape([new THREE.Vector2(-a, spring), ...archPoints(a, spring, rise, 0, 16).slice(1, -1), new THREE.Vector2(a, spring)]);
  add(new THREE.ShapeGeometry(tympanum), darkWood, 0, 0, back + 0.02, gate);
  const spike = new THREE.ConeGeometry(0.07, 0.35, 6).rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    const cx = s * (a / 2);
    box(a - 0.06, spring, 0.3, wood, cx, 0, back + 0.15, gate);
    for (let r = 0; r < 7; r++) box(a - 0.2, 0.12, 0.05, iron, cx, 0.6 + r * 1.1, back + 0.33, gate);
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) add(spike, iron, cx + (c - 2.5) * 0.55, 2.2 + r * 0.9, back + 0.5, gate);
    }
  }
  box(1.0, 1.9, 0.06, darkWood, a / 2 + 0.6, 0, back + 0.34, gate);

  // Nagarkhana: a dark gallery behind the windows, a wooden rail, brackets and a sloping eave.
  box(w - 2, 3, 0.02, deep, 0, 13.6, back + 0.02, gate);
  box(12.6, 0.12, 0.08, wood, 0, 14.6, front + 0.1, gate);
  box(12.8, 0.25, 0.7, wood, 0, 13.55, front + 0.3, gate);
  for (let i = 0; i < 7; i++) box(0.2, 0.6, 0.6, darkWood, (i - 3) * 2.1, 12.95, front + 0.3, gate);
  const eave = box(13.6, 0.22, 1.6, wood, 0, 17.2, front + 0.55, gate);
  eave.rotation.x = 0.28;
  battlements(w, gate, h, front - 0.4);

  // Inside: lawns, gravel walks, the palace plinths and the Hazari Karanje.
  box(W - T, 0.12, D - T, lawn, 0, 0, 0);
  box(3, 0.16, D - T, gravel, 0, 0, 0);
  box(W - T, 0.16, 3, gravel, 0, 0, 2);
  for (const [x, z, pw, pd] of [[-16, -10, 18, 12], [16, -10, 14, 14], [0, -18, 24, 6]]) {
    box(pw, 0.7, pd, basalt, x, 0, z);
    box(pw - 1.6, 0.6, pd - 1.6, basalt, x, 0.7, z);
    for (let i = 0; i < Math.floor(pw / 3); i++) {
      for (let j = 0; j < Math.floor(pd / 3); j++) {
        box(0.55, 0.45, 0.55, light, x - pw / 2 + 2 + i * 3, 1.3, z - pd / 2 + 2 + j * 3);
      }
    }
  }
  const fountain = new THREE.Group();
  fountain.position.set(0, 0, 10);
  root.add(fountain);
  const rim = new THREE.Shape().absarc(0, 0, 5.4, 0, Math.PI * 2);
  rim.holes.push(new THREE.Path().absarc(0, 0, 4.8, 0, Math.PI * 2, true));
  add(new THREE.ExtrudeGeometry(rim, { depth: 0.6, bevelEnabled: false, curveSegments: 32 }).rotateX(-Math.PI / 2), basalt, 0, 0, 0, fountain);
  add(new THREE.CircleGeometry(4.8, 32).rotateX(-Math.PI / 2), water, 0, 0.45, 0, fountain);
  const petalShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0.9), new THREE.Vector2(0.4, 1.7), new THREE.Vector2(0, 2.3), new THREE.Vector2(-0.4, 1.7), new THREE.Vector2(-0.55, 0.9)]);
  const petalGeo = extrude(petalShape, 0.25).rotateX(-Math.PI / 2);
  for (const [n, r, tilt, y, scale] of [[16, 1.6, 0.25, 0.6, 1], [8, 0.6, 0.7, 0.75, 0.7]]) {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + (n === 8 ? Math.PI / 8 : 0);
      const p = add(petalGeo, light, Math.cos(ang) * r, y, Math.sin(ang) * r, fountain);
      p.scale.setScalar(scale);
      p.rotation.order = 'YXZ';
      p.rotation.y = Math.PI / 2 - ang + Math.PI;
      p.rotation.x = tilt;
    }
  }
  add(new THREE.CylinderGeometry(0.25, 0.35, 1.4, 12), light, 0, 1.0, 0, fountain);
  add(new THREE.CylinderGeometry(0.7, 0.2, 0.3, 16), light, 0, 1.8, 0, fountain);

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return root;
}
