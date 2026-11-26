import * as THREE from 'three';
import { makeStoneMaps } from './stoneTex.js';

const basaltMaps = makeStoneMaps({ color: '#8a8490', grit: 0.16 });
const creamMaps = makeStoneMaps({ color: '#e8ddcc', grit: 0.09 });

function stone(maps, rough = 0.78) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.map,
    roughnessMap: maps.rough,
    roughness: rough,
    metalness: 0.06,
  });
}

function cast(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, material, x, y, z, seg = 1) {
  const geo = new THREE.BoxGeometry(w, h, d, Math.max(1, seg), Math.max(1, Math.floor(seg * 0.7)), Math.max(1, seg));
  const m = cast(new THREE.Mesh(geo, material));
  m.position.set(x, y, z);
  return m;
}

function roundedBox(w, h, d, r, material, x, y, z) {
  // Dense bevel via lathe-ish approximation: core + edge cylinders.
  const g = new THREE.Group();
  g.add(box(w - r * 2, h, d - r * 2, material, 0, 0, 0, 2));
  g.add(box(w, h - r * 2, d - r * 2, material, 0, 0, 0, 2));
  g.add(box(w - r * 2, h - r * 2, d, material, 0, 0, 0, 2));
  g.position.set(x, y, z);
  return g;
}

