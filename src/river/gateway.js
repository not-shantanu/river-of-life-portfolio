import * as THREE from 'three';
import { makeStoneMaps } from './stoneTex.js';
import { cast, smoothBox, smoothCyl, smoothDome, smoothSphere, smoothTorus } from './smooth.js';

const basaltMaps = makeStoneMaps({ color: '#9a948c', grit: 0.12, size: 1024 });
const creamMaps = makeStoneMaps({ color: '#f0e6d6', grit: 0.06, size: 1024 });

function stone(maps, rough = 0.78) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.map,
    roughnessMap: maps.rough,
    roughness: rough,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
}

/** Ultra-smooth high-res Gateway of India. */
export function createGatewayOfIndia() {
  const g = new THREE.Group();
  const basalt = stone(basaltMaps, 0.8);
  const cream = stone(creamMaps, 0.66);
  const gold = new THREE.MeshStandardMaterial({
    color: '#d4b45a',
    roughness: 0.22,
    metalness: 0.85,
    envMapIntensity: 1.1,
    emissive: '#4a3010',
    emissiveIntensity: 0.15,
  });

  const plinth = smoothBox(20, 0.7, 8, basalt, { radius: 0.12, segments: 8 });
  plinth.position.set(0, 0.35, 0);
  g.add(plinth);
  const step = smoothBox(19.2, 0.25, 7.4, cream, { radius: 0.06, segments: 6 });
  step.position.set(0, 0.72, 0);
  g.add(step);

  // Twin flanking towers — high-segment cylinders
  for (const sx of [-1, 1]) {
    const tower = new THREE.Group();
    tower.position.set(sx * 7.2, 0, 0);

    const shaft = smoothCyl(1.55, 1.7, 11, basalt, 64);
    shaft.position.y = 6.2;
    tower.add(shaft);

    for (let i = 0; i < 5; i++) {
      const band = smoothCyl(1.78, 1.78, 0.18, cream, 64);
      band.position.y = 2.2 + i * 2.1;
      tower.add(band);
    }

    const balc = smoothCyl(2.15, 2.15, 0.55, cream, 64);
    balc.position.y = 11.5;
    tower.add(balc);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rail = smoothBox(0.14, 0.85, 0.14, cream, { radius: 0.03, segments: 4 });
      rail.position.set(Math.cos(a) * 1.95, 12.05, Math.sin(a) * 1.95);
      tower.add(rail);
    }

    const cup = smoothDome(1.55, cream, { segments: 72 });
    cup.position.y = 12.35;
    tower.add(cup);
    const fin = smoothSphere(0.22, gold, { width: 24, height: 16 });
    fin.position.y = 14.05;
    tower.add(fin);
    const spike = smoothCyl(0.06, 0.04, 0.85, gold, 16);
    spike.position.y = 14.55;
    tower.add(spike);

    g.add(tower);
  }

  // Central pavilion — open arch (left/right walls + lintel), not a solid block.
  for (const sx of [-3.55, 3.55]) {
    const wall = smoothBox(2.4, 10.5, 5.0, basalt, { radius: 0.12, segments: 8 });
    wall.position.set(sx, 6, 0);
    g.add(wall);
  }
  const lintel = smoothBox(9.5, 2.4, 5.2, basalt, { radius: 0.12, segments: 8 });
  lintel.position.set(0, 10.3, 0);
  g.add(lintel);
  const cornice = smoothBox(10.2, 0.55, 5.9, cream, { radius: 0.1, segments: 6 });
  cornice.position.set(0, 11.55, 0);
  g.add(cornice);

  // Cream arch rings (front + back)
  for (const sz of [2.55, -2.55]) {
    const archRing = smoothTorus(2.65, 0.32, cream, { radial: 24, tubular: 80, arc: Math.PI });
    archRing.rotation.x = Math.PI / 2;
    archRing.position.set(0, 8.35, sz);
    g.add(archRing);
  }

  // Pier columns framing arch
  for (const sx of [-2.6, 2.6]) {
    for (const sz of [-2.4, 2.4]) {
      const col = smoothCyl(0.42, 0.48, 7.5, cream, 48);
      col.position.set(sx, 4.5, sz);
      g.add(col);
      const cap = smoothCyl(0.58, 0.58, 0.28, gold, 40);
      cap.position.set(sx, 8.3, sz);
      g.add(cap);
    }
  }

  // Central dome stack
  const drum = smoothCyl(3.4, 3.5, 1.6, basalt, 72);
  drum.position.y = 12.4;
  g.add(drum);
  const drumBand = smoothCyl(3.65, 3.65, 0.22, cream, 72);
  drumBand.position.y = 13.25;
  g.add(drumBand);
  const dome = smoothDome(3.35, cream, { segments: 96 });
  dome.position.y = 13.2;
  g.add(dome);
  const lantern = smoothCyl(0.55, 0.55, 0.9, cream, 40);
  lantern.position.y = 16.7;
  g.add(lantern);
  const tip = smoothSphere(0.35, gold, { width: 32, height: 20 });
  tip.position.y = 17.35;
  g.add(tip);
  const flag = smoothCyl(0.05, 0.03, 1.4, gold, 12);
  flag.position.y = 18.15;
  g.add(flag);

  // Roof corner chhatris
  for (const sx of [-3.8, 3.8]) {
    for (const sz of [-1.8, 1.8]) {
      const base = smoothCyl(0.55, 0.6, 0.4, cream, 40);
      base.position.set(sx, 11.75, sz);
      g.add(base);
      const d = smoothDome(0.55, cream, { segments: 48 });
      d.position.set(sx, 11.95, sz);
      g.add(d);
      const f = smoothSphere(0.1, gold, { width: 16, height: 12 });
      f.position.set(sx, 12.55, sz);
      g.add(f);
    }
  }

  // Detail relief strips
  for (let i = 0; i < 8; i++) {
    const strip = smoothBox(0.35, 0.9, 0.12, cream, { radius: 0.04, segments: 4 });
    strip.position.set(-4 + i * 1.15, 10.2, 2.7);
    g.add(strip);
    const stripB = strip.clone();
    stripB.position.z = -2.7;
    g.add(stripB);
  }

  g.scale.setScalar(0.95);
  return g;
}
