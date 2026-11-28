import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';
import { createGatewayOfIndia } from './gateway.js';
import { createCharminar } from './charminar.js';
import { createShaniwarWada } from './shaniwar.js';
import { cast, smoothBox, smoothCyl, smoothSphere } from './smooth.js';

const mat = (hex, rough = 0.86, metal = 0.02) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.3 });

function midrise(w, h, d, wallHex, roofHex) {
  const g = new THREE.Group();
  const wall = mat(wallHex, 0.88);
  const body = smoothBox(w, h, d, wall, { radius: 0.06, segments: 5 });
  body.position.y = h / 2;
  g.add(body);
  for (let band = 1; band < Math.floor(h / 2.2); band++) {
    const ledge = smoothBox(w * 1.04, 0.08, d * 1.04, mat(wallHex, 0.92), { radius: 0.02, segments: 3 });
    ledge.position.y = band * 2.2;
    g.add(ledge);
  }
  const roof = smoothBox(w * 1.06, 0.32, d * 1.06, mat(roofHex, 0.9), { radius: 0.04, segments: 4 });
  roof.position.y = h + 0.16;
  g.add(roof);
  const cols = Math.max(2, Math.floor(w / 0.75));
  const rows = Math.max(2, Math.floor(h / 0.95));
  const winM = new THREE.MeshStandardMaterial({
    color: '#1a2230',
    emissive: '#ff9a55',
    emissiveIntensity: 0.04,
    roughness: 0.35,
  });
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.5), winM);
      win.position.set(
        -w / 2 + 0.45 + c * ((w - 0.9) / Math.max(1, cols - 1)),
        0.75 + r * ((h - 1.2) / Math.max(1, rows - 1)),
        d / 2 + 0.02,
      );
      g.add(win);
    }
  }
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 1.05),
    mat('#3a2a22', 0.8),
  );
  door.position.set(0, 0.58, d / 2 + 0.03);
  g.add(door);
  if (h > 3.2) {
    const balc = smoothBox(w * 0.72, 0.08, 0.55, mat(roofHex, 0.85), { radius: 0.02, segments: 2 });
    balc.position.set(0, h * 0.55, d / 2 + 0.22);
    g.add(balc);
    const rail = smoothBox(w * 0.7, 0.35, 0.04, mat('#c8c4bc', 0.5, 0.3), { radius: 0.02, segments: 2 });
    rail.position.set(0, h * 0.55 + 0.22, d / 2 + 0.46);
    g.add(rail);
  }
  if (h > 5) {
    const tank = smoothCyl(0.35, 0.35, 0.55, mat('#8a9aa8'), 32);
    tank.position.set(w * 0.2, h + 0.6, -d * 0.15);
    g.add(tank);
  }
  return g;
}

function lampPost(hex = '#ffb46b') {
  const g = new THREE.Group();
  const pole = smoothCyl(0.05, 0.07, 3.6, mat('#2a2a28', 0.6, 0.2), 24);
  pole.position.y = 1.8;
  g.add(pole);
  const arm = smoothCyl(0.03, 0.03, 0.7, mat('#2a2a28', 0.6, 0.2), 16);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.25, 3.45, 0);
  g.add(arm);
  const bulb = smoothSphere(0.14, new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, roughness: 0.5 }), {
    width: 32,
    height: 24,
  });
  bulb.position.set(0.55, 3.35, 0);
  g.add(bulb);
  const light = new THREE.PointLight(hex, 0.35, 8, 2);
  light.position.copy(bulb.position);
  g.add(light);
  return g;
}

