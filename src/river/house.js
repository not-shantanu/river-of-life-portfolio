import * as THREE from 'three';
import { rng } from '../lib/jsnoise.js';
import { masonryMaterial } from './masonry.js';

// The family house in Abhyudaya Kabra Nagar, from its street elevation. Metres; facade faces +z at z = 0.

const GROOVE = 0.3;

function canvasTexture(w, h, draw, { repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Horizontal-grooved facade cladding; one texture tile is one groove pitch. */
function claddingTexture() {
  return canvasTexture(
    64,
    64,
    (c, w, h) => {
      c.fillStyle = '#e4ddcd';
      c.fillRect(0, 0, w, h);
      const random = rng(5);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(${random() < 0.5 ? '120,110,95' : '255,255,250'},${0.05 + random() * 0.05})`;
        c.fillRect(random() * w, random() * h, 1 + random() * 3, 1);
      }
      c.fillStyle = 'rgba(70,62,52,0.7)';
      c.fillRect(0, 0, w, 3);
      c.fillStyle = 'rgba(255,255,248,0.5)';
      c.fillRect(0, 3, w, 2);
      const shade = c.createLinearGradient(0, 5, 0, h);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(60,50,40,0.08)');
      c.fillStyle = shade;
      c.fillRect(0, 5, w, h - 5);
    },
    { repeat: true },
  );
}

function nameplateTexture() {
  return canvasTexture(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const text = '॥ अभ्युदय ॥';
    const font = (px) => `bold ${px}px "Kohinoor Devanagari", "Devanagari Sangam MN", "Noto Sans Devanagari", "Mangal", sans-serif`;
    c.font = font(200);
    c.font = font(Math.min(200, Math.floor((200 * (w - 48)) / c.measureText(text).width)));
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#7a3208';
    c.fillText(text, w / 2 + 6, h / 2 + 8);
    c.fillStyle = '#f0741c';
    c.fillText(text, w / 2, h / 2);
  });
}

/** White gate panel with a climbing floral cut-out. */
function floralTexture() {
  return canvasTexture(128, 768, (c, w, h) => {
    c.fillStyle = '#f1efe9';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3a3a38';
    c.fillStyle = '#3a3a38';
    c.lineWidth = 3;
    c.beginPath();
    for (let y = 20; y <= h - 20; y += 4) {
      const x = w / 2 + Math.sin(y * 0.02) * 26;
      if (y === 20) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    for (let y = 50; y < h - 30; y += 46) {
      const x = w / 2 + Math.sin(y * 0.02) * 26;
      const side = Math.cos(y * 0.02) > 0 ? 1 : -1;
      for (const s of [side, -side]) {
        c.save();
        c.translate(x, y);
        c.rotate(s * 0.9 - 0.3);
        c.beginPath();
        c.ellipse(s * 16, 0, 16, 5, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      if ((y / 46) % 3 < 1) {
        c.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          c.ellipse(x + side * 30 + Math.cos(a) * 7, y - 10 + Math.sin(a) * 7, 6, 3.5, a, 0, Math.PI * 2);
        }
        c.fill();
      }
    }
  });
}

/** Box spanning the given extents, with UVs in metres so repeating textures keep their scale. */
function box(material, x0, x1, y0, y1, z0, z1, { metricUV = false } = {}) {
  const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  if (metricUV) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const across = Math.abs(nor.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, across / GROOVE, (pos.getY(i) + (y1 - y0) / 2 + y0) / GROOVE);
    }
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Oleander-like shrub: narrow leaves on radiating stems, normals rounded over the whole clump. */
function shrub(materials, seed, radius, height, count) {
  const random = rng(seed);
  const parts = materials.map(() => ({ pos: [], nor: [] }));
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * radius;
    const y = height * (0.15 + 0.85 * Math.pow(random(), 0.7)) * (1 - 0.45 * (r / radius) ** 2);
    const base = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    dir.set(Math.cos(a) * (0.4 + random() * 0.6), 0.5 + random() * 0.9, Math.sin(a) * (0.4 + random() * 0.6)).normalize();
    side.crossVectors(dir, up).normalize();
    if (side.lengthSq() < 0.5) side.set(1, 0, 0);
    const len = 0.22 + random() * 0.16;
    const wid = 0.025 + random() * 0.015;
    const tip = base.clone().addScaledVector(dir, len);
    const mid = base.clone().addScaledVector(dir, len * 0.45);
    const l = mid.clone().addScaledVector(side, wid);
    const rr = mid.clone().addScaledVector(side, -wid);
    const n = base.clone().setY((base.y - height * 0.45) * 0.8).normalize();
    const part = parts[i % parts.length];
    for (const p of [base, l, tip, base, tip, rr]) {
      part.pos.push(p.x, p.y, p.z);
      part.nor.push(n.x, n.y, n.z);
    }
  }
  const g = new THREE.Group();
  parts.forEach((part, k) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(part.nor, 3));
    const mesh = new THREE.Mesh(geo, materials[k]);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

export function createHouse() {
  const g = new THREE.Group();

  const frame = masonryMaterial('#5b5a57', { roughness: 0.98, streaks: 0.35 });
  const plaster = masonryMaterial('#ddd5c4', { roughness: 0.92, streaks: 0.7 });
  const white = masonryMaterial('#ece8df', { roughness: 0.9, streaks: 0.5 });
  const cladding = new THREE.MeshStandardMaterial({ map: claddingTexture(), roughness: 0.78 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1d2427', roughness: 0.18, metalness: 0.1 });
  const grille = new THREE.MeshStandardMaterial({ color: '#efeee8', roughness: 0.45, metalness: 0.35 });
  const iron = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.45, metalness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bcbc', roughness: 0.35, metalness: 0.8 });
  const floral = new THREE.MeshStandardMaterial({ map: floralTexture(), roughness: 0.5, metalness: 0.15 });
  const name = new THREE.MeshStandardMaterial({ map: nameplateTexture(), transparent: true, alphaTest: 0.35, roughness: 0.5 });
  const solar = new THREE.MeshStandardMaterial({ color: '#1f2c44', roughness: 0.25, metalness: 0.4 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#3f7a2e', roughness: 0.7, side: THREE.DoubleSide });
  const leafB = new THREE.MeshStandardMaterial({ color: '#5e9a3a', roughness: 0.7, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: '#6e4c33', roughness: 0.7 });
  const plastic = new THREE.MeshStandardMaterial({ color: '#1b1c1d', roughness: 0.55 });
  const concrete = masonryMaterial('#b8b2a6', { roughness: 0.95, streaks: 0 });

  /* ---------- Main two-storey block ---------- */
  const L = -4.0;
  const R = 1.6;
  const TOP = 7.4;
  const BACK = -9;
  g.add(box(plaster, L, R, 0, TOP - 0.2, BACK, -0.02));
  g.add(box(cladding, L + 0.6, R, 0, TOP - 0.5, -0.02, 0.0, { metricUV: true }));
  // Sand-faced frame standing proud of the cladding, wrapping the corner.
  g.add(box(frame, L - 0.06, L + 0.62, 0, TOP, -0.5, 0.18));
  g.add(box(frame, L - 0.06, R + 0.04, TOP - 0.55, TOP, -0.5, 0.18));
  g.add(box(frame, R - 0.62, R + 0.04, 3.0, TOP - 0.01, -0.5, 0.18));

  function framedWindow(cx, cy, ow, oh, z = 0) {
    const t = 0.24;
    const d = 0.34;
    const [x0, x1, y0, y1] = [cx - ow / 2, cx + ow / 2, cy - oh / 2, cy + oh / 2];
    g.add(box(frame, x0, x0 + t, y0, y1, z, z + d));
    g.add(box(frame, x1 - t, x1, y0, y1, z, z + d));
    g.add(box(frame, x0, x1, y1 - t, y1, z, z + d));
    g.add(box(frame, x0 - 0.04, x1 + 0.04, y0, y0 + t, z, z + d + 0.04));
    const [ix0, ix1, iy0, iy1] = [x0 + t, x1 - t, y0 + t, y1 - t];
    g.add(box(glass, ix0, ix1, iy0, iy1, z, z + 0.03));
    g.add(box(grille, ix0, ix1, (iy0 + iy1) / 2 - 0.03, (iy0 + iy1) / 2 + 0.03, z + 0.03, z + 0.08));
    const n = Math.round((ix1 - ix0) / 0.11);
    for (let i = 1; i < n; i++) {
      const x = ix0 + ((ix1 - ix0) * i) / n;
      g.add(box(grille, x - 0.012, x + 0.012, iy0, iy1, z + 0.1, z + 0.13));
    }
    for (const f of [0.2, 0.42, 0.62, 0.82]) {
      const y = iy0 + (iy1 - iy0) * f;
      g.add(box(grille, ix0, ix1, y - 0.014, y + 0.014, z + 0.12, z + 0.15));
    }
  }
  framedWindow(-1.2, 5.2, 2.0, 2.15);
  framedWindow(-0.9, 1.85, 2.25, 2.45);

  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.72), name);
  plate.position.set(-0.7, 3.62, 0.03);
  g.add(plate);

  // Side windows towards the lane.
  for (const [cz, cy] of [
    [-3.2, 1.9],
    [-6.6, 1.9],
    [-3.2, 5.2],
  ]) {
    g.add(box(frame, L - 0.2, L, cy - 0.7, cy + 0.7, cz - 0.6, cz + 0.6));
    g.add(box(glass, L - 0.24, L - 0.2, cy - 0.5, cy + 0.5, cz - 0.4, cz + 0.4));
  }

  /* ---------- Porch bay, with a room and terrace above ---------- */
  const PR = 5.2;
  const SLAB = 3.0;
  const FLOOR = SLAB + 0.36;
  const ROOM_FRONT = -1.3;
  const ROOM_BACK = -7.4;
  const ROOM_TOP = FLOOR + 3.05;
  const ROOF = ROOM_TOP + 0.18;
  g.add(box(plaster, R, PR, 0, SLAB, BACK, -3.2));
  g.add(box(white, R, PR - 0.6, 0, SLAB, -3.25, -3.2));
  g.add(box(concrete, R, PR + 1.2, 0, 0.08, -3.2, 3.2));
  g.add(box(plaster, PR - 0.5, PR, 0, SLAB, -3.2, -0.5));
  // The porch roof is the balcony floor; its edge carries the grey band.
  g.add(box(frame, R, PR - 0.5, SLAB, FLOOR, -3.2, 0.18));
  g.add(box(plaster, R, PR, SLAB, FLOOR, BACK, -3.2));
  g.add(box(frame, PR - 0.62, PR + 0.04, 0, 5.5, -0.5, 0.18));
  // Balcony parapet with its coping and the small Ganesh plaque.
  g.add(box(plaster, R, PR - 0.62, FLOOR, FLOOR + 1.0, -0.14, 0.04));
  g.add(box(white, R, PR - 0.62, FLOOR + 1.0, FLOOR + 1.08, -0.2, 0.1));
  const ganesh = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), iron);
  ganesh.position.set(PR - 1.05, FLOOR + 0.55, 0.05);
  g.add(ganesh);

  // Upper room set back behind the balcony: a door out to it and a window, each under a chajja.
  g.add(box(plaster, R, PR - 0.62, FLOOR, ROOM_TOP, ROOM_BACK, ROOM_FRONT));
  g.add(box(frame, 1.95, 3.0, FLOOR, FLOOR + 2.3, ROOM_FRONT, ROOM_FRONT + 0.1));
  g.add(box(wood, 2.07, 2.88, FLOOR, FLOOR + 2.18, ROOM_FRONT, ROOM_FRONT + 0.13));
  framedWindow(3.78, FLOOR + 1.45, 1.25, 1.35, ROOM_FRONT);
  g.add(box(white, 1.8, PR - 0.7, FLOOR + 2.4, FLOOR + 2.5, ROOM_FRONT, ROOM_FRONT + 0.6));
  // Side window towards the neighbour.
  g.add(box(frame, PR - 0.62, PR - 0.48, FLOOR + 0.8, FLOOR + 2.0, -4.9, -3.7));
  g.add(box(glass, PR - 0.5, PR - 0.46, FLOOR + 0.95, FLOOR + 1.85, -4.75, -3.85));
  // Roof slab with a drip edge, and a steel railing along its front.
  g.add(box(white, R - 0.02, PR - 0.55, ROOM_TOP, ROOF, ROOM_BACK - 0.1, ROOM_FRONT + 0.15));
  const railZ = ROOM_FRONT + 0.05;
  for (const y of [ROOF + 0.5, ROOF + 0.95]) g.add(box(steel, R + 0.08, PR - 0.68, y - 0.025, y + 0.025, railZ - 0.025, railZ + 0.025));
  for (let x = R + 0.1; x <= PR - 0.68; x += (PR - 0.78 - R) / 4) g.add(box(steel, x - 0.025, x + 0.025, ROOF, ROOF + 0.97, railZ - 0.025, railZ + 0.025));

  // Open terrace over the rear rooms, walled by a low parapet.
  g.add(box(plaster, R, PR, FLOOR, FLOOR + 0.9, BACK, BACK + 0.15));
  g.add(box(plaster, PR - 0.15, PR, FLOOR, FLOOR + 0.9, BACK, -0.5));

  // Stair head on the roof, with the black water tank on top.
  const sx0 = R + 0.1;
  const sx1 = R + 2.0;
  const sz0 = ROOM_BACK;
  const sz1 = ROOM_BACK + 2.4;
  g.add(box(plaster, sx0, sx1, ROOF, ROOF + 2.3, sz0, sz1));
  g.add(box(white, sx0 - 0.1, sx1 + 0.12, ROOF + 2.3, ROOF + 2.44, sz0 - 0.1, sz1 + 0.15));
  g.add(box(wood, sx0 + 0.5, sx0 + 1.35, ROOF, ROOF + 2.05, sz1, sz1 + 0.04));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 1.05, 24), plastic);
  tank.position.set((sx0 + sx1) / 2, ROOF + 2.44 + 0.525, (sz0 + sz1) / 2);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 16), plastic);
  lid.position.set(tank.position.x, ROOF + 3.04, tank.position.z);
  for (const m of [tank, lid]) {
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }

  // Solar water heater: a tilted collector and its storage drum on a steel stand.
  const [cx0, cx1, czLow, czHigh] = [2.7, 4.5, -2.4, -3.5];
  const collector = box(solar, -(cx1 - cx0) / 2, (cx1 - cx0) / 2, -0.03, 0.03, -0.65, 0.65);
  collector.position.set((cx0 + cx1) / 2, ROOF + 0.95, (czLow + czHigh) / 2);
  collector.rotation.x = 0.57;
  g.add(collector);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, cx1 - cx0 + 0.2, 20), white);
  drum.rotation.z = Math.PI / 2;
  drum.position.set((cx0 + cx1) / 2, ROOF + 1.55, czHigh - 0.2);
  drum.castShadow = drum.receiveShadow = true;
  g.add(drum);
  for (const x of [cx0 + 0.05, cx1 - 0.05]) {
    g.add(box(steel, x - 0.03, x + 0.03, ROOF, ROOF + 0.6, czLow - 0.03, czLow + 0.03));
    g.add(box(steel, x - 0.03, x + 0.03, ROOF, ROOF + 1.35, czHigh - 0.2 - 0.03, czHigh - 0.2 + 0.03));
  }

  // Black slatted gate, two leaves with white floral panels at the meeting stiles.
  const GX0 = R + 0.12;
  const GX1 = PR - 0.66;
  const GT = 2.3;
  const mid = (GX0 + GX1) / 2;
  for (const [a, b, panelAt] of [
    [GX0, mid - 0.02, 'right'],
    [mid + 0.02, GX1, 'left'],
  ]) {
    const pw = 0.36;
    const [p0, p1] = panelAt === 'right' ? [b - 0.07 - pw, b - 0.07] : [a + 0.07, a + 0.07 + pw];
    const [s0, s1] = panelAt === 'right' ? [a, p0] : [p1, b];
    for (const x of [a, b]) g.add(box(iron, x - 0.035, x + 0.035, 0.08, GT, -0.06, 0.02));
    for (const y of [0.1, GT - 0.04]) g.add(box(iron, a, b, y - 0.04, y + 0.04, -0.06, 0.02));
    for (const x of [p0, p1]) g.add(box(iron, x - 0.025, x + 0.025, 0.12, GT - 0.06, -0.06, 0.02));
    for (let y = 0.24; y < GT - 0.1; y += 0.16) g.add(box(iron, s0, s1, y - 0.045, y + 0.045, -0.05, 0.01));
    const pane = box(floral, p0 + 0.025, p1 - 0.025, 0.14, GT - 0.08, -0.04, -0.02);
    g.add(pane);
  }
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffcf8a', emissiveIntensity: 0.6 }),
  );
  bulb.position.set(mid, SLAB - 0.1, -0.8);
  g.add(bulb);

  /* ---------- Planters and shrubs ---------- */
  g.add(box(white, L + 0.2, R - 0.4, 0, 0.55, 0.25, 1.45));
  g.add(box(concrete, L + 0.3, R - 0.5, 0.5, 0.52, 0.35, 1.35));
  g.add(box(white, PR + 0.1, PR + 1.4, 0, 0.5, -0.6, 0.6));
  const big = shrub([leafA, leafB], 11, 1.25, 2.7, 2600);
  big.position.set(-2.3, 0.5, 0.9);
  g.add(big);
  const small = shrub([leafB, leafA], 12, 0.85, 1.5, 1300);
  small.position.set(0.4, 0.5, 0.95);
  g.add(small);
  const agave = shrub([leafA, leafB], 13, 0.5, 0.9, 500);
  agave.position.set(PR + 0.75, 0.48, 0);
  g.add(agave);

  g.position.set(-0.6, 0, 4.2);
  const root = new THREE.Group();
  root.add(g);
  return root;
}
