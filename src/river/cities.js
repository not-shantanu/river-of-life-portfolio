import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';
import { createGatewayOfIndia } from './gateway.js';
import { createCharminar } from './charminar.js';

const mat = (hex, rough = 0.86, metal = 0.04) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });

function cast(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function midrise(w, h, d, wallHex, roofHex) {
  const g = new THREE.Group();
  const wall = mat(wallHex, 0.88);
  // Higher segment boxes + ledge bands so facades aren't one flat slab.
  const body = cast(new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 2, Math.max(2, Math.floor(h)), 2), wall));
  body.position.y = h / 2;
  g.add(body);
  for (let band = 1; band < Math.floor(h / 2.2); band++) {
    const ledge = cast(new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.08, d * 1.04, 2, 1, 2), mat(wallHex, 0.92)));
    ledge.position.y = band * 2.2;
    g.add(ledge);
  }
  const roof = cast(new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.32, d * 1.06, 2, 1, 2), mat(roofHex, 0.9)));
  roof.position.y = h + 0.16;
  g.add(roof);
  const cols = Math.max(2, Math.floor(w / 0.75));
  const rows = Math.max(2, Math.floor(h / 0.95));
  const winM = new THREE.MeshStandardMaterial({
    color: '#1a2230',
    emissive: '#ff9a55',
    emissiveIntensity: 0.2,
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
  if (h > 5) {
    const tank = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.55, 16), mat('#8a9aa8')));
    tank.position.set(w * 0.2, h + 0.6, -d * 0.15);
    g.add(tank);
  }
  return g;
}

function lampPost(hex = '#ffb46b') {
  const g = new THREE.Group();
  const pole = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 16), mat('#2a2a28', 0.6, 0.2)));
  pole.position.y = 1.8;
  g.add(pole);
  const arm = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 10), mat('#2a2a28', 0.6, 0.2)));
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.25, 3.45, 0);
  g.add(arm);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 20, 16),
    new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.8, roughness: 0.25 }),
  );
  bulb.position.set(0.55, 3.35, 0);
  g.add(bulb);
  const light = new THREE.PointLight(hex, 1.4, 12, 2);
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
  for (let i = 0; i < 10; i++) {
    const seg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.14 - i * 0.006, 0.17 - i * 0.006, 0.62, 8), bark));
    x += (random() - 0.32) * 0.07;
    y += 0.58;
    seg.position.set(x, y, 0);
    seg.rotation.z = x * 0.18;
    g.add(seg);
  }
  const leafM = new THREE.MeshStandardMaterial({
    color: '#3d6b32',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  for (let f = 0; f < 12; f++) {
    const frond = new THREE.Group();
    // Long tapered frond built from a bent plane strip.
    const geo = new THREE.PlaneGeometry(0.55, 3.2, 1, 6);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const t = pos.getY(k) + 1.6;
      const u = pos.getX(k);
      const w = Math.sin(Math.PI * Math.min(1, t / 3.2)) * 0.45;
      pos.setXYZ(k, u * w * 2, -t * t * 0.12, t);
    }
    geo.computeVertexNormals();
    const leaf = cast(new THREE.Mesh(geo, leafM));
    frond.add(leaf);
    frond.position.set(x, y + 0.2, 0);
    frond.rotation.set(0.35 + random() * 0.25, (f / 12) * Math.PI * 2, 0.15);
    g.add(frond);
  }
  return g;
}

/** Dense Mumbai waterfront with detailed Gateway. */
export function mumbaiWaterfront() {
  const g = new THREE.Group();
  const random = rng(91);

  const gate = createGatewayOfIndia();
  // Arch faces +Z (toward the river / camera approach).
  gate.position.set(0, 0, 2);
  g.add(gate);

  // Stone promenade in front of the arch
  const prom = cast(new THREE.Mesh(new THREE.BoxGeometry(28, 0.35, 12), mat('#8f8a82', 0.95)));
  prom.position.set(0, 0.1, 12);
  g.add(prom);
  for (let i = 0; i < 14; i++) {
    const post = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), mat('#4a4844')));
    post.position.set(-13 + i * 2, 0.7, 17.5);
    g.add(post);
  }
  const rail = cast(new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 0.08), mat('#4a4844', 0.5, 0.3)));
  rail.position.set(0, 1.15, 17.5);
  g.add(rail);

  // Building mass behind Gateway (Colaba / Apollo Bunder feel)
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

  // Palms frame the Gateway — never block the arch.
  for (let i = 0; i < 6; i++) {
    const p = palm(20 + i);
    const side = i < 3 ? -1 : 1;
    const k = i % 3;
    p.position.set(side * (10 + k * 2.2), 0, 8 + k * 2);
    p.scale.setScalar(0.9 + random() * 0.25);
    g.add(p);
  }

  // Road strip
  const road = cast(new THREE.Mesh(new THREE.BoxGeometry(30, 0.12, 4), mat('#3a3a3a', 0.95)));
  road.position.set(0, 0.2, -5.5);
  g.add(road);

  g.scale.setScalar(1.55);
  return g;
}