function palm(seed = 1) {
  const random = rng(seed);
  const g = new THREE.Group();
  const bark = mat('#8a7559', 0.92);
  let y = 0;
  let x = 0;
  for (let i = 0; i < 12; i++) {
    const seg = smoothCyl(0.14 - i * 0.006, 0.17 - i * 0.006, 0.55, bark, 24);
    x += (random() - 0.32) * 0.07;
    y += 0.52;
    seg.position.set(x, y, 0);
    seg.rotation.z = x * 0.18;
    g.add(seg);
  }
  const leafM = new THREE.MeshStandardMaterial({
    color: '#3d6b32',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  for (let f = 0; f < 8; f++) {
    const frond = new THREE.Group();
    const geo = new THREE.PlaneGeometry(0.28, 2.6, 2, 10);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const t = pos.getY(k) + 1.6;
      const u = pos.getX(k);
      const w = Math.sin(Math.PI * Math.min(1, t / 3.2)) * 0.45;
      pos.setXYZ(k, u * w * 1.1, -t * t * 0.22, t);
    }
    geo.computeVertexNormals();
    const leaf = cast(new THREE.Mesh(geo, leafM));
    frond.add(leaf);
    frond.position.set(x, y + 0.2, 0);
    frond.rotation.set(0.9 + random() * 0.25, (f / 8) * Math.PI * 2, 0);
    g.add(frond);
  }
  return g;
}

/** Dense Mumbai waterfront with detailed Gateway. */
export function mumbaiWaterfront() {
  const g = new THREE.Group();
  const random = rng(91);

  const gate = createGatewayOfIndia();
  gate.position.set(0, 0, 2);
  g.add(gate);

  const prom = smoothBox(28, 0.35, 12, mat('#8f8a82', 0.95), { radius: 0.04, segments: 4 });
  prom.position.set(0, 0.1, 12);
  g.add(prom);
  for (let i = 0; i < 14; i++) {
    const post = smoothCyl(0.06, 0.06, 1.0, mat('#4a4844'), 16);
    post.position.set(-13 + i * 2, 0.7, 17.5);
    g.add(post);
  }
  const rail = smoothBox(28, 0.08, 0.08, mat('#4a4844', 0.5, 0.3), { radius: 0.02, segments: 3 });
  rail.position.set(0, 1.15, 17.5);
  g.add(rail);

  const palettes = ['#e8dcc8', '#d5c8b4', '#cfc8bc', '#e2d2bc', '#b8c0c4'];
  const roofs = ['#6b3a32', '#3f4a52', '#8a5a3a', '#5a4a42'];
  for (let i = 0; i < 28; i++) {
    const row = Math.floor(i / 7);
    const col = i % 7;
    const h = 5 + random() * 11 + (row === 0 ? 2 : 0);
    const b = midrise(2.6 + random() * 1.8, h, 2.4 + random() * 1.2, palettes[i % palettes.length], roofs[i % roofs.length]);
    b.position.set((col - 3) * 3.6 + (random() - 0.5) * 0.5, 0, -9 - row * 3.8 + (random() - 0.5));
    g.add(b);
  }

  for (let i = 0; i < 9; i++) {
    const lamp = lampPost('#ffb07a');
    lamp.position.set(-12 + i * 3, 0, 16.5);
    g.add(lamp);
  }

  for (let i = 0; i < 6; i++) {
    const p = palm(20 + i);
    const side = i < 3 ? -1 : 1;
    const k = i % 3;
    p.position.set(side * (10 + k * 2.2), 0, 8 + k * 2);
    p.scale.setScalar(0.9 + random() * 0.25);
    g.add(p);
  }

  const road = smoothBox(30, 0.12, 4, mat('#3a3a3a', 0.95), { radius: 0.02, segments: 3 });
  road.position.set(0, 0.2, -5.5);
  g.add(road);

  g.scale.setScalar(1.55);
  return g;
}

/** Pune — Shaniwar Wada facing the river, wadas behind. */
export function puneFort() {
  const g = new THREE.Group();
  const random = rng(17);
  const wada = createShaniwarWada();
  wada.position.set(0, 0, -1);
  g.add(wada);

  for (let i = 0; i < 8; i++) {
    const h = 2.4 + random() * 2.2;
    const b = midrise(2.1 + random() * 0.6, h, 2.2, '#e8d7bc', '#a33b2c');
    b.position.set(-7 + (i % 4) * 4.6, 0, -14 - Math.floor(i / 4) * 4);
    g.add(b);
  }
  for (let i = 0; i < 5; i++) {
    const lamp = lampPost('#cfe8e0');
    lamp.position.set(-8 + i * 4, 0, 6);
    g.add(lamp);
  }
  g.scale.setScalar(1.15);
  return g;
}

export function hyderabadQuarter() {
  const g = new THREE.Group();
  const random = rng(44);
  const landmark = createCharminar();
  landmark.position.set(0, 0, 0);
  g.add(landmark);

  const plaza = smoothCyl(9, 9, 0.3, mat('#c4b49a', 0.95), 64);
  plaza.position.y = 0.1;
  g.add(plaza);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 11 + (i % 3) * 2.5;
    const b = midrise(2.0 + random(), 3 + random() * 5, 2.0, '#efe0c8', '#b85a3a');
    b.position.set(Math.cos(a) * r, 0, Math.sin(a) * r - 2);
    b.rotation.y = -a + Math.PI;
    g.add(b);
  }
  for (let i = 0; i < 6; i++) {
    const lamp = lampPost('#ffd27a');
    lamp.position.set(Math.cos(i) * 7, 0, Math.sin(i) * 7 + 2);
    g.add(lamp);
  }
  g.scale.setScalar(1.2);
  return g;
}

/** One grey house — childhood bank. Flat roof, grey plaster, no glow. */
function greyHouse() {
  const g = new THREE.Group();
  const wall = mat('#8d8a86', 0.92);
  const trim = mat('#6e6b67', 0.9);
  const glass = new THREE.MeshStandardMaterial({ color: '#2a3338', roughness: 0.4, metalness: 0.05, emissive: '#000000', emissiveIntensity: 0 });
  const body = smoothBox(7.2, 5.4, 6.4, wall, { radius: 0.06, segments: 4 });
  body.position.y = 2.7;
  g.add(body);
  const parapet = smoothBox(7.5, 0.45, 6.7, trim, { radius: 0.04, segments: 3 });
  parapet.position.y = 5.55;
  g.add(parapet);
  const slab = smoothBox(7.6, 0.18, 6.8, trim, { radius: 0.02, segments: 2 });
  slab.position.y = 5.2;
  g.add(slab);
  const door = smoothBox(1.1, 2.15, 0.12, mat('#4a4038', 0.85), { radius: 0.03, segments: 2 });
  door.position.set(0, 1.15, 3.26);
  g.add(door);
  const balcony = smoothBox(2.4, 0.12, 0.9, trim, { radius: 0.02, segments: 2 });
  balcony.position.set(1.6, 3.15, 3.5);
  g.add(balcony);
  for (const [x, y] of [
    [-2.1, 1.5],
    [2.1, 1.5],
    [-2.1, 3.7],
    [-0.2, 3.7],
    [1.6, 3.7],
  ]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.05), glass);
    win.position.set(x, y, 3.22);
    g.add(win);
  }
  return g;
}

export function childhoodVillage() {
  const g = new THREE.Group();
  g.add(greyHouse());
  g.scale.setScalar(1.15);
  return g;
}

export function cityFor(id) {
  if (id === 'mumbai') return mumbaiWaterfront();
  if (id === 'pune') return puneFort();
  if (id === 'hyderabad') return hyderabadQuarter();
  return childhoodVillage();
}
