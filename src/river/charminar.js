import * as THREE from 'three';
import { makeStoneMaps } from './stoneTex.js';
import { cast, smoothBox, smoothCyl, smoothDome, smoothSphere, smoothTorus, smoothCone } from './smooth.js';

const sandMaps = makeStoneMaps({ color: '#e0c49a', grit: 0.1, size: 512 });
const roseMaps = makeStoneMaps({ color: '#c99472', grit: 0.08, size: 512 });

function mat(maps, rough = 0.78) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.map,
    roughnessMap: maps.rough,
    roughness: rough,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
}

/** Ultra-smooth high-res Charminar. */
export function createCharminar() {
  const g = new THREE.Group();
  const sand = mat(sandMaps, 0.76);
  const rose = mat(roseMaps, 0.7);
  const cream = mat(sandMaps, 0.62);
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a45c', roughness: 0.32, metalness: 0.65 });

  const body = smoothBox(7.2, 5.5, 7.2, sand, { radius: 0.18, segments: 8 });
  body.position.y = 2.75;
  g.add(body);

  for (const [ax, az] of [
    [0, 3.62],
    [0, -3.62],
    [3.62, 0],
    [-3.62, 0],
  ]) {
    const ring = smoothTorus(1.4, 0.2, cream, { radial: 16, tubular: 64, arc: Math.PI });
    ring.position.set(ax, 3.35, az);
    if (Math.abs(ax) > Math.abs(az)) ring.rotation.y = Math.PI / 2;
    ring.rotation.z = Math.PI;
    g.add(ring);

    const voidPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 64),
      new THREE.MeshStandardMaterial({
        color: '#1a1410',
        emissive: '#ffb070',
        emissiveIntensity: 0.22,
        side: THREE.DoubleSide,
      }),
    );
    voidPlane.position.set(ax * 0.98, 3.2, az * 0.98);
    if (Math.abs(ax) > Math.abs(az)) voidPlane.rotation.y = Math.PI / 2;
    g.add(voidPlane);

    for (const s of [-1.45, 1.45]) {
      const pier = smoothBox(0.55, 2.6, 0.55, sand, { radius: 0.08, segments: 5 });
      if (Math.abs(az) > Math.abs(ax)) pier.position.set(s, 1.5, az);
      else pier.position.set(ax, 1.5, s);
      g.add(pier);
    }
  }

  const gal1 = smoothBox(7.9, 0.38, 7.9, rose, { radius: 0.06, segments: 6 });
  gal1.position.y = 5.55;
  g.add(gal1);
  const upper = smoothBox(6.3, 2.3, 6.3, sand, { radius: 0.12, segments: 6 });
  upper.position.y = 6.8;
  g.add(upper);
  const gal2 = smoothBox(6.7, 0.32, 6.7, rose, { radius: 0.05, segments: 6 });
  gal2.position.y = 8.0;
  g.add(gal2);

  // Gallery rail posts
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const post = smoothCyl(0.05, 0.05, 0.7, cream, 12);
    post.position.set(Math.cos(a) * 3.7, 5.95, Math.sin(a) * 3.7);
    g.add(post);
  }

  for (const [mx, mz] of [
    [-3.55, -3.55],
    [3.55, -3.55],
    [-3.55, 3.55],
    [3.55, 3.55],
  ]) {
    const shaft = smoothCyl(0.46, 0.58, 13.8, sand, 64);
    shaft.position.set(mx, 6.9, mz);
    g.add(shaft);
    for (const by of [3.4, 7.0, 10.4]) {
      const ring = smoothTorus(0.62, 0.055, cream, { radial: 12, tubular: 48 });
      ring.rotation.x = Math.PI / 2;
      ring.position.set(mx, by, mz);
      g.add(ring);
    }
    const balcony = smoothCyl(0.88, 0.88, 0.2, rose, 48);
    balcony.position.set(mx, 11.4, mz);
    g.add(balcony);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const post = smoothCyl(0.035, 0.035, 0.55, cream, 12);
      post.position.set(mx + Math.cos(a) * 0.72, 11.75, mz + Math.sin(a) * 0.72);
      g.add(post);
    }
    const dome = smoothDome(0.78, rose, { segments: 64 });
    dome.position.set(mx, 12.0, mz);
    g.add(dome);
    const tip = smoothCone(0.12, 0.5, gold, 24);
    tip.position.set(mx, 12.95, mz);
    g.add(tip);
  }

  const crown = smoothDome(1.15, rose, { segments: 72 });
  crown.position.y = 8.35;
  g.add(crown);
  const finial = smoothSphere(0.18, gold, { width: 24, height: 16 });
  finial.position.y = 9.6;
  g.add(finial);

  const glow = new THREE.PointLight('#ffd2a0', 2.2, 18, 2);
  glow.position.set(0, 3.6, 0);
  g.add(glow);

  return g;
}
