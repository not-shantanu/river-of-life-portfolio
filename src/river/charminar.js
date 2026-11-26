import * as THREE from 'three';
import { makeStoneMaps } from './stoneTex.js';

const sandMaps = makeStoneMaps({ color: '#e0c49a', grit: 0.12 });
const roseMaps = makeStoneMaps({ color: '#c99472', grit: 0.1 });

function mat(maps, rough = 0.78) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.map,
    roughnessMap: maps.rough,
    roughness: rough,
    metalness: 0.05,
  });
}

function cast(m) {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Dense Charminar — smooth minarets, open arches, gallery rings. */
export function createCharminar() {
  const g = new THREE.Group();
  const sand = mat(sandMaps, 0.78);
  const rose = mat(roseMaps, 0.72);
  const cream = mat(sandMaps, 0.65);
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a45c', roughness: 0.35, metalness: 0.6 });

  // Main body
  const body = cast(new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.5, 7.2, 3, 2, 3), sand));
  body.position.y = 2.75;
  g.add(body);

  // Four open arches (circle cut suggestion + depth)
  for (const [ax, az, rotY] of [
    [0, 3.62, 0],
    [0, -3.62, Math.PI],
    [3.62, 0, Math.PI / 2],
    [-3.62, 0, -Math.PI / 2],
  ]) {
    const arch = cast(new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.35, 12, 36, Math.PI), sand));
    arch.rotation.set(0, rotY, Math.PI);
    arch.position.set(ax * 0.15, 3.35, az * 0.15);
    // Place on face
    arch.position.set(ax * 0.02, 3.4, az * 0.02);
    // Actually put on the face plane
    const ring = cast(new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.22, 10, 40, Math.PI), cream));
    ring.position.set(ax, 3.35, az);
    if (Math.abs(ax) > Math.abs(az)) ring.rotation.y = Math.PI / 2;
    ring.rotation.z = Math.PI;
    g.add(ring);
    const voidPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 32),
      new THREE.MeshStandardMaterial({ color: '#1a1410', emissive: '#ffb070', emissiveIntensity: 0.2, side: THREE.DoubleSide }),
    );
    voidPlane.position.set(ax * 0.98, 3.2, az * 0.98);
    if (Math.abs(ax) > Math.abs(az)) voidPlane.rotation.y = Math.PI / 2;
    g.add(voidPlane);
    // Arch stem walls
    for (const s of [-1.45, 1.45]) {
      const pier = cast(new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 0.55, 1, 2, 1), sand));
      if (Math.abs(az) > Math.abs(ax)) pier.position.set(s, 1.5, az);
      else pier.position.set(ax, 1.5, s);
      g.add(pier);
    }
  }

  // Galleries
  const gal1 = cast(new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.38, 7.9, 2, 1, 2), rose));
  gal1.position.y = 5.55;
  g.add(gal1);
  const upper = cast(new THREE.Mesh(new THREE.BoxGeometry(6.3, 2.3, 6.3, 2, 2, 2), sand));
  upper.position.y = 6.8;
  g.add(upper);
  const gal2 = cast(new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.32, 6.7, 2, 1, 2), rose));
  gal2.position.y = 8.0;
  g.add(gal2);

  // Four smooth minarets
  for (const [mx, mz] of [
    [-3.55, -3.55],
    [3.55, -3.55],
    [-3.55, 3.55],
    [3.55, 3.55],
  ]) {
    const shaft = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 13.8, 28), sand));
    shaft.position.set(mx, 6.9, mz);
    g.add(shaft);
    for (const by of [3.4, 7.0, 10.4]) {
      const ring = cast(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.065, 10, 28), cream));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(mx, by, mz);
      g.add(ring);
    }
    const balcony = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.2, 20), rose));
    balcony.position.set(mx, 11.4, mz);
    g.add(balcony);
    // Balcony posts
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const post = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), cream));
      post.position.set(mx + Math.cos(a) * 0.72, 11.75, mz + Math.sin(a) * 0.72);
      g.add(post);
    }
    const dome = cast(
      new THREE.Mesh(new THREE.SphereGeometry(0.78, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), rose),
    );
    dome.position.set(mx, 12.15, mz);
    g.add(dome);
    const tip = cast(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 12), gold));
    tip.position.set(mx, 13.05, mz);
    g.add(tip);
  }

  const crown = cast(
    new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), rose),
  );
  crown.position.y = 8.75;
  g.add(crown);

  const glow = new THREE.PointLight('#ffd2a0', 2.2, 18, 2);
  glow.position.set(0, 3.6, 0);
  g.add(glow);

  return g;
}