/** High-density Gateway of India — smooth cylinders, open arch, layered stone. */
export function createGatewayOfIndia() {
  const g = new THREE.Group();
  const basalt = stone(basaltMaps, 0.8);
  const cream = stone(creamMaps, 0.68);
  const gold = new THREE.MeshStandardMaterial({ color: '#d4b45a', roughness: 0.28, metalness: 0.75 });

  // Plinth with slight bevel density
  g.add(box(20, 0.7, 8, basalt, 0, 0.35, 0, 3));
  g.add(box(19.2, 0.25, 7.4, cream, 0, 0.72, 0, 2));

  // Central piers — denser boxes
  g.add(box(2.5, 7.4, 5.8, basalt, -3.15, 4.05, 0, 3));
  g.add(box(2.5, 7.4, 5.8, basalt, 3.15, 4.05, 0, 3));
  // Pier edge columns (smooth)
  for (const sx of [-4.2, -2.1, 2.1, 4.2]) {
    const col = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 7.2, 24), basalt));
    col.position.set(sx, 3.95, 2.7);
    g.add(col);
    const base = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.35, 20), cream));
    base.position.set(sx, 0.55, 2.7);
    g.add(base);
    const cap = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.3, 20), cream));
    cap.position.set(sx, 7.5, 2.7);
    g.add(cap);
  }

  // Arch crown
  g.add(box(8.8, 1.9, 5.8, basalt, 0, 8.45, 0, 3));
  // Smooth arched soffit (half-torus)
  const soffit = cast(new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.62, 16, 48, Math.PI), basalt));
  soffit.rotation.z = Math.PI;
  soffit.rotation.y = Math.PI / 2;
  soffit.position.set(0, 6.35, 0);
  g.add(soffit);
  // Front arch ring
  const ring = cast(new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.18, 12, 48, Math.PI), cream));
  ring.rotation.z = Math.PI;
  ring.position.set(0, 6.2, 2.95);
  g.add(ring);

  // Rear frame — leave center open so you see the city through
  g.add(box(2.3, 5.6, 0.7, basalt, -3.05, 3.2, -2.55, 2));
  g.add(box(2.3, 5.6, 0.7, basalt, 3.05, 3.2, -2.55, 2));
  g.add(box(8.8, 1.7, 0.7, basalt, 0, 7.55, -2.55, 2));
  const ribbon = cast(
    new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 0.4),
      new THREE.MeshStandardMaterial({ color: '#ffb07a', emissive: '#ff9a55', emissiveIntensity: 1.15, roughness: 0.45 }),
    ),
  );
  ribbon.position.set(0, 6.1, -2.2);
  g.add(ribbon);

  // Side wings with dense cylinders as buttresses
  for (const sx of [-7.3, 7.3]) {
    g.add(box(4.3, 5.3, 4.9, basalt, sx, 3.0, 0, 3));
    for (const sz of [-1.6, 1.6]) {
      const butt = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 5.3, 20), basalt));
      butt.position.set(sx + Math.sign(sx) * 1.7, 2.95, sz);
      g.add(butt);
    }
    const niche = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 28),
      new THREE.MeshStandardMaterial({ color: '#121018', emissive: '#ffb070', emissiveIntensity: 0.28 }),
    );
    niche.position.set(sx, 2.4, 2.48);
    g.add(niche);
  }

  // Terrace + cornice mouldings (layered for density)
  g.add(box(19.4, 0.28, 6.5, cream, 0, 7.55, 0, 2));
  g.add(box(19.7, 0.22, 6.8, cream, 0, 7.78, 0, 2));
  g.add(box(19.9, 0.45, 0.28, cream, 0, 8.1, 3.2, 2));
  g.add(box(19.9, 0.45, 0.28, cream, 0, 8.1, -3.2, 2));
  // Balustrade posts
  for (let i = 0; i < 17; i++) {
    const px = -8.5 + i * 1.06;
    for (const pz of [3.15, -3.15]) {
      const post = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.7, 10), cream));
      post.position.set(px, 8.45, pz);
      g.add(post);
    }
  }

  // Four high-segment turrets
  for (const [tx, tz] of [
    [-4.7, -2.25],
    [4.7, -2.25],
    [-4.7, 2.25],
    [4.7, 2.25],
  ]) {
    const shaft = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 9.6, 32), basalt));
    shaft.position.set(tx, 5.15, tz);
    g.add(shaft);
    for (const by of [2.3, 4.9, 7.5]) {
      const band = cast(new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.07, 10, 36), cream));
      band.rotation.x = Math.PI / 2;
      band.position.set(tx, by, tz);
      g.add(band);
    }
    const gallery = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 24), cream));
    gallery.position.set(tx, 9.5, tz);
    g.add(gallery);
    const cap = cast(new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), cream));
    cap.position.set(tx, 10.0, tz);
    g.add(cap);
    const tip = cast(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), gold));
    tip.position.set(tx, 10.85, tz);
    g.add(tip);
  }

  // Central dome — high segment count + ribs
  const dome = cast(
    new THREE.Mesh(new THREE.SphereGeometry(2.65, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.52), cream),
  );
  dome.position.y = 9.55;
  g.add(dome);
  for (let i = 0; i < 12; i++) {
    const rib = cast(new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.04, 8, 40, Math.PI * 0.52), cream));
    rib.rotation.y = (i / 12) * Math.PI * 2;
    rib.rotation.z = Math.PI / 2;
    rib.position.y = 9.55;
    g.add(rib);
  }
  const lantern = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.8, 16), cream));
  lantern.position.y = 12.15;
  g.add(lantern);
  const finial = cast(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 16), gold));
  finial.position.y = 12.9;
  g.add(finial);

  // Steps
  for (let s = 0; s < 7; s++) {
    g.add(box(11.2 - s * 0.5, 0.28, 1.05, cream, 0, 0.14 + s * 0.28, 4.1 + s * 0.95, 2));
  }

  // Jali screens on piers
  for (const sx of [-3.15, 3.15]) {
    for (const sy of [2.5, 5.0]) {
      const frame = box(1.15, 1.7, 0.12, cream, sx, sy, 2.95, 1);
      g.add(frame);
      for (let u = 0; u < 3; u++) {
        for (let v = 0; v < 4; v++) {
          const hole = new THREE.Mesh(
            new THREE.CircleGeometry(0.1, 10),
            new THREE.MeshStandardMaterial({ color: '#0c0a10', emissive: '#ffc090', emissiveIntensity: 0.15 }),
          );
          hole.position.set(sx + (u - 1) * 0.28, sy + (v - 1.5) * 0.32, 3.02);
          g.add(hole);
        }
      }
    }
  }

  // Flag
  const pole = cast(
    new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 6.4, 12), new THREE.MeshStandardMaterial({ color: '#333', metalness: 0.55, roughness: 0.35 })),
  );
  pole.position.set(-7.9, 10.6, 2.55);
  g.add(pole);
  const flag = cast(
    new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.0, 4, 2),
      new THREE.MeshStandardMaterial({ color: '#ff7930', side: THREE.DoubleSide, roughness: 0.62 }),
    ),
  );
  flag.position.set(-6.95, 13.1, 2.55);
  g.add(flag);

  const glow = new THREE.PointLight('#ffb07a', 3.0, 18, 2);
  glow.position.set(0, 3.6, 1.8);
  g.add(glow);
  const fill = new THREE.PointLight('#ffe2b8', 1.5, 24, 2);
  fill.position.set(0, 8, 7);
  g.add(fill);

  return g;
}