/** Pune — fort wall + tiled colonial/Deccan houses. */
export function puneFort(side = -1) {
  const g = new THREE.Group();
  const random = rng(17);
  const stone = mat('#7a7368', 0.9);

  const wall = cast(new THREE.Mesh(new THREE.BoxGeometry(22, 4.2, 1.8, 4, 2, 2), stone));
  wall.position.set(0, 2.1, -2);
  g.add(wall);
  for (let i = 0; i < 11; i++) {
    const merlon = cast(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 2.0, 2, 1, 2), stone));
    merlon.position.set(-10 + i * 2, 4.65, -2);
    g.add(merlon);
  }
  const gateDark = cast(new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.4, 2.0, 2, 2, 2), mat('#2a221c')));
  gateDark.position.set(0, 1.7, -1.7);
  g.add(gateDark);
  // Smooth arch over the gate
  const gateArch = cast(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.28, 12, 36, Math.PI), stone));
  gateArch.rotation.z = Math.PI;
  gateArch.position.set(0, 3.3, -0.7);
  g.add(gateArch);
  for (const bx of [-11, 11]) {
    const bast = cast(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 5.0, 28), stone));
    bast.position.set(bx, 2.5, -2);
    g.add(bast);
    const cap = cast(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.35, 28), stone));
    cap.position.set(bx, 5.15, -2);
    g.add(cap);
  }

  for (let i = 0; i < 12; i++) {
    const h = 2.6 + random() * 2.8;
    const b = midrise(2.2 + random(), h, 2.4, '#e8d7bc', '#a33b2c');
    b.position.set(-8 + (i % 6) * 3.2, 0, -6 - Math.floor(i / 6) * 3.5);
    g.add(b);
  }
  for (let i = 0; i < 5; i++) {
    const lamp = lampPost('#cfe8e0');
    lamp.position.set(-6 + i * 3.5, 0, 1);
    g.add(lamp);
  }
  g.scale.setScalar(1.25);
  return g;
}

export function hyderabadQuarter() {
  const g = new THREE.Group();
  const random = rng(44);
  const landmark = createCharminar();
  landmark.position.set(0, 0, 0);
  g.add(landmark);

  const plaza = cast(new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.3, 32), mat('#c4b49a', 0.95)));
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

export function childhoodVillage() {
  const g = new THREE.Group();
  const random = rng(3);
  for (let i = 0; i < 6; i++) {
    const b = midrise(2.6 + random() * 0.8, 2.0 + random() * 1.4, 2.4, '#efe2cc', '#9a3a2c');
    b.position.set((i % 3) * 3.4 - 3.4, 0, Math.floor(i / 3) * 3.8 - 1);
    b.rotation.y = (random() - 0.5) * 0.25;
    g.add(b);
  }
  // Courtyard tree
  const trunk = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.8, 8), mat('#6b5640')));
  trunk.position.set(1.2, 1.4, 3.2);
  g.add(trunk);
  for (let i = 0; i < 5; i++) {
    const blob = cast(new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + random() * 0.4, 1), mat('#4f7a38')));
    blob.position.set(1.2 + (random() - 0.5), 3.2 + random() * 0.8, 3.2 + (random() - 0.5));
    g.add(blob);
  }
  g.scale.setScalar(1.35);
  return g;
}

export function cityFor(id) {
  if (id === 'mumbai') return mumbaiWaterfront();
  if (id === 'pune') return puneFort();
  if (id === 'hyderabad') return hyderabadQuarter();
  return childhoodVillage();
}
